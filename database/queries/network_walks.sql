-- Short walks between two stops that buses serve, at most $1 metres apart, in
-- both directions. Distances are straight lines: Bato does not know the footpaths.
WITH served AS (
  SELECT DISTINCT rs.stop_id
  FROM route_stops rs
  JOIN routes r ON r.id = rs.route_id AND r.is_active
  JOIN stops  s ON s.id = rs.stop_id  AND s.is_active
)
SELECT a.id::text AS from_id,
       b.id::text AS to_id,
       round(ST_Distance(a.location, b.location))::int AS meters
FROM served sa
JOIN stops a ON a.id = sa.stop_id
JOIN stops b ON b.id <> a.id AND ST_DWithin(a.location, b.location, $1::float8)
JOIN served sb ON sb.stop_id = b.id;
