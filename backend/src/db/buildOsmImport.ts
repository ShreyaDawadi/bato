/**
 * Turns a download of OpenStreetMap bus routes into the files in
 * database/imports/openstreetmap, which `npm run db:import:osm` adds to the database.
 *
 * Stops already in stops.json keep their entry, so a stop is never added twice.
 * Each route gets the stops the map lists for it, and also the known stops that
 * lie beside its road: many routes on the map list only their two ends.
 *
 * Usage (from the repository root):
 *   npm --prefix backend run db:build:osm -- <download.json>
 * Run it without a file to see how to download one.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { OsmRoute, OsmStop } from "./importOsm.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const IMPORT_DIR = path.resolve(here, "../../../database/imports/openstreetmap");

/** Kathmandu Valley, as south, west, north, east. */
const AREA = "27.55,85.15,27.85,85.60";
export const OVERPASS_QUERY = `[out:json][timeout:120];
(relation["type"="route"]["route"~"^(bus|minibus|share_taxi)$"](${AREA});)->.r;
.r out body; way(r.r); out body; node(w); out skel qt; node(r.r); out body;
(node["highway"="bus_stop"](${AREA}); node["public_transport"~"^(platform|stop_position)$"](${AREA}););
out body;`;

/** A stop beside the road at most this far away is on the route. */
const BESIDE_ROAD_METERS = 25;
/** A stop the map lists may stand back from the road, as far as this. */
const LISTED_STOP_METERS = 250;
/** An unnamed stop the map lists is the known stop this close to it. */
const UNNAMED_STOP_METERS = 50;
/** Stops of one name this close together are one place. */
const SAME_PLACE_METERS = 250;

type Direction = {
  from: string;
  to: string;
  /**
   * The trip starts (or ends) where its road passes the stop with this name, up to
   * LISTED_STOP_METERS away. For routes whose road misses the stop they are named
   * after, or is drawn past it.
   */
  exactly?: "from" | "to";
};
/**
 * Where a guessed return trip cannot be the mapped route backwards, because of
 * one-way streets: from the stop `from` it goes `like` another mapped relation as
 * far as `to`, then on like the next one. Stops are given by name.
 */
export type Detour = { from: string; legs: { like: number; to: string }[] };
/**
 * Every route on the map that is imported, by relation id. The names on the map
 * are spelled in many ways, so each route is named here. `back` is the relation of
 * the return trip when the map has one; without one the return trip is guessed,
 * with `detours` around one-way streets, or left out when `back` is "unknown".
 */
