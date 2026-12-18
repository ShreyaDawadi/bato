# Journey Search (Phase 3)

Finds **direct** and **one-transfer** journeys between two stops. The
API endpoint is `GET /api/v1/journeys` ([details](../api/endpoints.md)).

| File | Role |
|---|---|
| `database/queries/direct_journeys.sql` | one bus, start to destination |
| `database/queries/one_transfer_journeys.sql` | two buses that share a stop |
| `database/queries/leg_details.sql` | names and ordered stop list (JSON aggregation) |
| `backend/src/services/journeyService.ts` | `findJourneys(from, to)`: runs and combines them |

## How it works

**Direct.** `route_stops` is joined to itself: once as the stop where you board,
once as a later stop on the same route. The direction rule is one comparison:
`onward.stop_order > board.stop_order`.

**One transfer.** Two lists (CTEs) are built: everywhere you can *get to* from
the start, and everywhere you can *come from* to reach the destination. A stop
that is in both lists, on different routes, is a place to change.

## Rules

- Inactive routes are never used. Inactive stops are skipped and not counted.
- If a circular route offers several rides, only the shortest is kept.
- For each pair of routes, only the best place to change is kept.
- A change is not suggested when either bus already does the whole trip.
- Order: direct first, then fewest stops. Five results by default.
- Every route and stop in the result carries its `verificationStatus`, so the
  interface can label data that is not verified.

## Limitations

- Both buses must use the **same stop record**. Changing between two nearby
  stops, such as opposite sides of a road, needs walking connections (Phase 7).
- At most one change. More changes need the graph engine (Phase 8).
- "Best" means fewest stops. There is no time, distance or fare data yet.

## Performance

Measured on 2026-12-18 with `npm run db:explain` (from `backend/`), on a
generated network of 2,000 stops and 400 routes with 30 stops each. The script
rolls everything back afterwards.

| Query | Planning | Execution | Buffers |
|---|---|---|---|
| Direct | 0.47 ms | 0.28 ms | 286 |
| One transfer | 0.83 ms | 0.57 ms | 665 |

These are single runs with a warm cache, for one pair of stops. What the plans
show:

- `route_stops_stop_idx` finds the routes at a stop, and
  `route_stops_unique_order` reads each route's stops in order, so
  `route_stops` is never scanned in full.
- `routes` **is** scanned in full. With about 400 rows this takes about
  0.03 ms, and PostgreSQL judged it cheaper than using the index.
