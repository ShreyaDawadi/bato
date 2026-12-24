# API Endpoints

Base path: `/api/v1`. Responses are JSON.

While the dev servers run, <http://localhost:3000/api/v1/docs> lets you read and
try every endpoint. Use port 3000, not 4000: requests that change something are
only accepted from the website's own address. The OpenAPI 3.1 description is at
`/api/v1/openapi.json`. Neither is available in production.

The description is written in `backend/src/openapi/spec.ts`. Tests fail when an
endpoint is missing from it or an answer does not match it.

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

## `POST /stops/nearby`: stops near a position

Body: `{ "latitude": 27.7041, "longitude": 85.3152 }`. Answers with up to 5 stops,
nearest first, with the fields of a stop and `distanceMeters` (a straight line).

- Only stops within 3 km where a bus on an active route can be boarded.
- Nothing is saved. It is a `POST` so that the position is not in a web address,
  which servers write to their logs.

## `POST /ask`: a question instead of two stops

Body: `{ "question": "kalanki bata ratnapark jane bus" }`, 1–200 characters, in
English, Nepali or Nepali in Latin letters. Answers
`{ "from": …, "to": …, "about": …, "routes": [] }`, the first three `null` when the question does not name it, or as below. `about` is set alone, for a
question about the buses at one stop, such as "Kalanki ma kun bus aaucha?".
`routes` is filled alone, for a question about a route, such as "where does the Sajha bus
go?": one direction of each route it may be, best first, at most 20, with the same fields
as in `GET /routes`.

| Field | Meaning |
|---|---|
| `heard` | the words of the question |
| `stop` | the stop, when there is no doubt; otherwise `null` |
| `choices` | up to 7 stops it may be, best first, each with `near`: the closest stop with another name. Empty when no stop has such a name |

- It finds stops, not journeys: use the ids with `GET /journeys`, or `GET /routes?stop=` for `about`.
  The stops of a route come from `GET /routes/:id`.
- Nothing is saved or logged. It is a `POST` so that the question is not in a web address.
- `503 ASK_UNAVAILABLE` when the AI service does not answer. Searching with two stops still works.

How it works: [docs/architecture/ask-bato.md](../architecture/ask-bato.md).

## `GET /journeys`: journey search

| Parameter | Rules |
|---|---|
| `from`, `to` | required stop ids |
| `limit` | 1–10, default 5 |
| `maxWalk` | the longest single walk in metres, 0–500, default 500 |

Direct journeys come first, then those with one change, then two and three. A journey
with more changes is only listed when it has fewer stops than every journey with fewer
changes (100 m on foot count like one stop). An empty list means no journey with at most
three changes exists.

```json
{
  "from": { "id": "18", "name": "Demo Stop B" },
  "to": { "id": "19", "name": "Demo Stop C" },
  "journeys": [
    {
      "transfers": 0,
      "stopCount": 1,
      "walkToEndMeters": 0,
      "legs": [
        {
          "walkMeters": 0,
          "routeId": "11", "routeName": "Demo Line 1", "routeCode": "DEMO-1",
          "directionLabel": "A to E", "verificationStatus": "demo",
          "vehicleType": { "code": "bus", "nameEn": "Bus", "nameNe": "बस" },
          "stops": [
            { "id": "18", "name": "Demo Stop B", "nameNe": "डेमो स्टप B", "verificationStatus": "demo",
              "location": { "latitude": 27.7, "longitude": 85.31 } },
            { "id": "19", "name": "Demo Stop C", "nameNe": "डेमो स्टप C", "verificationStatus": "demo",
              "location": { "latitude": 27.7, "longitude": 85.32 } }
          ]
        }
      ]
    }
  ]
}
```

`walkMeters` is the walk to the first stop of a bus, `walkToEndMeters` the walk from the
last bus to the destination, both in a straight line. When the stops are so close that you
can walk, the first journey has no `legs`.

`from` and `to` are shortened here; they have the same fields as a stop in
`GET /stops`, without `matchedAlias` and with `location`. A `location` is `null` when
the position is not known. No journey found is `200` with an empty
`journeys` list. Search rules: [routing.md](../architecture/routing.md).

## `GET /routes`: route list