export type Line = {
  name: string;
  vehicle: "bus" | "minibus";
  direction: Direction;
  back?: { relation: number; direction: Direction } | "unknown";
  detours?: Detour[];
  circular?: true;
};
const go = (from: string, to: string, exactly?: "from" | "to"): Direction => ({ from, to, ...(exactly && { exactly }) });
/** Kanti Path is one-way to the north: buses go south from Jamal past Ghantaghar. */
const SOUTH_FROM_JAMAL = { like: 2301206, to: "Purano Bus Park" };
/** The street from Purano Bus Park to Bhadrakali is one-way: buses come back past Sundhara. */
const FROM_BHADRAKALI: Detour = { from: "Bhadrakali", legs: [{ like: 3461693, to: "Purano Bus Park" }] };
export const LINES: Record<number, Line> = {
  2266660: { name: "Ring Road", vehicle: "bus", direction: go("Kalanki", "Kalanki"), circular: true },
  2282101: {
    name: "Ratna Park – Sundarijal", vehicle: "bus", direction: go("Ratna Park", "Sundarijal"),
    detours: [{ from: "Putali Sadak", legs: [{ like: 2989075, to: "Purano Bus Park" }] }],
  },
  2295734: {
    name: "Ratna Park – Budhanilkantha School", vehicle: "bus", direction: go("Ratna Park", "Budhanilkantha School"),
    back: { relation: 2323381, direction: go("Budhanilkantha School", "Ratna Park") },
  },
  2301205: {
    name: "Purano Bus Park – Shivapuri", vehicle: "bus", direction: go("Purano Bus Park", "Shivapuri"),
    back: { relation: 2301206, direction: go("Shivapuri", "Purano Bus Park") },
  },
  2301263: { name: "Chakrapath circuit", vehicle: "bus", direction: go("Chakrapath", "Chakrapath"), circular: true },
  2301306: {
    name: "Balkumari – Gopi Krishna", vehicle: "bus", direction: go("Balkumari", "Gopi Krishna"),
    back: { relation: 3468819, direction: go("Gopi Krishna", "Balkumari") },
  },
  2301342: {
    // The map has the trip north, up Kanti Path.
    name: "Purano Bus Park – Patan Dhoka", vehicle: "bus", direction: go("Patan Dhoka", "Purano Bus Park"),
    detours: [
      { from: "Nag Pokhari", legs: [{ like: 2301306, to: "Gairidhara" }] },
      { from: "Jamal", legs: [SOUTH_FROM_JAMAL, { like: 3020244, to: "Bhadrakali" }] },
    ],
  },
  2909799: {
    name: "Ratna Park – Kamalbinayak", vehicle: "minibus", direction: go("Kamalbinayak", "Ratna Park"),
    back: { relation: 2988890, direction: go("Bagbazar", "Kamalbinayak") },
  },
  2975649: {
    name: "Purano Bus Park – Chabahil", vehicle: "bus", direction: go("Purano Bus Park", "Chabahil"),
    detours: [FROM_BHADRAKALI],
  },
  2988809: {
    name: "Purano Bus Park – Sakhu", vehicle: "bus", direction: go("Purano Bus Park", "Sakhu"),
    back: { relation: 2989074, direction: go("Sakhu", "Purano Bus Park") },
  },
  2988810: {
    name: "Purano Bus Park – Budhanilkantha", vehicle: "bus", direction: go("Purano Bus Park", "Budhanilkantha"),
    detours: [{ from: "Jamal", legs: [SOUTH_FROM_JAMAL] }],
  },
  2988891: {
    name: "Ratna Park – Panauti", vehicle: "bus", direction: go("Ratna Park", "Panauti"),
    detours: [FROM_BHADRAKALI],
  },
  2988893: {
    name: "Ratna Park – Changu", vehicle: "minibus", direction: go("Bagbazar", "Changu"),
    back: { relation: 2989027, direction: go("Changu", "Ratna Park") },
  },
  2988983: {
    name: "Ratna Park – Chyamasingh", vehicle: "bus", direction: go("Chyamasingh", "Ratna Park"),
    back: { relation: 2989052, direction: go("Ratna Park", "Chyamasingh") },
  },
  2988993: {
    name: "Ratna Park – Dhulikhel", vehicle: "bus", direction: go("Ratna Park", "Dhulikhel"),
    detours: [FROM_BHADRAKALI],
  },
  2989012: {
    name: "Ratna Park – Dakshinkali", vehicle: "bus", direction: go("Ratna Park", "Dakshinkali"),
    detours: [{ from: "Tripureshwar", legs: [{ like: 3138552, to: "Sundhara" }, { like: 3461693, to: "Purano Bus Park" }] }],
  },
  2989021: { name: "Lagankhel – Chapagaun", vehicle: "bus", direction: go("Lagankhel", "Chapagaun") },
  2989036: {
    name: "Purano Bus Park – Jorpati", vehicle: "bus", direction: go("Purano Bus Park", "Jorpati"),
    back: { relation: 2989075, direction: go("Jorpati", "Purano Bus Park") },
  },
  3020174: {
    // Dillibazar Sadak is one-way, and no mapped route shows the way from Putali Sadak to Maitidevi.
    name: "Gothatar – Purano Bus Park", vehicle: "bus", direction: go("Gothatar", "Purano Bus Park"), back: "unknown",
  },
  3020244: {
    name: "Purano Bus Park – Attarkhel", vehicle: "bus", direction: go("Purano Bus Park", "Attarkhel"),
    back: { relation: 3461693, direction: go("Attarkhel", "Purano Bus Park") },
  },
  3068536: {
    name: "Lagankhel – Kalanki", vehicle: "bus", direction: go("Kalanki", "Lagankhel", "from"),
    back: { relation: 3068548, direction: go("Lagankhel", "Kalanki", "to") },
  },
  3070257: { name: "Kalanki – Balkumari", vehicle: "bus", direction: go("Kalanki", "Balkumari", "from") },
  3070262: { name: "Kalanki – Pepsicola", vehicle: "bus", direction: go("Kalanki", "Pepsicola", "from") },
  3070344: { name: "Kausaltar – Naikap", vehicle: "bus", direction: go("Kausaltar", "Naikap") },
  3071402: { name: "Gokarna – Kalanki", vehicle: "bus", direction: go("Gokarna", "Kalanki", "to") },
  3100600: { name: "Kalanki – Airport (Sajha)", vehicle: "bus", direction: go("Kalanki", "Airport", "from") },
  3102120: { name: "Lagankhel – Lamatar", vehicle: "bus", direction: go("Lagankhel", "Lamatar") },
  3102319: { name: "Lagankhel – Tikabhairab", vehicle: "bus", direction: go("Lagankhel", "Tikabhairab") },
  3138552: {
    name: "Lagankhel – Naya Bus Park (Sajha)", vehicle: "bus", direction: go("Lagankhel", "Naya Bus Park"),
    detours: [{ from: "Jamal", legs: [SOUTH_FROM_JAMAL, { like: 2989052, to: "Tripureshwar" }] }],
  },
  3149903: {
    name: "Lagankhel – Naya Bus Park (Ring Road)", vehicle: "bus", direction: go("Lagankhel", "Naya Bus Park"),
  },
};

