-- 0009_guessed_return_routes.sql
-- Some return trips are not on the map. Bato's draft is the mapped route with
-- its stops reversed, e.g. 'relation/1234#reverse': a guess until someone checks it.
ALTER TABLE routes DROP CONSTRAINT routes_osm_ref_check;
ALTER TABLE routes ADD CONSTRAINT routes_osm_ref_check
  CHECK (osm_ref ~ '^((node|way|relation)/[0-9]+|relation/[0-9]+#reverse)$');
