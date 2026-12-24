# Stops and routes from OpenStreetMap

507 stops and 29 bus and minibus routes of Kathmandu Valley, taken from
OpenStreetMap on 2026-12-22: 56 routes in Bato, as each direction is one.

**© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).** The two
JSON files in this folder are a changed copy of OpenStreetMap data and are available
under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Nobody has checked this data on the road, so every row is imported as `unverified`.

## How it is built

```bash
npm --prefix backend run db:build:osm            # shows how to download the map data
npm --prefix backend run db:build:osm -- osm.json
```

`backend/src/db/buildOsmImport.ts` reads the download and writes both files. The
routes it takes, their names and which relation is the way back are listed in it
(`LINES`), because the names on the map are spelled in many ways. Routes the map
has only a scrap of, such as Kathmandu – Mugling or "bkt-ktm", are left out.

## What was changed

- Entries for one place were joined when they had the same name and lay within 250 m.
  `osmRef` is the entry the row is known by, `joinedOsmRefs` are the others. Stops
  already in `stops.json` keep their entry, so a new download never adds one twice.
- Spellings of the same name were joined, and words such as "bus stop" removed.
  Names written only in Nepali were given their English spelling.
- Entries without a usable name, and names that are not places, were left out.
- `landmark` is not from the map. It names the nearest other stop, and is only filled
  in where several stops share a name.
- **A route's stops are in the order its road passes them.** The map's own list of
  stops is often in the wrong order, so it is not used for the order.
- **A route also has the known stops within 25 m of its road**, not only the ones the
  map lists for it: many routes on the map list only their two ends. A stop the map
  lists may stand up to 250 m from the road.
- A route runs from the end nearest the place it is named after.
- The routes named after Kalanki start or end at the Kalanki stop. Their roads on the map
  pass it, but up to 116 m away, and some are drawn past it: see `exactly` in `LINES`.

## Known gaps

- **Return trips without their own relation are guesses**, whose `osmRef` ends in
  `#reverse`: the mapped route with its stops reversed. Real buses may come back by
  another road. Where that would go the wrong way down a one-way street (8 routes, all
  in the city center), the guess follows another mapped route instead: see `detours` in
  `LINES`. This was checked against the one-way streets on the map on 2026-12-23.
- **Gothatar – Purano Bus Park has no return trip**: Dillibazar Sadak is one-way, and no
  mapped route shows how buses get from Putali Sadak to Maitidevi.
- **On some routes the mapped road stops short of the named end**: Gothatar – Purano Bus
  Park starts at Khahare Chowk, Purano Bus Park – Patan Dhoka runs from Nag Pokhari to
  Jwagal, and Purano Bus Park – Chabahil ends at Chakrapath.
- Routes from Ratna Park often start at Purano Bus Park, the stop beside it.
- `vehicleType` is `bus`, or `minibus` for the Bhaktapur Minibus Samiti routes. Some
  may really be microbuses.
- A stop near the road may be one the bus passes without stopping, and a stop on a
  road the bus uses twice is only listed at its first pass.
- The Chakrapath circuit is one circular route, in one direction.
- **The map's "Ring Road" route (`relation/2266660`) is left out**: only its eastern half is
  drawn, ending at Nakhu, so closing the circle gave a ride from Nakhu to Naya Bus Park
  that the map does not show. The Chakrapath circuit goes all the way round.

## Importing

`npm run db:import:osm` from the repository root. It only adds rows whose `osmRef` is
not in the database yet, so it can be repeated and never undoes an admin's changes.
To replace routes from an older file that nobody has checked yet, delete them first:
`DELETE FROM routes WHERE osm_ref IS NOT NULL AND verification_status = 'unverified'`.