/** Stop names written only in Nepali on the map, with their English spelling. */
const LATIN_NAMES: Record<string, string> = {
  गौशाला: "Gaushala",
  चाबहिल: "Chabahil",
  सिर्जनानगर: "Sirjananagar",
};
/** Typing mistakes on the map. */
const SPELLINGS: Record<string, string> = {
  "Ciy Center": "City Center",
  Suryabinayek: "Suryabinayak",
  "Suryabinayak to bhaktpur cancer hospital": "Suryabinayak",
  "Budhanilkantha Micro;Van to Ratna Park": "Budhanilkantha",
  "Shyam store lubhu": "Lubhu",
};

type Tags = Record<string, string>;
type Node = { type: "node"; id: number; lat: number; lon: number; tags?: Tags };
type Way = { type: "way"; id: number; nodes: number[] };
type Relation = { type: "relation"; id: number; tags: Tags; members: { type: string; ref: number; role: string }[] };
export type Download = { elements: (Node | Way | Relation)[] };
type Stop = OsmStop & { joinedOsmRefs: string[] };
type Point = { x: number; y: number };

/** Metres east and north, close enough within the valley. */
export function toPoint({ lat, lon }: { lat: number; lon: number }): Point {
  return { x: lon * 111_320 * Math.cos((27.7 * Math.PI) / 180), y: lat * 110_574 };
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** "Anamnagar Bus Stop" is "Anamnagar"; Nepali-only names get their English spelling. */
export function cleanName(name: string): string {
  let clean = name.trim().replace(/\s+/g, " ");
  clean = LATIN_NAMES[clean] ?? clean;
  // "Gaushala Chok गौशाला चोक ६६७" is written in both scripts: keep the English.
  if (/\p{Script=Latin}/u.test(clean)) clean = clean.replace(/[\p{Script=Devanagari}]+/gu, "").replace(/\s+/g, " ").trim();
  clean = clean.replace(/\s+(bus\s*stop|bus\s*station|bus\s*stand|stop)$/i, "").trim();
  clean = SPELLINGS[clean] ?? clean;
  // Names typed in lower case get capitals; names with capitals are kept as they are.
  return clean === clean.toLowerCase() ? clean.replace(/(^|\s)\p{Ll}/gu, (letter) => letter.toUpperCase()) : clean;
}

/** One key for the spellings of a name: "Kalanki", "kalankee" and "Kalaⁿki" agree. */
export function nameKey(name: string): string {
  return cleanName(name)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/aa/g, "a")
    .replace(/w/g, "v")
    .replace(/sh/g, "s");
}

