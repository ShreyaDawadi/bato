/**
 * Graph search for journeys with two or more changes.
 *
 * Direct and one-change journeys come from SQL (database/queries/); this finds
 * the longer ones. It works in rounds, like the RAPTOR algorithm that journey
 * planners use: round k knows the cheapest way to reach every stop with k buses.
 * One round rides every route that can be boarded where the round before
 * ended, then adds the short walks to the next bus.
 *
 * "Cheapest" uses the same measure as the SQL: stops travelled, with 100 m on
 * foot counting like one stop. A journey with more changes is only kept when
 * it is cheaper than every journey with fewer changes.
 */
import type { Pool, PoolClient } from "pg";
import { loadSql } from "../db/loadSql.js";
import type { Candidate, Ride } from "./journeyService.js";

const RIDES_SQL = loadSql("network_rides.sql");
const WALKS_SQL = loadSql("network_walks.sql");

/** More changes than this are never suggested. */
export const MAX_TRANSFERS = 3;
/** The first round this module reports: two changes, so three buses. */
const FIRST_ROUND = 3;
const EPSILON = 1e-9;

type Route = { stopIds: string[]; orders: number[] };
type Network = {
  routes: Map<string, Route>;
  /** Which routes stop here, and at which position (0 = first active stop). */
  servedBy: Map<string, { routeId: string; position: number }[]>;
  walks: Map<string, { to: string; meters: number }[]>;
};
/** Ready to board at a stop: reached on foot from `from`, or the start when null. */
type Boarding = { cost: number; walkMeters: number; from: string | null };
/** Reached a stop by bus. */
type Arrival = { cost: number; routeId: string; boardStop: string; boardPosition: number; alightPosition: number };
type Round = { arrivals: Map<string, Arrival>; boardings: Map<string, Boarding> };
/** One bus of a journey that was found, with the stops it travels. */
type Step = Ride & { stops: number };

type Search = {
  /** Stops within a walk of the start and of the destination, from walking_options.sql. */
  start: { id: string; meters: number }[];
  end: { id: string; meters: number }[];
  maxWalkMeters: number;
  /** All walks together must be shorter than this, unless there is no walk. */
  walkLimit: number;
  /** The cost of the best journey with fewer changes; Infinity if there is none. */
  beat: number;
};

async function loadNetwork(db: Pool | PoolClient, maxWalkMeters: number): Promise<Network> {
  // Loaded for each search, in the same transaction, so it always matches the database.
  const [rides, walks] = await Promise.all([
    db.query<{ route_id: string; stop_id: string; stop_order: number }>(RIDES_SQL),
    db.query<{ from_id: string; to_id: string; meters: number }>(WALKS_SQL, [maxWalkMeters]),
  ]);
  const network: Network = { routes: new Map(), servedBy: new Map(), walks: new Map() };
  for (const { route_id, stop_id, stop_order } of rides.rows) {
    let route = network.routes.get(route_id);
    if (!route) network.routes.set(route_id, (route = { stopIds: [], orders: [] }));
    const position = route.stopIds.push(stop_id) - 1;
    route.orders.push(stop_order);
    const served = network.servedBy.get(stop_id) ?? [];
    served.push({ routeId: route_id, position });
    network.servedBy.set(stop_id, served);
  }
  for (const { from_id, to_id, meters } of walks.rows) {
    const list = network.walks.get(from_id) ?? [];
    list.push({ to: to_id, meters });
    network.walks.set(from_id, list);
  }
  return network;
}

/** The buses of the journey that reaches `stop` in round `k`, last bus first. */
function routesBehind(rounds: Round[], k: number, stop: string | null): string[] {
  const used: string[] = [];
  for (let j = k; j > 0 && stop !== null; j--) {
    const arrival = rounds[j]!.arrivals.get(stop)!;
    used.push(arrival.routeId);
    stop = rounds[j - 1]!.boardings.get(arrival.boardStop)!.from;
  }
  return used;
}

type Rules = { isStart: (id: string) => boolean; isEnd: (id: string) => boolean; skip: Set<string> };

function rideRound(network: Network, rounds: Round[], k: number, { isStart, isEnd, skip }: Rules): Round {
  const before = rounds[k - 1]!.boardings;
  const arrivals = new Map<string, Arrival>();
  const touched = new Set<string>();
  for (const stop of before.keys()) {
    for (const { routeId } of network.servedBy.get(stop) ?? []) if (!skip.has(routeId)) touched.add(routeId);
  }

  for (const routeId of touched) {
    const { stopIds } = network.routes.get(routeId)!;
    let best: { cost: number; position: number; stop: string } | null = null;
    for (const [position, stop] of stopIds.entries()) {
      if (best && !isStart(stop)) {
        // Do not ride back to the start.
        const cost = best.cost + position - best.position;
        if (cost < (arrivals.get(stop)?.cost ?? Infinity) - EPSILON) {
          arrivals.set(stop, { cost, routeId, boardStop: best.stop, boardPosition: best.position, alightPosition: position });
        }
      }
      const boarding = before.get(stop);
      if (
        boarding &&
        (!best || boarding.cost - position < best.cost - best.position - EPSILON) &&
        // The same bus twice in one journey is never worth it.
        !routesBehind(rounds, k - 1, boarding.from).includes(routeId)
      ) {
        best = { cost: boarding.cost, position, stop };
      }
    }
  }

  // Where to board the next bus: where this one stopped, or a short walk away.
  // Never at the start or near the destination: you would have got on or off there.
  const boardings = new Map<string, Boarding>();
  const usable = [...arrivals].filter(([stop]) => !isEnd(stop));
  for (const [stop, { cost }] of usable) {
    if (!isStart(stop)) boardings.set(stop, { cost, walkMeters: 0, from: stop });
  }
  for (const [stop, { cost }] of usable) {
    for (const { to, meters } of network.walks.get(stop) ?? []) {
      if (isStart(to) || isEnd(to)) continue;
      const total = cost + meters / 100;
      if (total < (boardings.get(to)?.cost ?? Infinity) - EPSILON) boardings.set(to, { cost: total, walkMeters: meters, from: stop });
    }
  }
  return { arrivals, boardings };
}