| Parameter | Rules |
|---|---|
| `q` | optional, 1–100 characters; part of the route name or code |
| `vehicleType` | optional code: `bus`, `minibus`, `microbus` or `tempo` |
| `stop` | optional stop id: only routes that serve it, a stop with the same name within 500 m, or any stop within 100 m. `404 STOP_NOT_FOUND` when there is no such stop |
| `limit` | 1–50, default 20 |
| `offset` | how many to skip, default 0 |

```json
{
  "total": 4, "limit": 20, "offset": 0, "stop": null,
  "routes": [
    {
      "id": "9", "routeName": "Demo Line 2", "routeCode": "DEMO-2",
      "directionLabel": "F to G", "verificationStatus": "demo",
      "vehicleType": { "code": "microbus", "nameEn": "Microbus", "nameNe": "माइक्रोबस" },
      "totalStops": 3, "firstStop": "Demo Stop F", "lastStop": "Demo Stop G",
      "firstStopNe": "डेमो स्टप F", "lastStopNe": "डेमो स्टप G"
    }
  ]
}
```

- Each direction is its own route, so a two-way line appears twice.
- `firstStopNe` and `lastStopNe` are the Nepali names of the same stops, or `null`.
- `stop` is the id and names of the stop you filter by, or `null`.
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

## Accounts: `/auth`

| Endpoint | Body | Answer |
|---|---|---|
| `POST /auth/register` | `email`, `password`, `displayName`, optional `language` (`en` or `ne`) | `201` with `user`; also logs in |
| `POST /auth/login` | `email`, `password` | `200` with `user` |
| `POST /auth/logout` | none | `204`, also when nobody is logged in |
| `GET /auth/me` | none | `200` with `user`, or `"user": null` for a guest |
| `PATCH /auth/me` | `language` and/or `maxWalkMeters` (0–500) | `200` with `user`; needs a login |
| `POST /auth/password` | `currentPassword`, `newPassword` | `204`; other devices are logged out, this one stays |
| `POST /auth/logout-others` | none | `200` with `loggedOut`, the number of logins ended |
| `PUT /auth/email` | `password`, `email` | `200` with `user`; the new address must be confirmed again |
| `POST /auth/delete-account` | `password` | `204`; the account and everything of it is deleted |
| `POST /auth/verify-email` | `token` | `204`; the email address is confirmed |
| `POST /auth/verify-email/resend` | none | `204`; needs a login |
| `POST /auth/forgot-password` | `email` | `204`, also when no account has this email |
| `POST /auth/reset-password` | `token`, `password` | `204`; every device is logged out |

```json
{
  "user": {
    "id": "1", "email": "ram@example.com", "displayName": "Ram", "role": "user", "emailVerified": false,
    "language": "en", "maxWalkMeters": 500
  }
}
```

- Passwords are 10–128 characters, with no rules about symbols.
- Login is kept in an `HttpOnly` cookie for 30 days. The browser handles it;
  frontend code never sees the token. Logging out ends only that browser's session.
- Requests that change something (`POST` and so on) must come from an origin in
  `CORS_ORIGINS`. Browsers send the `Origin` header by themselves. With curl and
  a login cookie, add `-H "Origin: http://localhost:3000"`.
- Limits per 15 minutes and address: 10 failed logins per account, 100 failed
  logins in total, 30 sign-ups.
- `token` comes from a link in an email, after the `#`. A link works once: for 24
  hours to confirm an address, for 1 hour to choose a password.
- People can log in and save journeys before confirming their address, but not send
  suggestions.
- Limits for emails: 5 an hour per account or email, and 30 uses or requests of
  links per 15 minutes and address.
- `language` is the language of the emails, with links to pages in that language.
  The website sends the language of the sign-up page. Pages themselves use the
  language of their address.
- `maxWalkMeters` is what the website sends as `maxWalk` when it searches journeys.
- Changing the password or email and deleting the account need the password again,
  so that someone at an open laptop cannot take the account. A wrong one answers
  `403 PASSWORD_INCORRECT`; after 10 per 15 minutes the account gets `429`.
- A new email address must be confirmed again. Links sent to the old address stop
  working, and the old address is told of the change.
- A new password also makes earlier reset links useless.
- Every endpoint either needs a login or is on the public list in
  `backend/tests/integration/openapi.test.ts`, which fails when a new one is neither.
- Emails never contain text from users, such as their name. Otherwise anyone could
  sign up with a stranger's address and have Bato deliver their message.

## Suggestions: `/suggestions`

