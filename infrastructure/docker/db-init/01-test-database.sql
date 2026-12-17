-- Runs once, the first time the Docker database volume is created.
-- Creates the separate database used by automated tests.
CREATE DATABASE bato_test OWNER bato;
\connect bato_test
CREATE EXTENSION IF NOT EXISTS postgis;