/**
 * The road of a route as one line, from its ways in the order the map lists them.
 * Each way is turned to start where the line so far ends. Roundabouts are left
 * out: the next road joins the line again.
 */
export function routeLine(ways: number[][], position: (node: number) => Point): Point[] {
  const roads = ways.filter((nodes) => nodes.length > 1 && nodes[0] !== nodes.at(-1));
  const line: number[] = [];
  for (const [index, nodes] of roads.entries()) {
    if (line.length === 0) {
      // The first way points to the second one.
      const next = roads[index + 1];
      const touches = (node: number) => next && (next[0] === node || next.at(-1) === node);
      line.push(...(touches(nodes[0]!) && !touches(nodes.at(-1)!) ? [...nodes].reverse() : nodes));
      continue;
    }
    const end = position(line.at(-1)!);
    const forward = distance(end, position(nodes[0]!)) <= distance(end, position(nodes.at(-1)!));
    const turned = forward ? nodes : [...nodes].reverse();
    line.push(...(turned[0] === line.at(-1) ? turned.slice(1) : turned));
  }
  return line.map(position);
}

/** Where a point is along a line: every stretch of road it is near, by its distance from the start. */
export function passes(line: Point[], point: Point, within: number): { along: number; away: number }[] {
  const found: { along: number; away: number }[] = [];
  let start = 0;
  let near: { along: number; away: number } | undefined;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const length = distance(a, b);
    const share = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length ** 2));
    const away = distance(point, { x: a.x + share * (b.x - a.x), y: a.y + share * (b.y - a.y) });
    if (away <= within) {
      if (!near || away < near.away) near = { along: start + share * length, away };
    } else if (near) {
      found.push(near);
      near = undefined;
    }
    start += length;
  }
  if (near) found.push(near);
  return found;
}

/** The part of a line after (or before) the place where it first (or last) passes a point. */
export function cutLine(line: Point[], points: Point[], keep: "after" | "before"): Point[] {
  const found = points.flatMap((point) => passes(line, point, LISTED_STOP_METERS)).map(({ along }) => along);
  if (found.length === 0) throw new Error("the road does not pass this stop");
  const at = keep === "after" ? Math.min(...found) : Math.max(...found);
  const before: Point[] = [line[0]!];
  let start = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const length = distance(a, b);
    if (start + length >= at) {
      const share = length === 0 ? 0 : (at - start) / length;
      const cut = { x: a.x + share * (b.x - a.x), y: a.y + share * (b.y - a.y) };
      return keep === "after" ? [cut, ...line.slice(i)] : [...before, cut];
    }
    before.push(b);
    start += length;
  }
  return keep === "after" ? line.slice(-1) : line;
}

/**
 * The stops of a route in the order its road passes them. `listed` are the ones
 * the map names for it, which may stand back from the road; `beside` are other
 * stops close to it. The map's own order of stops is often wrong, so it is not used.
 * Returns the refs, and the listed stops that are nowhere near the road.
 */