Both endpoints need a login. A suggestion waits for an admin and never changes
stops or routes by itself. Admins review them with the endpoints below.

`POST /suggestions` saves one and answers `201` with `{ "suggestion": { ... } }`:

| `type` | Also required |
|---|---|
| `missing_stop`, `missing_route`, `other` | nothing |
| `wrong_stop` | `stopId` |
| `wrong_route` | `routeId` |

`message` is always required, 10–2000 characters. Extra fields are refused. Each
user can send 10 a day.

`GET /suggestions?limit=&offset=` lists the user's **own** suggestions, newest
first (`limit` 1–50, default 20), as `{ total, limit, offset, suggestions }`:

```json
{
  "id": "1", "type": "wrong_stop", "message": "The bus no longer stops here.",
  "stop": { "id": "9", "name": "Demo Stop A" }, "route": null,
  "status": "pending", "reviewerNote": null,
  "createdAt": "2026-12-18T11:00:00.000Z", "reviewedAt": null
}
```

`status` is `pending`, `approved` or `rejected`.

## Saved journeys: `/saved-journeys`

Need a login. Only the two stops are saved, so opening a saved journey always
searches the present routes. Each user can save 50.

| Request | Purpose |
|---|---|
| `GET /saved-journeys` | the user's own, newest first |
| `PUT /saved-journeys/:fromStopId/:toStopId` | save; doing it twice is fine |
| `DELETE /saved-journeys/:fromStopId/:toStopId` | remove; answers `204` even if it was not saved |

`isAvailable` is `false` while one of the stops is hidden.

Recent searches are not part of the API. The website keeps the last five in the
browser only.

## Places: `/places`

Need a login. Stops a user often travels from or to: one home, one work, and
others with a name of their own. Each user can keep 20.

| Request | Purpose |
|---|---|
| `GET /places` | the user's own: home, work, then the others by name |
| `PUT /places/:stopId` | save a stop as a place, or change its kind or name |
| `DELETE /places/:stopId` | remove; answers `204` even if it was not a place |

The body of `PUT` is `{ "kind": "home" }`, `{ "kind": "work" }` or
`{ "kind": "other", "label": "Grandmother" }` (1 to 40 characters). Home and work
have no name: the website writes it in the language of the page. A new home or
work replaces the old one. More than 20 places answers `409 TOO_MANY_PLACES`.
`isAvailable` is `false` while the stop is hidden.

## Admin: `/admin/suggestions`

