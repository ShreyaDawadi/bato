/**
 * "Ask Bato": from a question to a start and a destination, to the stop whose
 * buses it asks about, or to the routes it is about.
 *
 * The AI service finds the places in the question and compares them with the
 * names of our stops. This service decides what that means: one certain stop, or
 * a few to choose from. The journey itself is always found by journeyService.ts,
 * so an answer never contains a bus that is not in the database.
 */
import { pool } from "../config/database.js";
import { loadSql } from "../db/loadSql.js";
import { HttpError } from "../utils/httpError.js";
import { understandQuestion, type PlaceInQuestion } from "./aiServiceClient.js";
import { MAX_WALK_METERS } from "./journeyService.js";
import { listRoutes, type RouteSummary } from "./routeService.js";
import type { Stop } from "./stopService.js";

const CANDIDATES_SQL = loadSql("ask_candidates.sql");

/** A name at least this similar (0-100) is taken as understood... */
const SURE_SCORE = 88;
/** ...unless another stop is almost as similar. */
const CLEAR_LEAD = 4;
/** Stops with the same name that are this close are one place, e.g. both sides of a big road. */
const SAME_PLACE_METERS = 1_000;
const MAX_CHOICES = 7;

export type StopName = Pick<Stop, "name" | "nameNe">;
export type AskChoice = Stop & { near: StopName | null };
export type AskedPlace = {
  /** The words of the question. */
  heard: string;
  /** Set when there is no doubt. */
  stop: Stop | null;
  /** Otherwise the stops it may be, best first. Empty = no such stop. */
  choices: AskChoice[];
};
export type AskAnswer = {
  from: AskedPlace | null;
  to: AskedPlace | null;
  /** Set alone: "which buses stop at Kalanki?" */
  about: AskedPlace | null;
  /** Set alone: "where does the Sajha bus go?" One trip of each route it may be, best first. */
  routes: RouteSummary[];
};

type Candidate = AskChoice & { latitude: number | null; longitude: number | null; reachable: boolean };
type Scored = { candidate: Candidate; score: number };

/** Good enough for a few kilometres. Unknown positions are far from everything. */
function metersBetween(a: Candidate, b: Candidate): number {
  if (a.latitude === null || a.longitude === null || b.latitude === null || b.longitude === null) return Infinity;
  const north = (a.latitude - b.latitude) * 111_000;
  const east = (a.longitude - b.longitude) * 111_000 * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(north, east);
}

const toStop = ({ id, name, nameNe, area, municipality, landmark, verificationStatus }: Candidate): Stop => ({
  id, name, nameNe, area, municipality, landmark, verificationStatus,
});

function decide(place: PlaceInQuestion | null, candidates: Map<string, Candidate>): AskedPlace | null {
  if (!place) return null;
  const scored: Scored[] = place.matches
    .flatMap(({ id, score }) => (candidates.has(id) ? [{ candidate: candidates.get(id)!, score }] : []))
    // Of equally similar stops, those with a bus come first.
    .sort((a, b) => b.score - a.score || Number(b.candidate.reachable) - Number(a.candidate.reachable));

  // Leave out a stop when a better one with the same name is close, or has a bus and this one has not.
  const distinct: Scored[] = [];
  for (const next of scored) {
    const twin = distinct.some(
      ({ candidate }) =>
        candidate.name.toLowerCase() === next.candidate.name.toLowerCase() &&
        ((candidate.reachable && !next.candidate.reachable) ||
          metersBetween(candidate, next.candidate) <= SAME_PLACE_METERS),
    );
    if (!twin) distinct.push(next);
  }

  const best = distinct[0];
  const rivals = distinct.filter(
    ({ candidate, score }) =>
      candidate !== best?.candidate &&
      score > best!.score - CLEAR_LEAD &&
      // A stop around the corner gives the same journeys, because the search includes walks.
      metersBetween(candidate, best!.candidate) > MAX_WALK_METERS,
  );
  const clearName = best !== undefined && best.score >= SURE_SCORE;
  const sure = clearName && rivals.length === 0;
  // When the name is clear but several stops have it, less similar names only distract.
  const possible = clearName ? [best, ...rivals] : distinct;
  return {
    heard: place.text,
    stop: sure ? toStop(best.candidate) : null,
    choices: sure
      ? []
      : possible.slice(0, MAX_CHOICES).map(({ candidate }) => ({ ...toStop(candidate), near: candidate.near })),
  };
}

async function routesInOrder(ids: string[]): Promise<RouteSummary[]> {
  if (ids.length === 0) return [];
  const { routes } = await listRoutes({ ids, limit: ids.length, offset: 0 });
  return routes.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

export async function askForJourney(question: string): Promise<AskAnswer> {
  const { rows: stops } = await pool.query<{ id: string; names: string[] }>(
    `SELECT s.id, array_remove(ARRAY[s.name, s.name_ne], NULL)
                  || ARRAY(SELECT a.alias FROM stop_aliases a WHERE a.stop_id = s.id ORDER BY a.id) AS names
     FROM stops s WHERE s.is_active ORDER BY s.id`,
  );
  const { rows: routes } = await pool.query<{ id: string; name: string; code: string | null; direction: string; vehicle: string }>(
    `SELECT r.id, r.route_name AS name, r.route_code AS code, r.direction_label AS direction, v.code AS vehicle
     FROM routes r JOIN vehicle_types v ON v.id = r.vehicle_type_id
     WHERE r.is_active ORDER BY r.route_name, r.id`,
  );
  const understood = await understandQuestion(question, stops, routes);
  if (!understood) {
    throw new HttpError(503, "ASK_UNAVAILABLE", "Questions cannot be answered right now. Choose the stops from the list.");
  }
  const { start, end, about } = understood;
  const ids = [start, end, about].flatMap((place) => place?.matches.map(({ id }) => id) ?? []);
  const { rows } = await pool.query<Candidate>(CANDIDATES_SQL, [ids, MAX_WALK_METERS]);
  const candidates = new Map(rows.map((row) => [row.id, row]));
  return {
    from: decide(start, candidates),
    to: decide(end, candidates),
    about: decide(about, candidates),
    routes: await routesInOrder(understood.routes),
  };
}
