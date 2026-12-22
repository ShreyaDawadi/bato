-- The whole bus network for the graph search: every active route with its
-- active stops in travel order. Inactive stops are left out, so they are
-- neither used nor counted.
SELECT rs.route_id::text AS route_id,
       rs.stop_id::text  AS stop_id,
       rs.stop_order
FROM route_stops rs
JOIN routes r ON r.id = rs.route_id AND r.is_active
JOIN stops  s ON s.id = rs.stop_id  AND s.is_active
ORDER BY rs.route_id, rs.stop_order;
