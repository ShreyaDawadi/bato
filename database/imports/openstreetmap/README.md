# Stops and routes from OpenStreetMap

500 stops and 6 routes of Kathmandu Valley, taken from OpenStreetMap on 2026-12-18,
and 4 guessed return trips.

**© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).** The two
JSON files in this folder are a changed copy of OpenStreetMap data and are available
under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Nobody has checked this data on the road, so every row is imported as `unverified`.

## What was changed

- Entries for one place were joined when they had the same name and lay within 250 m.
  `osmRef` is the entry the row is known by, `joinedOsmRefs` are the others.
- Spellings of the same name were joined, and words such as "bus stop" removed.
- Entries without a usable name, and names that are not places, were left out.
- `landmark` is not from the map. It names the nearest other stop, and is only filled
  in where several stops share a name.
- A route has only the stops that the map lists for it, in the order of its road.

## Known gaps

- `vehicleType` is `bus` because the map says so. The Budhanilkantha routes may be microbuses.
- **Four return trips are guesses.** The map has both directions only for Budhanilkantha.
  The others, whose `osmRef` ends in `#reverse`, are the mapped route with its stops
  reversed. Real buses may come back by another road.
- The Lagankhel – Kalanki route ends at Khasi Bazar, before Kalanki.
- The Ratna Park – Dhulikhel route starts at Purano Bus Park.

## Importing

`npm run db:import:osm` from the repository root. It only adds rows whose `osmRef` is
not in the database yet, so it can be repeated and never undoes an admin's changes.
