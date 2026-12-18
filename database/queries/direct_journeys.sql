-- Direct journeys: one bus from stop $1 to stop $2. At most $3 results.
--
-- Self-join: route_stops appears twice, once as the stop where you board and
-- once as a stop further along the SAME route.
WITH rides AS (
  SELECT board.route_id,
         board.stop_order  AS board_order,
         onward.stop_id,
         onward.stop_order AS alight_order,
         -- 1 for the next stop, 2 for the one after, ... counted from real rows,
         -- because stop_order may have gaps.
         row_number() OVER (PARTITION BY board.id ORDER BY onward.stop_order)::int AS stop_count
  FROM route_stops board
  JOIN routes r  ON r.id = board.route_id AND r.is_active
  JOIN stops  bs ON bs.id = board.stop_id AND bs.is_active
  -- Direction rule: you can only travel to a LATER position.
  JOIN route_stops onward ON onward.route_id = board.route_id
                         AND onward.stop_order > board.stop_order
  JOIN stops  os ON os.id = onward.stop_id AND os.is_active
  WHERE board.stop_id = $1
),
-- A circular route can pass a stop twice; keep its shortest ride only.
best AS (
  SELECT DISTINCT ON (route_id) route_id, board_order, alight_order, stop_count
  FROM rides
  WHERE stop_id = $2
  ORDER BY route_id, stop_count, board_order
)
SELECT route_id, board_order, alight_order, stop_count
FROM best
ORDER BY stop_count, route_id
LIMIT $3;
