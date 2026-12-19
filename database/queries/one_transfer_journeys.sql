-- One-transfer journeys: two buses that meet at a stop, or at two stops a short
-- walk apart. $1 to $6 are the same as in direct_journeys.sql, and
-- $7 = the farthest walk between the two buses, in metres.
WITH starts AS (
  SELECT * FROM unnest($1::bigint[], $2::int[]) AS start (stop_id, meters)
),
ends AS (
  SELECT * FROM unnest($3::bigint[], $4::int[]) AS finish (stop_id, meters)
),
first_rides AS (
  -- Everywhere you can get to from the start without changing.
  SELECT board.route_id,
         starts.meters     AS walk_before,
         board.stop_order  AS board_order,
         onward.stop_id,
         onward.stop_order AS alight_order,
         row_number() OVER (PARTITION BY board.id ORDER BY onward.stop_order)::int AS stop_count
  FROM starts
  JOIN route_stops board ON board.stop_id = starts.stop_id
  JOIN routes r  ON r.id = board.route_id AND r.is_active
  JOIN stops  bs ON bs.id = board.stop_id AND bs.is_active
  JOIN route_stops onward ON onward.route_id = board.route_id
                         AND onward.stop_order > board.stop_order
  JOIN stops  os ON os.id = onward.stop_id AND os.is_active
),
second_rides AS (
  -- Everywhere you can come from to reach the destination without changing.
  SELECT alight.route_id,
         earlier.stop_id,
         earlier.stop_order AS board_order,
         alight.stop_order  AS alight_order,
         ends.meters        AS walk_after,
         row_number() OVER (PARTITION BY alight.id ORDER BY earlier.stop_order DESC)::int AS stop_count
  FROM ends
  JOIN route_stops alight ON alight.stop_id = ends.stop_id
  JOIN routes r  ON r.id = alight.route_id AND r.is_active
  JOIN stops  ds ON ds.id = alight.stop_id AND ds.is_active
  JOIN route_stops earlier ON earlier.route_id = alight.route_id
                          AND earlier.stop_order < alight.stop_order
  JOIN stops  es ON es.id = earlier.stop_id AND es.is_active
),
-- Buses that do the whole trip, with the least walking each of them needs.
direct AS (
  SELECT f.route_id, min(f.walk_before + ends.meters) AS walk
  FROM first_rides f
  JOIN ends USING (stop_id)
  GROUP BY f.route_id
),
-- Where you can change: at the stop itself, or at another one nearby.
changes AS (
  SELECT a.stop_id AS off_id, a.stop_id AS on_id, 0 AS meters
  FROM (SELECT DISTINCT stop_id FROM first_rides) a
  UNION ALL
  SELECT off_stop.id, on_stop.id, round(ST_Distance(off_stop.location, on_stop.location))::int
  FROM (SELECT DISTINCT stop_id FROM first_rides) a
  JOIN stops off_stop ON off_stop.id = a.stop_id
  JOIN stops on_stop  ON on_stop.id <> off_stop.id
                     AND ST_DWithin(on_stop.location, off_stop.location, $7::float8)
  WHERE on_stop.id IN (SELECT stop_id FROM second_rides)
),
found AS (
  SELECT f.route_id     AS first_route_id,
         f.walk_before,
         f.board_order  AS first_board_order,
         f.alight_order AS first_alight_order,
         f.stop_count   AS first_stop_count,
         c.off_id,
         c.on_id,
         c.meters       AS walk_between,
         s.route_id     AS second_route_id,
         s.board_order  AS second_board_order,
         s.alight_order AS second_alight_order,
         s.stop_count   AS second_stop_count,
         s.walk_after,
         f.walk_before + c.meters + s.walk_after AS walk
  FROM first_rides f
  JOIN changes c      ON c.off_id = f.stop_id
  JOIN second_rides s ON s.stop_id = c.on_id AND s.route_id <> f.route_id
),
-- Two routes may meet in several places; keep the best one: the least walking,
-- then the fewest stops.
best AS (
  SELECT DISTINCT ON (first_route_id, second_route_id) *
  FROM found
  WHERE (walk = 0
         OR (walk < $5::int
             -- Do not ride away only to walk back to where you were.
             AND off_id NOT IN (SELECT stop_id FROM starts UNION ALL SELECT stop_id FROM ends)
             AND on_id  NOT IN (SELECT stop_id FROM starts UNION ALL SELECT stop_id FROM ends)))
    AND off_id <> ALL (SELECT stop_id FROM starts WHERE meters = 0)
    AND off_id <> ALL (SELECT stop_id FROM ends   WHERE meters = 0)
    -- Changing is pointless if one of the buses does the whole trip without more walking.
    AND NOT EXISTS (
      SELECT 1 FROM direct d
      WHERE d.route_id IN (first_route_id, second_route_id) AND d.walk <= found.walk)
  ORDER BY first_route_id, second_route_id, walk, first_stop_count + second_stop_count,
           first_stop_count, first_board_order, second_alight_order
)
SELECT *
FROM best
ORDER BY first_stop_count + second_stop_count + walk / 100.0, first_route_id, second_route_id
LIMIT $6;