export function orderStops(
  line: Point[],
  listed: { ref: string; points: Point[] }[],
  beside: { ref: string; points: Point[] }[],
): { order: string[]; offRoad: string[] } {
  const firstPass = (points: Point[], within: number) =>
    Math.min(...points.flatMap((point) => passes(line, point, within)).map(({ along }) => along));
  const placed = new Map<string, number>();
  const offRoad: string[] = [];
  for (const stop of listed) {
    const along = firstPass(stop.points, LISTED_STOP_METERS);
    if (Number.isFinite(along)) placed.set(stop.ref, along);
    else offRoad.push(stop.ref);
  }
  for (const stop of beside) {
    if (placed.has(stop.ref) || offRoad.includes(stop.ref)) continue;
    const along = firstPass(stop.points, BESIDE_ROAD_METERS);
    if (Number.isFinite(along)) placed.set(stop.ref, along);
  }
  return { order: [...placed].sort((a, b) => a[1] - b[1]).map(([ref]) => ref), offRoad };
}

/** A trip with one detour. `tripOf` gives the stops of a mapped relation in travel order. */
export function takeDetour(
  trip: string[],
  { from, legs }: Detour,
  tripOf: (relation: number) => string[],
  nameOf: (ref: string) => string,
): string[] {
  const between = (stops: string[], start: string, end: string) => {
    const first = stops.findIndex((ref) => nameOf(ref) === start);
    const last = stops.findIndex((ref, i) => i > first && nameOf(ref) === end);
    if (first < 0 || last < 0) throw new Error(`no way from ${start} to ${end} to take a detour`);
    return { first, last };
  };
  const { first, last } = between(trip, from, legs.at(-1)!.to);
  const way = [trip[first]!];
  let start = from;
  for (const { like, to } of legs) {
    const mapped = tripOf(like);
    const part = between(mapped, start, to);
    way.push(...mapped.slice(part.first + 1, part.last + 1));
    start = to;
  }
  return [...trip.slice(0, first), ...way, ...trip.slice(last + 1)];
}

/** Puts the detours into the guessed return trips. */
export function addDetours(routes: OsmRoute[], nameOf: (ref: string) => string): OsmRoute[] {
  const tripOf = (relation: number) => {
    const mapped = routes.find(({ osmRef }) => osmRef === `relation/${relation}`);
    if (!mapped) throw new Error(`relation ${relation} is not imported`);
    return mapped.stops;
  };
  return routes.map((route) => {
    const detours = route.osmRef.endsWith("#reverse") ? LINES[Number(/\d+/.exec(route.osmRef)![0])]?.detours : undefined;
    return detours ? { ...route, stops: detours.reduce((trip, detour) => takeDetour(trip, detour, tripOf, nameOf), route.stops) } : route;
  });
}

