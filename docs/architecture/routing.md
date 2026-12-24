# Journey Search

Finds journeys between two stops with up to **three changes**, with short walks. The
API endpoint is `GET /api/v1/journeys` ([details](../api/endpoints.md)).

| File | Role |
|---|---|
| `database/queries/walking_options.sql` | stops within a walk of the start and the destination |
| `database/queries/direct_journeys.sql` | one bus, start to destination |
| `database/queries/one_transfer_journeys.sql` | two buses that share a stop, or stop close to each other |
| `database/queries/network_rides.sql`, `network_walks.sql` | the whole network, for the graph search |
| `backend/src/services/routingGraph.ts` | `findMoreChanges`: journeys with two or three changes |
| `database/queries/leg_details.sql` | names and ordered stop list (JSON aggregation) |
| `backend/src/services/journeyService.ts` | `findJourneys(from, to)`: runs and combines them |

## How it works

**Direct.** `route_stops` is joined to itself: once as the stop where you board,
once as a later stop on the same route. The direction rule is one comparison:
`onward.stop_order > board.stop_order`.

**One transfer.** Two lists (CTEs) are built: everywhere you can *get to* from
the start, and everywhere you can *come from* to reach the destination. A stop
that is in both lists, on different routes, is a place to change.

**Two or three changes.** When SQL finds fewer journeys than asked for, a graph search
looks further. It loads the active routes with their active stops, and the walks of up
to 500 m between stops, then works in rounds, like the RAPTOR algorithm of journey
planners: round *k* knows the cheapest way to reach every stop with *k* buses. A round
rides every route that can be boarded where the previous round ended, then adds the
short walks to the next bus. Rounds 3 and 4 (two and three changes) give the answers.
"Cheapest" is the same measure as below: stops, with 100 m on foot like one stop.
The network is loaded for each search, in the same transaction, so it can never be out
of date after an admin changes a route.

**Walking.** The search does not begin at one stop but at all stops within 500 m of
the start, each with its distance, and ends in the same way. Two buses can also meet
at two stops up to 500 m apart. Distances are straight lines between the stops.

## Rules

- For each route, the ride with the least walking is kept, so nobody is told to walk
  along the road the bus takes.
- All walks together must be shorter than walking straight to the destination.
- If the two stops are within 500 m, walking the whole way is the first answer.
- Inactive routes are never used. Inactive stops are skipped and not counted.
- If a circular route offers several rides, only the shortest is kept.
- For each pair of routes, only the best place to change is kept.
- A change is not suggested when either bus already does the whole trip without more walking.
- A journey with more changes is only kept when it has fewer stops than every journey
  with fewer changes. A bus that does the whole trip without walking is never left for
  another one, and no journey takes the same route twice or rides back to the start.
- Order: fewest changes first, then fewest stops; 100 m on foot count like one stop. Five results by default.
- The page says why: in what the first journey is the best of the list, and how each other
  one differs from it in changes, stops and walking (`why.ts` in the frontend). Walks that
  differ by less than 50 m count as the same.
- Every route and stop in the result carries its `verificationStatus`, so the
  interface can label data that is not verified.

## Limitations

- Bato does not know footpaths, rivers or where a road can be crossed, so a real walk
  can be much longer than the straight line.
- At most three changes. Each stop keeps only its cheapest way per round, so when two
  journeys tie, one of them can hide the other.
- "Best" means fewest stops. There is no time, distance or fare data yet.

## Performance

Measured on 2026-12-19 with `npm run db:explain` (from `backend/`), on a
generated network of 2,000 stops spread over the valley and 400 routes with 30
stops each. The script rolls everything back afterwards. In this run, 13 stops
were within a walk of the start or the destination.

| Query | Planning | Execution |
|---|---|---|
| Walking | 0.60 ms | 0.14 ms |
| Direct | 0.94 ms | 1.06 ms |
| One transfer | 2.62 ms | 13.74 ms |

The graph search was measured on 2026-12-22 with the same network, in its worst case:
nothing to beat, so every round runs. Median of 5 runs: **75 ms**, including loading the
network from the database. It does not run when SQL already found enough journeys, or
when one of them has 3 stops or fewer.

These are single runs with a warm cache, for one pair of stops. Before walking was
added, the search with one transfer took 0.57 ms: it now starts and ends at several
stops and also looks for changes between nearby stops.
