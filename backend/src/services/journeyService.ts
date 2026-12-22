/**
 * Journey search: which buses go from one stop to another?
 *
 * The routing logic is SQL, in database/queries/. This service runs it and
 * shapes the result:
 *   1. find the stops within a short walk of the start and the destination,
 *   2. find direct and one-transfer journeys between them (route ids and positions only),
 *   3. if there are not enough, look for journeys with more changes in the graph
 *      (routingGraph.ts), but only ones with fewer stops than all of the above,
 *   4. put them in order: fewest changes first, then fewest stops and least walking,
 *   5. load names and stop lists for the journeys that are returned.
 */
import type { Pool, PoolClient } from "pg";
import { pool } from "../config/database.js";
import type { StopOnMap } from "./stopService.js";
import { loadSql } from "../db/loadSql.js";
import { HttpError } from "../utils/httpError.js";
import { findMoreChanges } from "./routingGraph.js";

export const DIRECT_SQL = loadSql("direct_journeys.sql");
export const ONE_TRANSFER_SQL = loadSql("one_transfer_journeys.sql");
export const WALKING_SQL = loadSql("walking_options.sql");
const LEG_DETAILS_SQL = loadSql("leg_details.sql");

/** The longest single walk, in a straight line. A user may choose less. */
export const MAX_WALK_METERS = 500;

export type JourneyStop = Pick<StopOnMap, "id" | "name" | "nameNe" | "verificationStatus" | "location">;

export type JourneyLeg = {
  /** On foot to the first stop of this bus, in a straight line; 0 = you are already there. */
  walkMeters: number;
  routeId: string;
  routeName: string;
  routeCode: string | null;
  directionLabel: string;
  verificationStatus: StopOnMap["verificationStatus"];
  vehicleType: { code: string; nameEn: string; nameNe: string };
  /** From the boarding stop to the alighting stop, both included. */
  stops: JourneyStop[];
};

export type Journey = {
  transfers: number;
  /** Stops travelled, not counting the one where you first board. */
  stopCount: number;
  /** Empty when the two stops are so close that you can simply walk. */
  legs: JourneyLeg[];
  /** On foot from the last bus to the destination, or the whole way when there is no bus. */
  walkToEndMeters: number;
};

export type Ride = { walkMeters: number; routeId: string; boardOrder: number; alightOrder: number };
export type Candidate = { stopCount: number; rides: Ride[]; walkToEndMeters: number };
type Reachable = { side: "start" | "end"; id: string; meters: number };

type DirectRow = {
  walk_before: number;
  route_id: string;
  board_order: number;
  alight_order: number;
  stop_count: number;
  walk_after: number;
};
type TransferRow = {
  walk_before: number;
  walk_between: number;
  walk_after: number;
  first_route_id: string;
  first_board_order: number;
  first_alight_order: number;
  first_stop_count: number;
  second_route_id: string;
  second_board_order: number;
  second_alight_order: number;
  second_stop_count: number;
};

/** The parameters that DIRECT_SQL and ONE_TRANSFER_SQL share. */
export function searchParams(reachable: Reachable[], toStopId: string, limit: number, maxWalkMeters = MAX_WALK_METERS) {
  const start = reachable.filter(({ side }) => side === "start");
  const end = reachable.filter(({ side }) => side === "end");
  /** Set when the destination itself is within a walk of the start. */
  const onFoot = start.find(({ id }) => id === toStopId)?.meters;
  const params = [
    start.map(({ id }) => id),
    start.map(({ meters }) => meters),
    end.map(({ id }) => id),
    end.map(({ meters }) => meters),
    // No bus is worth as much walking as going there on foot.
    onFoot ?? 3 * maxWalkMeters + 1,
    limit,
  ];
  return { onFoot, params, start, end, walkLimit: params[4] as number };
}

/** The measure all journeys are sorted by: stops, and 100 m on foot like one stop. */
const cost = ({ stopCount, rides, walkToEndMeters }: Candidate) =>
  stopCount + rides.reduce((sum, r) => sum + r.walkMeters, walkToEndMeters) / 100;

/** Returns an empty list when no journey with at most MAX_TRANSFERS changes exists. */
export async function findJourneys(
  fromStopId: string,
  toStopId: string,
  {
    db = pool,
    limit = 5,
    maxWalkMeters = MAX_WALK_METERS,
  }: { db?: Pool | PoolClient; limit?: number; maxWalkMeters?: number } = {},
): Promise<Journey[]> {
  if (fromStopId === toStopId) {
    throw new HttpError(400, "SAME_STOP", "Start and destination must be different stops");
  }
  const { rows: reachable } = await db.query<Reachable>(WALKING_SQL, [fromStopId, toStopId, maxWalkMeters]);
  const { onFoot, params, start, end, walkLimit } = searchParams(reachable, toStopId, limit, maxWalkMeters);
  const direct = await db.query<DirectRow>(DIRECT_SQL, params);
  const transfer = await db.query<TransferRow>(ONE_TRANSFER_SQL, [...params, maxWalkMeters]);

  // Each query is already sorted, so walking-direct-transfer-more is the final order.
  const found: Candidate[] = [
    ...(onFoot === undefined ? [] : [{ stopCount: 0, rides: [], walkToEndMeters: onFoot }]),
    ...direct.rows.map((r) => ({
      stopCount: r.stop_count,
      rides: [
        { walkMeters: r.walk_before, routeId: r.route_id, boardOrder: r.board_order, alightOrder: r.alight_order },
      ],
      walkToEndMeters: r.walk_after,
    })),
    ...transfer.rows.map((r) => ({
      stopCount: r.first_stop_count + r.second_stop_count,
      rides: [
        {
          walkMeters: r.walk_before,
          routeId: r.first_route_id,
          boardOrder: r.first_board_order,
          alightOrder: r.first_alight_order,
        },
        {
          walkMeters: r.walk_between,
          routeId: r.second_route_id,
          boardOrder: r.second_board_order,
          alightOrder: r.second_alight_order,
        },
      ],
      walkToEndMeters: r.walk_after,
    })),
  ];
  if (found.length < limit) {
    const beat = Math.min(...found.map(cost));
    found.push(...(await findMoreChanges(db, { start, end, maxWalkMeters, walkLimit, beat })));
  }
  const candidates = found.slice(0, limit);
  if (candidates.length === 0) return [];

  const rides = candidates.flatMap((c) => c.rides);
  const { rows: legs } = await db.query<Omit<JourneyLeg, "walkMeters">>(LEG_DETAILS_SQL, [
    rides.map((r) => r.routeId),
    rides.map((r) => r.boardOrder),
    rides.map((r) => r.alightOrder),
  ]);

  // legs is one flat list in the same order as rides; hand each journey its share.
  let next = 0;
  return candidates.map(({ stopCount, rides: own, walkToEndMeters }) => ({
    transfers: Math.max(0, own.length - 1),
    stopCount,
    legs: own.map(({ walkMeters }) => ({ walkMeters, ...legs[next++]! })),
    walkToEndMeters,
  }));
}
