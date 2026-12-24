-- One page of active routes, plus how many match in total.
--
-- $1 = text to find in the name or code, LIKE-escaped lower case, or NULL for any
-- $2 = vehicle type code, or NULL for any
-- $3 = page size, $4 = how many to skip
-- $5 = id of a stop the route must serve, or NULL for any. Stops with the same name
--      up to $6 metres away count too, such as the other side of a big road, and any
--      stop up to $7 metres away, such as "Kalanki underground bridge" for Kalanki.
-- $8 = ids of the only routes to list, or NULL for any
WITH asked AS (
  SELECT id, name, name_ne, location FROM stops WHERE id = $5::bigint AND is_active
),
matching AS (
  SELECT r.id, r.route_name, r.route_code, r.direction_label, r.verification_status,
         v.code, v.name_en, v.name_ne
  FROM routes r
  JOIN vehicle_types v ON v.id = r.vehicle_type_id
  WHERE r.is_active
    AND ($2::text IS NULL OR v.code = $2)
    AND ($1::text IS NULL
         OR lower(r.route_name) LIKE '%' || $1 || '%'
         OR lower(r.route_code) LIKE '%' || $1 || '%')
    AND ($8::bigint[] IS NULL OR r.id = ANY ($8))
    AND ($5::bigint IS NULL OR EXISTS (
      SELECT 1
      FROM asked a
      JOIN stops s ON s.is_active
        AND (s.id = a.id
          OR ST_DWithin(s.location, a.location, CASE WHEN lower(s.name) = lower(a.name) THEN $6 ELSE $7 END::float8))
      JOIN route_stops rs ON rs.stop_id = s.id AND rs.route_id = r.id
    ))
),
page AS (
  SELECT * FROM matching
  ORDER BY route_name, direction_label, id
  LIMIT $3 OFFSET $4
)
SELECT (SELECT count(*)::int FROM matching) AS total,
       (SELECT json_build_object('id', id::text, 'name', name, 'nameNe', name_ne) FROM asked) AS stop,
       COALESCE((
         SELECT json_agg(json_build_object(
                  'id', p.id::text,
                  'routeName', p.route_name,
                  'routeCode', p.route_code,
                  'directionLabel', p.direction_label,
                  'verificationStatus', p.verification_status,
                  'vehicleType', json_build_object('code', p.code, 'nameEn', p.name_en, 'nameNe', p.name_ne),
                  'totalStops', ends.total_stops,
                  'firstStop', ends.names[1],
                  'lastStop', ends.names[ends.total_stops],
                  'firstStopNe', ends.names_ne[1],
                  'lastStopNe', ends.names_ne[ends.total_stops]
                ) ORDER BY p.route_name, p.direction_label, p.id)
         FROM page p
         CROSS JOIN LATERAL (
           SELECT count(*)::int AS total_stops,
                  array_agg(s.name ORDER BY rs.stop_order) AS names,
                  array_agg(s.name_ne ORDER BY rs.stop_order) AS names_ne
           FROM route_stops rs
           JOIN stops s ON s.id = rs.stop_id AND s.is_active
           WHERE rs.route_id = p.id
         ) ends
       ), '[]'::json) AS routes;
