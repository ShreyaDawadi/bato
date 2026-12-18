-- One-transfer journeys: first bus from stop $1 to a shared stop, second bus
-- from there to stop $2. At most $3 results.
WITH first_rides AS (
  -- Everywhere you can get to from $1 without changing.
  SELECT board.route_id,
         board.stop_order  AS board_order,
         onward.stop_id,
         onward.stop_order AS alight_order,
         row_number() OVER (PARTITION BY board.id ORDER BY onward.stop_order)::int AS stop_count
  FROM route_stops board
  JOIN routes r  ON r.id = board.route_id AND r.is_active
  JOIN stops  bs ON bs.id = board.stop_id AND bs.is_active
  JOIN route_stops onward ON onward.route_id = board.route_id
                         AND onward.stop_order > board.stop_order
  JOIN stops  os ON os.id = onward.stop_id AND os.is_active
  WHERE board.stop_id = $1
),
second_rides AS (
  -- Everywhere you can come from to reach $2 without changing.
  SELECT alight.route_id,
         earlier.stop_id,
         earlier.stop_order AS board_order,
         alight.stop_order  AS alight_order,
         row_number() OVER (PARTITION BY alight.id ORDER BY earlier.stop_order DESC)::int AS stop_count
  FROM route_stops alight
  JOIN routes r  ON r.id = alight.route_id AND r.is_active
  JOIN stops  ds ON ds.id = alight.stop_id AND ds.is_active
  JOIN route_stops earlier ON earlier.route_id = alight.route_id
                          AND earlier.stop_order < alight.stop_order
  JOIN stops  es ON es.id = earlier.stop_id AND es.is_active
  WHERE alight.stop_id = $2
),
-- Two routes may share several stops; keep the best place to change.
best AS (
  SELECT DISTINCT ON (f.route_id, s.route_id)
         f.route_id     AS first_route_id,
         f.board_order  AS first_board_order,
         f.alight_order AS first_alight_order,
         f.stop_count   AS first_stop_count,
         s.route_id     AS second_route_id,
         s.board_order  AS second_board_order,
         s.alight_order AS second_alight_order,
         s.stop_count   AS second_stop_count
  FROM first_rides f
  JOIN second_rides s ON s.stop_id = f.stop_id AND s.route_id <> f.route_id
  WHERE f.stop_id NOT IN ($1, $2)
    -- Changing is pointless if either bus already does the whole trip.
    AND NOT EXISTS (SELECT 1 FROM first_rides  d WHERE d.route_id = f.route_id AND d.stop_id = $2)
    AND NOT EXISTS (SELECT 1 FROM second_rides d WHERE d.route_id = s.route_id AND d.stop_id = $1)
  ORDER BY f.route_id, s.route_id, f.stop_count + s.stop_count, f.stop_count,
           f.board_order, s.alight_order
)
SELECT *
FROM best
ORDER BY first_stop_count + second_stop_count, first_route_id, second_route_id
LIMIT $3;