/** For each route that does the whole trip by itself: the least walking it needs. */
function directRoutes(network: Network, search: Search): Map<string, number> {
  const startMeters = new Map(search.start.map(({ id, meters }) => [id, meters]));
  const endMeters = new Map(search.end.map(({ id, meters }) => [id, meters]));
  const direct = new Map<string, number>();
  for (const [routeId, { stopIds }] of network.routes) {
    let before = Infinity; // the shortest walk to a stop of this route passed so far
    for (const stop of stopIds) {
      const after = endMeters.get(stop);
      if (after !== undefined && before + after < (direct.get(routeId) ?? Infinity)) direct.set(routeId, before + after);
      before = Math.min(before, startMeters.get(stop) ?? Infinity);
    }
  }
  return direct;
}

/** Journeys with 2 to MAX_TRANSFERS changes, cheapest first, each cheaper than all with fewer changes. */
export async function findMoreChanges(db: Pool | PoolClient, search: Search): Promise<Candidate[]> {
  // Three buses travel at least three stops.
  if (search.beat <= FIRST_ROUND || search.start.length === 0 || search.end.length === 0) return [];
  const network = await loadNetwork(db, search.maxWalkMeters);
  const startIds = new Set(search.start.map(({ id }) => id));
  const endIds = new Set(search.end.map(({ id }) => id));
  const isStart = (id: string) => startIds.has(id);
  const isEnd = (id: string) => endIds.has(id);
  const direct = directRoutes(network, search);
  // A bus that does the whole trip without walking is never worth a change: stay on it.
  // Leaving it out also keeps it from hiding other journeys that reach the same stop.
  const skip = new Set([...direct].filter(([, walk]) => walk === 0).map(([routeId]) => routeId));

  const rounds: Round[] = [{
    arrivals: new Map(),
    boardings: new Map(search.start.map(({ id, meters }) => [id, { cost: meters / 100, walkMeters: meters, from: null }])),
  }];
  const found: Candidate[] = [];
  let beat = search.beat;
  for (let k = 1; k <= MAX_TRANSFERS + 1 && beat > k + EPSILON; k++) {
    rounds.push(rideRound(network, rounds, k, { isStart, isEnd, skip }));
    if (k < FIRST_ROUND) continue;

    const options = new Map<string, Candidate & { cost: number }>();
    for (const { id, meters: walkAfter } of search.end) {
      const arrival = rounds[k]!.arrivals.get(id);
      if (!arrival) continue;
      const rides: Step[] = [];
      let stop: string | null = id;
      for (let j = k; j > 0; j--) {
        const a: Arrival = rounds[j]!.arrivals.get(stop!)!;
        const boarding: Boarding = rounds[j - 1]!.boardings.get(a.boardStop)!;
        const { orders } = network.routes.get(a.routeId)!;
        rides.unshift({
          walkMeters: boarding.walkMeters,
          routeId: a.routeId,
          boardOrder: orders[a.boardPosition]!,
          alightOrder: orders[a.alightPosition]!,
          stops: a.alightPosition - a.boardPosition,
        });
        stop = boarding.from;
      }
      const walk = rides.reduce((sum, r) => sum + r.walkMeters, walkAfter);
      if (walk > 0 && walk >= search.walkLimit) continue;
      // Changing is pointless if one of the buses does the whole trip without more walking.
      if (rides.some(({ routeId }) => (direct.get(routeId) ?? Infinity) <= walk)) continue;
      const cost = arrival.cost + walkAfter / 100;
      if (cost >= beat - EPSILON) continue;
      const stopCount = rides.reduce((sum, r) => sum + r.stops, 0);
      const key = rides.map((r) => r.routeId).join(" ");
      if ((options.get(key)?.cost ?? Infinity) <= cost) continue;
      options.set(key, {
        cost,
        stopCount,
        rides: rides.map(({ walkMeters, routeId, boardOrder, alightOrder }) => ({ walkMeters, routeId, boardOrder, alightOrder })),
        walkToEndMeters: walkAfter,
      });
    }
    const round = [...options.values()].sort((a, b) => a.cost - b.cost);
    if (round.length > 0) beat = round[0]!.cost;
    found.push(...round.map(({ stopCount, rides, walkToEndMeters }) => ({ stopCount, rides, walkToEndMeters })));
  }
  return found;
}
