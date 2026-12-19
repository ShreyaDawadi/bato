-- The stops within a short walk of the start ($1) and of the destination ($2),
-- at most $3 metres away. Each of the two is in its own list with 0 metres.
-- Distances are straight lines: Bato does not know the footpaths.
SELECT CASE WHEN here.id = $1 THEN 'start' ELSE 'end' END AS side,
       s.id,
       round(COALESCE(ST_Distance(s.location, here.location), 0))::int AS meters
FROM stops here
JOIN stops s ON s.is_active AND (s.id = here.id OR ST_DWithin(s.location, here.location, $3::float8))
WHERE here.id IN ($1, $2) AND here.is_active
ORDER BY side, meters, s.id;
