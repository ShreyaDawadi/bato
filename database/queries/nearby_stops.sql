-- The nearest active stops where you can get on a bus: $1 = longitude,
-- $2 = latitude, $3 = farthest distance in metres, $4 = how many.
-- Distances are straight lines, not walking distances.
SELECT s.id, s.name, s.name_ne AS "nameNe", s.area, s.municipality, s.landmark,
       s.verification_status AS "verificationStatus",
       round(ST_Distance(s.location, here.point))::int AS "distanceMeters"
FROM (SELECT ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)::geography AS point) here
JOIN stops s ON s.is_active AND ST_DWithin(s.location, here.point, $3::float8)
WHERE EXISTS (
  SELECT 1
  FROM route_stops here_stop
  JOIN routes r ON r.id = here_stop.route_id AND r.is_active
  -- At the last stop of a route everybody gets off.
  JOIN route_stops later ON later.route_id = r.id AND later.stop_order > here_stop.stop_order
  JOIN stops next_stop ON next_stop.id = later.stop_id AND next_stop.is_active
  WHERE here_stop.stop_id = s.id AND later.stop_id <> s.id
)
ORDER BY ST_Distance(s.location, here.point), s.id
LIMIT $4;
