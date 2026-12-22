-- One page of active routes, plus how many match in total.
--
-- $1 = text to find in the name or code, LIKE-escaped lower case, or NULL for any
-- $2 = vehicle type code, or NULL for any
-- $3 = page size, $4 = how many to skip
WITH matching AS (
  SELECT r.id, r.route_name, r.route_code, r.direction_label, r.verification_status,
         v.code, v.name_en, v.name_ne
  FROM routes r
  JOIN vehicle_types v ON v.id = r.vehicle_type_id
  WHERE r.is_active
    AND ($2::text IS NULL OR v.code = $2)
    AND ($1::text IS NULL
         OR lower(r.route_name) LIKE '%' || $1 || '%'
         OR lower(r.route_code) LIKE '%' || $1 || '%')
),
page AS (
  SELECT * FROM matching
  ORDER BY route_name, direction_label, id
  LIMIT $3 OFFSET $4
)
SELECT (SELECT count(*)::int FROM matching) AS total,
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
