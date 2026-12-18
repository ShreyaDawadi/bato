/**
 * Journey search: which buses go from one stop to another?
 *
 * The routing logic is SQL, in database/queries/. This service runs it and
 * shapes the result:
 *   1. find direct and one-transfer journeys (route ids and positions only),
 *   2. put them in order: fewest changes first, then fewest stops,
 *   3. load names and stop lists for the journeys that are returned.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool, PoolClient } from "pg";
import { pool } from "../config/database.js";
import { HttpError } from "../utils/httpError.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const loadSql = (file: string) =>
  readFileSync(path.resolve(here, "../../../database/queries", file), "utf8");

export const DIRECT_SQL = loadSql("direct_journeys.sql");
export const ONE_TRANSFER_SQL = loadSql("one_transfer_journeys.sql");
const LEG_DETAILS_SQL = loadSql("leg_details.sql");

type VerificationStatus = "demo" | "unverified" | "community" | "verified";

export type JourneyStop = {
  id: string;
  name: string;
  nameNe: string | null;
  verificationStatus: VerificationStatus;
};

export type JourneyLeg = {
  routeId: string;
  routeName: string;
  routeCode: string | null;
  directionLabel: string;
  verificationStatus: VerificationStatus;
  vehicleType: { code: string; nameEn: string; nameNe: string };
  /** From the boarding stop to the alighting stop, both included. */
  stops: JourneyStop[];
};

export type Journey = {
  transfers: number;
  /** Stops travelled, not counting the one where you first board. */
  stopCount: number;
  legs: JourneyLeg[];
};

type Ride = { routeId: string; boardOrder: number; alightOrder: number };
type Candidate = { stopCount: number; rides: Ride[] };

type DirectRow = { route_id: string; board_order: number; alight_order: number; stop_count: number };
type TransferRow = {
  first_route_id: string;
  first_board_order: number;
  first_alight_order: number;
  first_stop_count: number;
  second_route_id: string;
  second_board_order: number;
  second_alight_order: number;
  second_stop_count: number;
};

/** Returns an empty list when no direct or one-transfer journey exists. */
export async function findJourneys(
  fromStopId: string,
  toStopId: string,
  { db = pool, limit = 5 }: { db?: Pool | PoolClient; limit?: number } = {},
): Promise<Journey[]> {
  if (fromStopId === toStopId) {
    throw new HttpError(400, "SAME_STOP", "Start and destination must be different stops");
  }
  const params = [fromStopId, toStopId, limit];
  const direct = await db.query<DirectRow>(DIRECT_SQL, params);
  const transfer = await db.query<TransferRow>(ONE_TRANSFER_SQL, params);

  // Each query is already sorted by stop count, so direct-then-transfer is the final order.
  const candidates: Candidate[] = [
    ...direct.rows.map((r) => ({
      stopCount: r.stop_count,
      rides: [{ routeId: r.route_id, boardOrder: r.board_order, alightOrder: r.alight_order }],
    })),
    ...transfer.rows.map((r) => ({
      stopCount: r.first_stop_count + r.second_stop_count,
      rides: [
        { routeId: r.first_route_id, boardOrder: r.first_board_order, alightOrder: r.first_alight_order },
        { routeId: r.second_route_id, boardOrder: r.second_board_order, alightOrder: r.second_alight_order },
      ],
    })),
  ].slice(0, limit);
  if (candidates.length === 0) return [];

  const rides = candidates.flatMap((c) => c.rides);
  const { rows: legs } = await db.query<JourneyLeg>(LEG_DETAILS_SQL, [
    rides.map((r) => r.routeId),
    rides.map((r) => r.boardOrder),
    rides.map((r) => r.alightOrder),
  ]);

  // legs is one flat list in the same order as rides; hand each journey its share.
  let next = 0;
  return candidates.map(({ stopCount, rides: own }) => ({
    transfers: own.length - 1,
    stopCount,
    legs: legs.slice(next, (next += own.length)),
  }));
}
