-- Full details for a list of rides, in the order given.
-- $1 = route ids, $2 = boarding positions, $3 = alighting positions (same length).
SELECT r.id AS "routeId",
       r.route_name AS "routeName",
       r.route_code AS "routeCode",
       r.direction_label AS "directionLabel",
       r.verification_status AS "verificationStatus",
       json_build_object('code', v.code, 'nameEn', v.name_en, 'nameNe', v.name_ne) AS "vehicleType",
       ride.stops
FROM unnest($1::bigint[], $2::int[], $3::int[])
     WITH ORDINALITY AS leg (route_id, board_order, alight_order, position)
JOIN routes r ON r.id = leg.route_id
JOIN vehicle_types v ON v.id = r.vehicle_type_id
CROSS JOIN LATERAL (
  -- JSON aggregation: many stop rows become one ordered list.
  -- Ids are text because a BIGINT can be too large for a JavaScript number.
  SELECT json_agg(json_build_object(
           'id', s.id::text, 'name', s.name, 'nameNe', s.name_ne,
           'verificationStatus', s.verification_status,
           'location', CASE WHEN s.location IS NOT NULL THEN json_build_object(
             'latitude', ST_Y(s.location::geometry), 'longitude', ST_X(s.location::geometry)) END
         ) ORDER BY rs.stop_order) AS stops
  FROM route_stops rs
  JOIN stops s ON s.id = rs.stop_id AND s.is_active
  WHERE rs.route_id = leg.route_id
    AND rs.stop_order BETWEEN leg.board_order AND leg.alight_order
) ride
ORDER BY leg.position;