Only for accounts with the role `admin`, which is checked on every request. How
to make someone an admin: [schema.md](../database/schema.md#making-someone-an-admin).

`GET /admin/suggestions?status=&limit=&offset=` lists everyone's suggestions
with one `status` (default `pending`). Waiting ones come oldest first, reviewed
ones latest first. Each has the fields above plus `senderName`.

`POST /admin/suggestions/:id/review` records a decision:

```json
{ "decision": "approved", "note": "Thank you, we will add it." }
```

`decision` is `approved` or `rejected`. `note` is optional, at most 1000
characters, and the sender can read it. A decision is final, and it does not
change any stop or route.

## Admin: `/admin/stops`

Also only for admins.

| Request | Purpose |
|---|---|
| `GET /admin/stops?q=&status=&active=&limit=&offset=` | all stops by name, including hidden ones |
| `GET /admin/stops/:id` | one stop |
| `POST /admin/stops` | add a stop |
| `PUT /admin/stops/:id` | replace all details of a stop |

```json
{
  "name": "Example Chowk", "nameNe": null,
  "area": "Example Area", "municipality": null, "landmark": null,
  "location": { "latitude": 27.7, "longitude": 85.3 },
  "aliases": [{ "alias": "Example Chok", "language": "ne-Latn" }],
  "isActive": true, "verificationStatus": "unverified"
}
```

- Every field is required, so a forgotten one never erases data. Use `null` for
  "not known".
- `PUT` also needs the `updatedAt` you received. If someone changed the stop
  since then, the answer is `STOP_CHANGED` and nothing is saved.
- If another stop has the same name, the answer is `STOP_NAME_EXISTS`. Send
  `"allowSameName": true` when it really is a different place.
- Stops cannot be deleted. `"isActive": false` hides a stop from the public and
  from the routes that use it.
- `lastVerifiedAt` is set when a stop becomes `verified`. Later edits keep that
  date, and any other status clears it.

## Admin: `/admin/routes`

Works like `/admin/stops`: `GET` (list, with the same filters), `GET /:id`,
`POST` and `PUT /:id`, only for admins.

```json
{
  "routeName": "Example Line", "routeCode": null, "vehicleType": "bus",
  "directionLabel": "Example Chowk to Example Park",
  "stopIds": ["1", "2", "3"], "reverseRouteId": null,
  "isActive": true, "verificationStatus": "unverified"
}
```

- A route is one direction. `stopIds` is the whole stop list in travel order. A
  circular route repeats a stop, but never twice in a row.
- A public route needs at least two stops. A hidden one may be unfinished.
- `reverseRouteId` links the return route. The link is saved on both routes, and
  a former return route is unlinked. If the chosen route already belongs to
  another one, the answer is `REVERSE_TAKEN`.
- `PUT` needs `updatedAt`, as for stops. The answer to an old version is
  `ROUTE_CHANGED`.
- `ROUTE_EXISTS` means that another route has the same name, direction and
  vehicle. Send `"allowDuplicate": true` to save anyway.
- Demo stops and demo routes cannot be used, because loading the demo data again
  deletes them.

## Admin: `/admin/changes`

Also only for admins. `GET /admin/changes?subject=&subjectId=&limit=&offset=`
lists who changed what, latest first. `subject` is `stop`, `route`,
`suggestion` or `user` (a role change); `subjectId` needs `subject`, so
`?subject=stop&subjectId=12` is the history of one stop.

```json
{
  "id": "41", "subject": "stop", "subjectId": "12", "action": "changed",
  "name": "Ratna Park",
  "admin": { "id": "3", "name": "Asha" },
  "fields": ["area"],
  "before": { "name": "Ratna Park", "area": "Old area", "...": "..." },
  "after":  { "name": "Ratna Park", "area": "New area", "...": "..." },
  "createdAt": "2026-12-22T08:00:00.000Z"
}
```

`action` is `created` or `changed` for stops and routes, `approved` or
`rejected` for suggestions, and `made_admin` or `removed_admin` for roles.
`before` is `null` for a new item. `admin.id` is `null` for the command line
and for admins who deleted their account; their name stays. There is no way to
change or remove entries through the API.

## `GET /health`

Status of the API, PostgreSQL, PostGIS and the AI service.

## `GET /health/live`

`{ "status": "ok" }` while the API runs. It does not ask the database, so the host can
call it every few seconds.

## Errors

Every error has the shape `{ "error": { "code", "message", "details"? } }`.

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | a parameter is missing or invalid |
| 400 | `SAME_STOP` | `from` and `to` are the same stop |
| 400 | `LINK_INVALID` | a link from an email is unknown, used or too old |
| 401 | `INVALID_CREDENTIALS` | wrong email or password, or inactive account |
| 401 | `LOGIN_REQUIRED` | the endpoint needs a login |
| 403 | `ADMIN_ONLY` | the account is not an admin |
| 403 | `EMAIL_NOT_VERIFIED` | confirm the email address before sending suggestions |
| 403 | `CSRF_REJECTED` | a changing request from an unknown website |
| 409 | `EMAIL_TAKEN` | the email already has an account |
| 404 | `STOP_NOT_FOUND` | unknown or inactive stop; `details.field` says which field |
| 404 | `ROUTE_NOT_FOUND` | unknown or inactive route |
| 404 | `SUGGESTION_NOT_FOUND` | unknown suggestion |
| 409 | `STOP_NAME_EXISTS`, `STOP_CHANGED`, `DEMO_STOP` | see [`/admin/stops`](#admin-adminstops) |
| 404 | `REVERSE_NOT_FOUND` | unknown return route |
| 409 | `ROUTE_EXISTS`, `ROUTE_CHANGED`, `REVERSE_TAKEN`, `DEMO_ROUTE` | see [`/admin/routes`](#admin-adminroutes) |
| 409 | `TOO_MANY_SAVED` | 50 journeys are saved already |
| 409 | `ALREADY_REVIEWED` | someone has already decided |
| 404 | `NOT_FOUND` | no such endpoint |
| 429 | `RATE_LIMITED` | more than 120 requests a minute from one address, or too many login attempts, emails or suggestions |
| 503 | `EMAIL_UNAVAILABLE` | the mail server did not accept the email |
