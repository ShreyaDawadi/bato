-- 0008_openstreetmap_source.sql
-- Where an imported stop or route came from, e.g. 'node/1234'. NULL = entered by hand.
-- It keeps a repeated import from adding a row twice, and shows which rows
-- fall under OpenStreetMap's license.
ALTER TABLE stops  ADD COLUMN osm_ref TEXT UNIQUE CHECK (osm_ref ~ '^(node|way|relation)/[0-9]+$');
ALTER TABLE routes ADD COLUMN osm_ref TEXT UNIQUE CHECK (osm_ref ~ '^(node|way|relation)/[0-9]+$');
