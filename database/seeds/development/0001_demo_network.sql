-- DEMONSTRATION DATA: entirely invented. Not real stops, routes or positions.
-- Every stop and route here has verification_status = 'demo'.
--
-- Safe to run repeatedly: it replaces earlier demo rows and touches nothing else.
--
--   D1   A -> B -> C -> D -> E   (and D1 back: E -> D -> C -> B -> A)
--   D2   F -> C -> G             (change at C to or from D1)
--   D3   A -> F -> G -> A        (circular: visits A twice)
--   D4   A -> G                  (inactive: must never be suggested)
--   H has no route, for testing "no journey found".

DELETE FROM routes WHERE verification_status = 'demo';
DELETE FROM stops  WHERE verification_status = 'demo';

INSERT INTO stops (name, name_ne, area, location, verification_status)
SELECT 'Demo Stop ' || letter, 'डेमो स्टप ' || letter, 'Demo Area',
       ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography, 'demo'
FROM (VALUES
  ('A', 85.30, 27.70), ('B', 85.31, 27.70), ('C', 85.32, 27.70), ('D', 85.33, 27.70),
  ('E', 85.34, 27.70), ('F', 85.32, 27.71), ('G', 85.32, 27.69), ('H', 85.36, 27.72)
) AS s (letter, lon, lat);

INSERT INTO stop_aliases (stop_id, alias, language)
SELECT s.id, a.alias, a.language
FROM (VALUES
  ('Demo Stop A', 'Demo Alpha', 'en'),
  ('Demo Stop C', 'Demo Chowk', 'ne-Latn'),
  ('Demo Stop C', 'डेमो चोक',    'ne')
) AS a (stop_name, alias, language)
JOIN stops s ON s.name = a.stop_name AND s.verification_status = 'demo';

INSERT INTO routes (route_name, route_code, vehicle_type_id, direction_label, is_active, verification_status)
SELECT r.route_name, r.code, v.id, r.direction, r.is_active, 'demo'
FROM (VALUES
  ('Demo Line 1',        'DEMO-1', 'bus',      'A to E',       true),
  ('Demo Line 1',        'DEMO-1', 'bus',      'E to A',       true),
  ('Demo Line 2',        'DEMO-2', 'microbus', 'F to G',       true),
  ('Demo Circular',      'DEMO-3', 'tempo',    'Loop from A',  true),
  ('Demo Inactive Line', 'DEMO-4', 'minibus',  'A to G',       false)
) AS r (route_name, code, vehicle, direction, is_active)
JOIN vehicle_types v ON v.code = r.vehicle;

-- Link the two directions of Demo Line 1 to each other.
UPDATE routes r SET reverse_route_id = other.id
FROM routes other
WHERE r.route_code = 'DEMO-1' AND other.route_code = 'DEMO-1' AND r.id <> other.id
  AND r.verification_status = 'demo' AND other.verification_status = 'demo';

-- Each letter is a stop; its position in the list becomes stop_order.
INSERT INTO route_stops (route_id, stop_id, stop_order)
SELECT r.id, s.id, p.position
FROM (VALUES
  ('DEMO-1', 'A to E',      ARRAY['A','B','C','D','E']),
  ('DEMO-1', 'E to A',      ARRAY['E','D','C','B','A']),
  ('DEMO-2', 'F to G',      ARRAY['F','C','G']),
  ('DEMO-3', 'Loop from A', ARRAY['A','F','G','A']),
  ('DEMO-4', 'A to G',      ARRAY['A','G'])
) AS t (code, direction, letters)
CROSS JOIN LATERAL unnest(t.letters) WITH ORDINALITY AS p (letter, position)
JOIN routes r ON r.route_code = t.code AND r.direction_label = t.direction
             AND r.verification_status = 'demo'
JOIN stops s  ON s.name = 'Demo Stop ' || p.letter AND s.verification_status = 'demo';
