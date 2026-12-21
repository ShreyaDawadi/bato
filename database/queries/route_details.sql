-- One active route ($1) with its active stops in travel order.
SELECT r.id,
       r.route_name AS "routeName",
       r.route_code AS "routeCode",
       r.direction_label AS "directionLabel",
       r.verification_status AS "verificationStatus",
       r.last_verified_at AS "lastVerifiedAt",
       json_build_object('code', v.code, 'nameEn', v.name_en, 'nameNe', v.name_ne) AS "vehicleType",
       -- NULL when there is no return route, or it is inactive.
       back.id AS "reverseRouteId",
       COALESCE(list.stops, '[]'::json) AS stops
FROM routes r
JOIN vehicle_types v ON v.id = r.vehicle_type_id
LEFT JOIN routes back ON back.id = r.reverse_route_id AND back.is_active
CROSS JOIN LATERAL (
  SELECT json_agg(json_build_object(
           'id', s.id::text, 'name', s.name, 'nameNe', s.name_ne,
           'area', s.area, 'municipality', s.municipality, 'landmark', s.landmark,
           'verificationStatus', s.verification_status,
           'location', CASE WHEN s.location IS NOT NULL THEN json_build_object(
             'latitude', ST_Y(s.location::geometry), 'longitude', ST_X(s.location::geometry)) END
         ) ORDER BY rs.stop_order) AS stops
  FROM route_stops rs
  JOIN stops s ON s.id = rs.stop_id AND s.is_active
  WHERE rs.route_id = r.id
) list
WHERE r.id = $1 AND r.is_active;
