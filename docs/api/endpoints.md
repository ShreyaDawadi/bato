# API Endpoints

Base path: `/api/v1`. Responses are JSON. An OpenAPI description follows later
in Phase 4.

Ids are **strings**, because the database ids can be larger than a JavaScript
number can hold exactly. Stops and routes carry a `verificationStatus` (`demo`,
`unverified`, `community` or `verified`); anything not `verified` must be
labeled in the interface.

## `GET /stops`: stop autocomplete

| Parameter | Rules |
|---|---|
| `q` | required, 1–100 characters; English, Nepali or an alias |
| `limit` | 1–20, default 8 |

```json
{
  "stops": [
    {
      "id": "19", "name": "Demo Stop C", "nameNe": "डेमो स्टप C",
      "area": "Demo Area", "municipality": null, "landmark": null,
      "verificationStatus": "demo", "matchedAlias": "Demo Chowk"
    }
  ]
}
```

- Order: whole name, then start of the name, then start of a later word, then
  anywhere else.
- `matchedAlias` is set when the stop was found by another name.
- Different stops may share a name. Show `area` or `landmark` to tell them apart.
- Spelling mistakes are not corrected yet.

## `GET /journeys`: journey search

| Parameter | Rules |
|---|---|
| `from`, `to` | required stop ids |
| `limit` | 1–10, default 5 |

```json
{
  "from": { "id": "18", "name": "Demo Stop B" },
  "to": { "id": "19", "name": "Demo Stop C" },
  "journeys": [
    {
      "transfers": 0,
      "stopCount": 1,
      "legs": [
        {
          "routeId": "11", "routeName": "Demo Line 1", "routeCode": "DEMO-1",
          "directionLabel": "A to E", "verificationStatus": "demo",
          "vehicleType": { "code": "bus", "nameEn": "Bus", "nameNe": "बस" },
          "stops": [
            { "id": "18", "name": "Demo Stop B", "nameNe": "डेमो स्टप B", "verificationStatus": "demo" },
            { "id": "19", "name": "Demo Stop C", "nameNe": "डेमो स्टप C", "verificationStatus": "demo" }
          ]
        }
      ]
    }
  ]
}
```

`from` and `to` are shortened here; they have the same fields as a stop in
`GET /stops`, without `matchedAlias`. No journey found is `200` with an empty
`journeys` list. Search rules: [routing.md](../architecture/routing.md).

## `GET /routes`: route list

| Parameter | Rules |
|---|---|
| `q` | optional, 1–100 characters; part of the route name or code |
| `vehicleType` | optional code: `bus`, `minibus`, `microbus` or `tempo` |
| `limit` | 1–50, default 20 |
| `offset` | how many to skip, default 0 |

```json
{
  "total": 4, "limit": 20, "offset": 0,
  "routes": [
    {
      "id": "9", "routeName": "Demo Line 2", "routeCode": "DEMO-2",
      "directionLabel": "F to G", "verificationStatus": "demo",
      "vehicleType": { "code": "microbus", "nameEn": "Microbus", "nameNe": "माइक्रोबस" },
      "totalStops": 3, "firstStop": "Demo Stop F", "lastStop": "Demo Stop G"
    }
  ]
}
```

- Each direction is its own route, so a two-way line appears twice.
- `total` counts every match, not only this page.
- `totalStops` counts all stops on the route, including the first. (`stopCount`
  in a journey does not count the stop where you board.)

## `GET /routes/:id`: route details

Returns `{ "route": { ... } }` with the same basic fields as the list, plus:

| Field | Meaning |
|---|---|
| `stops` | active stops in travel order, with the same fields as `from` in a journey; a circular route repeats a stop |
| `reverseRouteId` | the return route, or `null` |
| `lastVerifiedAt` | date of the last check, or `null` |

## `GET /health`

Status of the API, PostgreSQL, PostGIS and the AI service.

## Errors

Every error has the shape `{ "error": { "code", "message", "details"? } }`.

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | a parameter is missing or invalid |
| 400 | `SAME_STOP` | `from` and `to` are the same stop |
| 404 | `STOP_NOT_FOUND` | unknown or inactive stop; `details.field` is `from` or `to` |
| 404 | `ROUTE_NOT_FOUND` | unknown or inactive route |
| 404 | `NOT_FOUND` | no such endpoint |
| 429 | `RATE_LIMITED` | more than 120 requests a minute from one address |
