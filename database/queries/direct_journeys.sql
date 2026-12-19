-- Direct journeys: one bus, with a short walk before or after it if needed.
--
-- $1, $2 = stops to get on at, and the metres to walk there (0 for the start itself)
-- $3, $4 = stops to get off at, and the metres to walk from there
-- $5 = the walks together must be shorter than this
-- $6 = at most this many results
--
-- Self-join: route_stops appears twice, once as the stop where you board and
-- once as a stop further along the SAME route.
WITH rides AS (
  SELECT board.route_id,
         start.meters      AS walk_before,
         board.stop_order  AS board_order,
         onward.stop_id,
         onward.stop_order AS alight_order,
         -- 1 for the next stop, 2 for the one after, ... counted from real rows,
         -- because stop_order may have gaps.
         row_number() OVER (PARTITION BY board.id ORDER BY onward.stop_order)::int AS stop_count
  FROM unnest($1::bigint[], $2::int[]) AS start (stop_id, meters)
  JOIN route_stops board ON board.stop_id = start.stop_id
  JOIN routes r  ON r.id = board.route_id AND r.is_active
  JOIN stops  bs ON bs.id = board.stop_id AND bs.is_active
  -- Direction rule: you can only travel to a LATER position.
  JOIN route_stops onward ON onward.route_id = board.route_id
                         AND onward.stop_order > board.stop_order
  JOIN stops  os ON os.id = onward.stop_id AND os.is_active
),
-- One ride per route: the least walking, then the fewest stops. A circular
-- route, for example, can pass a stop twice.
best AS (
  SELECT DISTINCT ON (route_id)
         route_id, walk_before, board_order, alight_order, stop_count, finish.meters AS walk_after
  FROM rides
  JOIN unnest($3::bigint[], $4::int[]) AS finish (stop_id, meters) USING (stop_id)
  WHERE walk_before + finish.meters = 0 OR walk_before + finish.meters < $5::int
  ORDER BY route_id, walk_before + finish.meters, stop_count, board_order
)
SELECT *
FROM best
-- 100 m on foot counts like one more stop on the bus.
ORDER BY stop_count + (walk_before + walk_after) / 100.0, route_id
LIMIT $6;
