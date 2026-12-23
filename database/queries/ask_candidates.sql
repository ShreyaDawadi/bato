-- Details of the stops that may be meant in a question: $1 = stop ids,
-- $2 = the longest walk in metres.
--
-- "reachable" = a bus on an active route stops here or within that walk; many
-- imported stops have no known route. "near" = the closest stop with another
-- name, to tell apart stops that share one.
SELECT s.id, s.name, s.name_ne AS "nameNe", s.area, s.municipality, s.landmark,
       s.verification_status AS "verificationStatus",
       ST_Y(s.location::geometry) AS latitude, ST_X(s.location::geometry) AS longitude,
       EXISTS (
         SELECT 1
         FROM stops other
         JOIN route_stops rs ON rs.stop_id = other.id
         JOIN routes r ON r.id = rs.route_id AND r.is_active
         WHERE other.is_active AND (other.id = s.id OR ST_DWithin(other.location, s.location, $2::float8))
       ) AS reachable,
       near.stop AS near
FROM stops s
LEFT JOIN LATERAL (
  SELECT json_build_object('name', other.name, 'nameNe', other.name_ne) AS stop
  FROM stops other
  WHERE other.is_active AND other.location IS NOT NULL AND s.location IS NOT NULL
    AND lower(other.name) <> lower(s.name)
  ORDER BY other.location <-> s.location
  LIMIT 1
) near ON true
WHERE s.id = ANY ($1::bigint[]) AND s.is_active;
