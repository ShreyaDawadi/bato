/** Browsing bus routes: the list, and one route with its stops. */
import { pool } from "../config/database.js";
import { loadSql } from "../db/loadSql.js";
import { escapeLike, normalizeSearchText } from "../utils/searchText.js";
import { MAX_WALK_METERS } from "./journeyService.js";
import type { StopOnMap, VerificationStatus } from "./stopService.js";

const LIST_SQL = loadSql("list_routes.sql");
const DETAILS_SQL = loadSql("route_details.sql");

/** One direction of travel; the return trip is a separate route. */
export type RouteBase = {
  id: string;
  routeName: string;
  routeCode: string | null;
  directionLabel: string;
  verificationStatus: VerificationStatus;
  vehicleType: { code: string; nameEn: string; nameNe: string };
};

export type RouteSummary = RouteBase & {
  totalStops: number;
  firstStop: string | null;
  lastStop: string | null;
  /** The Nepali names of the same stops, when they have one. */
  firstStopNe: string | null;
  lastStopNe: string | null;
};

export type RouteDetails = RouteBase & {
  lastVerifiedAt: Date | null;
  reverseRouteId: string | null;
  stops: StopOnMap[];
};

/** A stop this close is the same place, whatever its name. */
const SAME_PLACE_METERS = 100;

export type RouteFilter = { q?: string; vehicleType?: string; stop?: string; ids?: string[]; limit: number; offset: number };

export type RouteList = {
  total: number;
  routes: RouteSummary[];
  /** The stop of the filter; null without one, or when it does not exist. */
  stop: { id: string; name: string; nameNe: string | null } | null;
};

export async function listRoutes(filter: RouteFilter): Promise<RouteList> {
  const pattern = filter.q === undefined ? null : escapeLike(normalizeSearchText(filter.q));
  const { rows } = await pool.query<RouteList>(LIST_SQL, [
    pattern,
    filter.vehicleType ?? null,
    filter.limit,
    filter.offset,
    filter.stop ?? null,
    MAX_WALK_METERS,
    SAME_PLACE_METERS,
    filter.ids ?? null,
  ]);
  return rows[0]!; // the query always returns exactly one row
}

/** Returns null when the route does not exist or is not active. */
export async function getRoute(id: string): Promise<RouteDetails | null> {
  const { rows } = await pool.query<RouteDetails>(DETAILS_SQL, [id]);
  return rows[0] ?? null;
}