/** Builds both files from a download and the current stops. */
export function build(download: Download, current: Stop[]): { stops: Stop[]; routes: OsmRoute[]; report: string[] } {
  const nodes = new Map<number, Node>();
  const ways = new Map<number, Way>();
  const relations = new Map<number, Relation>();
  for (const element of download.elements) {
    if (element.type === "node") nodes.set(element.id, { ...nodes.get(element.id), ...element });
    else if (element.type === "way") ways.set(element.id, element);
    else relations.set(element.id, element);
  }
  const report: string[] = [];
  const stops = current.map((stop) => ({ ...stop, joinedOsmRefs: [...stop.joinedOsmRefs] }));
  const byNode = new Map<string, Stop>();
  for (const stop of stops) for (const ref of [stop.osmRef, ...stop.joinedOsmRefs]) byNode.set(ref, stop);
  const pointsOf = (stop: Stop) => {
    const points = [stop.osmRef, ...stop.joinedOsmRefs]
      .map((ref) => nodes.get(Number(ref.split("/")[1])))
      .filter((node): node is Node => node?.lat !== undefined)
      .map(toPoint);
    return points.length > 0 ? points : [toPoint({ lat: stop.latitude, lon: stop.longitude })];
  };
  const nearest = (point: Point, within: number) =>
    stops
      .map((stop) => ({ stop, away: Math.min(...pointsOf(stop).map((p) => distance(p, point))) }))
      .filter(({ away }) => away <= within)
      .sort((a, b) => a.away - b.away)[0]?.stop;

  /** The stop for a node a route lists, adding it when the map names a new place. */
  function stopFor(node: Node): Stop | undefined {
    const ref = `node/${node.id}`;
    const known = byNode.get(ref);
    if (known) return known;
    const point = toPoint(node);
    const mapName = node.tags?.["name:en"] ?? node.tags?.name;
    if (!mapName) return nearest(point, UNNAMED_STOP_METERS);
    const name = cleanName(mapName);
    if (/\p{Script=Devanagari}/u.test(name)) {
      report.push(`left out ${ref}: "${mapName}" has no English spelling`);
      return nearest(point, UNNAMED_STOP_METERS);
    }
    const same = stops.find(
      (stop) => nameKey(stop.name) === nameKey(name) && pointsOf(stop).some((p) => distance(p, point) <= SAME_PLACE_METERS),
    );
    if (same) {
      same.joinedOsmRefs.push(ref);
      byNode.set(ref, same);
      return same;
    }
    const nepali = node.tags?.["name:ne"] ?? (/\p{Script=Devanagari}/u.test(mapName) ? mapName : null);
    const namesake = stops.some((stop) => nameKey(stop.name) === nameKey(name));
    const stop: Stop = {
      osmRef: ref,
      joinedOsmRefs: [],
      name,
      nameNe: nepali,
      landmark: namesake ? (nearest(point, Infinity)?.name ?? null) : null,
      latitude: node.lat,
      longitude: node.lon,
      aliases: [],
    };
    report.push(`added stop ${ref} "${name}"`);
    stops.push(stop);
    byNode.set(ref, stop);
    return stop;
  }

  function stopsOf(relationId: number, line: Line, direction: Direction): string[] {
    const relation = relations.get(relationId);
    if (!relation) throw new Error(`relation ${relationId} is not in the download`);
    const position = (id: number) => {
      const node = nodes.get(id);
      if (node?.lat === undefined) throw new Error(`node ${id} of relation ${relationId} has no position`);
      return toPoint(node);
    };
    const drawn = routeLine(
      relation.members
        .filter((member) => member.type === "way" && !member.role.startsWith("platform"))
        .map((member) => ways.get(member.ref)?.nodes ?? []),
      position,
    );
    const { exactly } = direction;
    const named = exactly && stops.find((stop) => nameKey(stop.name) === nameKey(direction[exactly]));
    if (exactly && !named) throw new Error(`no stop is called ${direction[exactly]}`);
    const road = named ? cutLine(drawn, pointsOf(named), exactly === "from" ? "after" : "before") : drawn;
    const listed: Stop[] = [];
    for (const member of relation.members) {
      const node = member.type === "node" ? nodes.get(member.ref) : undefined;
      const stop = node && stopFor(node);
      if (stop && listed.at(-1) !== stop) listed.push(stop);
    }
    const entry = (stop: Stop) => ({ ref: stop.osmRef, points: pointsOf(stop) });
    const { order, offRoad } = orderStops(
      road,
      listed.filter((stop) => stop !== named).map(entry),
      stops.filter((stop) => stop !== named).map(entry),
    );
    if (named) order.splice(exactly === "from" ? 0 : order.length, 0, named.osmRef);
    for (const ref of offRoad) report.push(`left out ${byNode.get(ref)!.name} (${ref}): far from the road of relation/${relationId}`);
    if (order.length < 2) throw new Error(`relation ${relationId} has fewer than two stops`);
    // The ways of a route are not always listed in travel order: start at the named end.
    // A place with no stop of its name counts as near both ends, so the other end decides.
    const near = (ref: string, place: string) => {
      const here = pointsOf(byNode.get(ref)!);
      const found = Math.min(
        ...stops
          .filter((stop) => nameKey(stop.name).includes(nameKey(place)))
          .flatMap((stop) => pointsOf(stop).flatMap((p) => here.map((q) => distance(p, q)))),
      );
      return Number.isFinite(found) ? found : 0;
    };
    const fromStart = near(order[0]!, direction.from) + near(order.at(-1)!, direction.to);
    const fromEnd = near(order.at(-1)!, direction.from) + near(order[0]!, direction.to);
    if (fromEnd < fromStart) order.reverse();
    if (line.circular && order[0] !== order.at(-1)) order.push(order[0]!);
    const first = byNode.get(order[0]!)!.name;
    const last = byNode.get(order.at(-1)!)!.name;
    report.push(
      `relation/${relationId} ${line.name}, ${direction.from} to ${direction.to}: ` +
        `${order.length} stops (${listed.length} listed), ${first} … ${last}`,
    );
    return order;
  }

  const routes: OsmRoute[] = [];
  const label = ({ from, to }: Direction) => `${from} to ${to}`;
  for (const [id, line] of Object.entries(LINES)) {
    const ref = `relation/${id}`;
    const there = stopsOf(Number(id), line, line.direction);
    if (line.circular) {
      routes.push({ osmRef: ref, reverseOsmRef: null, routeName: line.name, directionLabel: "Circular", vehicleType: line.vehicle, stops: there });
      continue;
    }
    if (line.back === "unknown") {
      routes.push({ osmRef: ref, reverseOsmRef: null, routeName: line.name, directionLabel: label(line.direction), vehicleType: line.vehicle, stops: there });
      continue;
    }
    const backRef = line.back ? `relation/${line.back.relation}` : `${ref}#reverse`;
    const back = line.back ? stopsOf(line.back.relation, line, line.back.direction) : [...there].reverse();
    const backDirection = line.back?.direction ?? go(line.direction.to, line.direction.from);
    routes.push(
      { osmRef: ref, reverseOsmRef: backRef, routeName: line.name, directionLabel: label(line.direction), vehicleType: line.vehicle, stops: there },
      { osmRef: backRef, reverseOsmRef: ref, routeName: line.name, directionLabel: label(backDirection), vehicleType: line.vehicle, stops: back },
    );
  }
  // By name in lower case, as the first file was; a stable sort keeps the rest in place.
  const lower = (stop: Stop) => stop.name.toLowerCase();
  stops.sort((a, b) => (lower(a) < lower(b) ? -1 : lower(a) > lower(b) ? 1 : 0));
  return { stops, routes: addDetours(routes, (ref) => byNode.get(ref)!.name), report };
}

async function main(file: string | undefined): Promise<void> {
  if (!file) {
    console.log(`Download the routes from OpenStreetMap first, for example:

  curl -o osm.json --data-urlencode 'data=${OVERPASS_QUERY.replace(/\n/g, " ")}' \\
    https://overpass-api.de/api/interpreter

then run this again with the file: npm --prefix backend run db:build:osm -- osm.json`);
    return;
  }
  const read = async (name: string) => JSON.parse(await readFile(name, "utf8"));
  const { stops, routes, report } = build(await read(file), await read(path.join(IMPORT_DIR, "stops.json")));
  for (const line of report) console.log(`  ${line}`);
  // One row a line, spaced as before, so that a new download changes few lines.
  const row = (value: unknown) => JSON.stringify(value, null, 1).replace(/\n\s*/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]").replace(/\{ /g, "{").replace(/ \}/g, "}");
  const write = (name: string, rows: unknown[]) =>
    writeFile(path.join(IMPORT_DIR, name), `[\n${rows.map(row).join(",\n")}\n]\n`);
  await write("stops.json", stops);
  await write("routes.json", routes);
  console.log(`  wrote ${stops.length} stops and ${routes.length} routes`);
}

// Run directly from the command line.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main(process.argv[2]).catch((error) => {
    console.error(`[build] ${(error as Error).message}`);
    process.exitCode = 1;
  });
}
