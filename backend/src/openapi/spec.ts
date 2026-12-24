/**
 * OpenAPI description of the Bato API.
 *
 * It is written by hand, and tests/integration/openapi.test.ts keeps it
 * honest: every endpoint must be described here, and real answers must match
 * the schemas. Objects refuse unknown fields, so a new response field has to
 * be added here too.
 */
type Json = Record<string, unknown>;

const ref = (name: string): Json => ({ $ref: `#/components/schemas/${name}` });
const text: Json = { type: "string" };
const textOrNull: Json = { type: ["string", "null"] };
const count: Json = { type: "integer", minimum: 0 };
const dateTime: Json = { type: "string", format: "date-time" };
const list = (items: Json): Json => ({ type: "array", items });
const orNull = (schema: Json): Json => ({ oneOf: [schema, { type: "null" }] });

/** An object in which every field is always present, unless listed as optional. */
const object = (properties: Record<string, Json>, optional: string[] = []): Json => ({
  type: "object",
  properties,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  additionalProperties: false,
});

const id: Json = {
  type: "string",
  pattern: "^[1-9][0-9]{0,17}$",
  description: "A string, because ids can be larger than a JavaScript number can hold exactly.",
};

const language: Json = { type: "string", enum: ["en", "ne"] };
const walk: Json = { type: "integer", minimum: 0, maximum: 500 };

const stopFields = {
  id,
  name: text,
  nameNe: textOrNull,
  area: textOrNull,
  municipality: textOrNull,
  landmark: textOrNull,
  verificationStatus: ref("VerificationStatus"),
};
const routeFields = {
  id,
  routeName: text,
  routeCode: textOrNull,
  directionLabel: text,
  verificationStatus: ref("VerificationStatus"),
  vehicleType: ref("VehicleType"),
};

const suggestionFields = {
  id,
  type: { type: "string", enum: ["missing_stop", "missing_route", "wrong_stop", "wrong_route", "other"] },
  message: text,
  stop: orNull(object({ id, name: text })),
  route: orNull(object({ id, routeName: text, directionLabel: text })),
  status: { type: "string", enum: ["pending", "approved", "rejected"] },
  reviewerNote: textOrNull,
  createdAt: dateTime,
  reviewedAt: orNull(dateTime),
};

const aliasFields = object({
  alias: { type: "string", minLength: 1, maxLength: 120 },
  language: { type: "string", enum: ["en", "ne", "ne-Latn"], description: "`ne-Latn` is Nepali in Roman letters." },
});
const location = object({
  latitude: { type: "number", minimum: 27.5, maximum: 27.9 },
  longitude: { type: "number", minimum: 85.1, maximum: 85.6 },
});
const stopLocation: Json = { ...orNull(location), description: "`null` when the position is not known." };

const schemas: Record<string, Json> = {
  VerificationStatus: {
    type: "string",
    enum: ["demo", "unverified", "community", "verified"],
    description: "Anything that is not `verified` must be labeled in the interface.",
  },
  VehicleType: object({ code: text, nameEn: text, nameNe: text }),
  Stop: object(stopFields),
  StopOnMap: object({ ...stopFields, location: stopLocation }),
  NearbyStop: object({ ...stopFields, distanceMeters: { type: "integer", description: "In a straight line" } }),
  AskChoice: object({
    ...stopFields,
    near: {
      ...orNull(object({ name: text, nameNe: textOrNull })),
      description: "The closest stop with another name, to tell apart stops that share one",
    },
  }),
  AskedPlace: object({
    heard: { ...text, description: "The words of the question" },
    stop: orNull(ref("Stop")),
    choices: list(ref("AskChoice")),
  }),
  StopMatch: object({
    ...stopFields,
    matchedAlias: { ...textOrNull, description: "Set when the stop was found by another name." },
  }),
  JourneyStop: object({
    id,
    name: text,
    nameNe: textOrNull,
    verificationStatus: ref("VerificationStatus"),
    location: stopLocation,
  }),
  JourneyLeg: object({
    walkMeters: { ...count, description: "On foot to the first stop of this bus, in a straight line. 0: already there." },
    routeId: id,
    routeName: text,
    routeCode: textOrNull,
    directionLabel: text,
    verificationStatus: ref("VerificationStatus"),
    vehicleType: ref("VehicleType"),
    stops: {
      ...list(ref("JourneyStop")),
      description: "From the boarding stop to the alighting stop, both included.",
    },
  }),
  Journey: object({
    transfers: count,
    stopCount: { ...count, description: "Stops travelled, not counting the one where you first board." },
    legs: { ...list(ref("JourneyLeg")), description: "Empty when the stops are so close that you can walk." },
    walkToEndMeters: {
      ...count,
      description: "On foot from the last bus to the destination, or the whole way without a bus. A straight line.",
    },
  }),
  RouteSummary: object({
    ...routeFields,
    totalStops: { ...count, description: "All stops on the route, including the first." },
    firstStop: textOrNull,
    lastStop: textOrNull,
    firstStopNe: { ...textOrNull, description: "The Nepali name of the first stop, if it has one." },
    lastStopNe: { ...textOrNull, description: "The Nepali name of the last stop, if it has one." },
  }),
  RouteDetails: object({
    ...routeFields,
    lastVerifiedAt: orNull(dateTime),
    reverseRouteId: { ...orNull(id), description: "The return route, if there is one." },
    stops: { ...list(ref("StopOnMap")), description: "In travel order. A circular route repeats a stop." },
  }),
  User: object({
    id,
    email: { type: "string", format: "email" },
    displayName: text,
    role: { type: "string", enum: ["user", "admin"] },
    emailVerified: { type: "boolean", description: "Needed for sending suggestions." },
    language: { ...language, description: "Of the emails Bato sends. Pages use the language of their address." },
    maxWalkMeters: { ...walk, description: "The longest single walk the user accepts in journey results." },
  }),
  Suggestion: object(suggestionFields),
  AdminSuggestion: object({ ...suggestionFields, senderName: text }),
  SavedJourney: object({
    from: object({ id, name: text, nameNe: textOrNull }),
    to: object({ id, name: text, nameNe: textOrNull }),
    isAvailable: { type: "boolean", description: "False while one of the stops is hidden." },
    createdAt: dateTime,
  }),
  Place: object({
    stop: ref("Stop"),
    kind: { type: "string", enum: ["home", "work", "other"] },
    label: { ...textOrNull, description: "The name the user chose; null for home and work." },
    isAvailable: { type: "boolean", description: "False while the stop is hidden." },
    createdAt: dateTime,
  }),
  AdminStop: object({
    ...stopFields,
    location: orNull(location),
    aliases: { ...list(aliasFields), description: "Other names that find this stop in a search." },
    isActive: { type: "boolean", description: "False: hidden from the public." },
    lastVerifiedAt: orNull(dateTime),
    updatedAt: dateTime,
    routeCount: { ...count, description: "Active routes that use this stop." },
  }),
  AdminRoute: object({
    ...routeFields,
    isActive: { type: "boolean", description: "False: hidden from the public." },
    lastVerifiedAt: orNull(dateTime),
    updatedAt: dateTime,
    reverseRoute: orNull(object({ id, routeName: text, directionLabel: text })),
    stops: {
      ...list(object({ ...stopFields, isActive: { type: "boolean" } })),
      description: "In travel order, including hidden stops.",
    },
  }),
  AdminChange: object({
    id,
    subject: { type: "string", enum: ["stop", "route", "suggestion", "user"] },
    subjectId: id,
    action: {
      type: "string",
      enum: ["created", "changed", "approved", "rejected", "made_admin", "removed_admin"],
    },
    name: { ...text, description: "The item's name after the change; a user's email." },
    admin: {
      ...object({ id: orNull(id), name: text }),
      description: "Who made it. `id` is null for the command line and for deleted accounts.",
    },
    fields: { ...list(text), description: "The fields that differ between `before` and `after`." },
    before: { ...orNull({ type: "object" }), description: "Null for a new item." },
    after: orNull({ type: "object" }),
    createdAt: dateTime,
  }),
  Health: object({
    status: {
      type: "string",
      enum: ["ok", "degraded", "down"],
      description: "`degraded`: only the AI service is unavailable. `down`: the database is.",
    },
    timestamp: dateTime,
    uptimeSeconds: count,
    services: object({
      database: object(
        {
          status: { type: "string", enum: ["ok", "unavailable"] },
          latencyMs: count,
          postgresVersion: text,
          postgisVersion: textOrNull,
          reason: text,
        },
        ["postgresVersion", "postgisVersion", "reason"],
      ),
      aiService: object(
        {
          status: { type: "string", enum: ["ok", "unavailable"] },
          latencyMs: count,
          version: text,
          reason: text,
        },
        ["version", "reason"],
      ),
    }),
  }),
  Error: object({
    error: object(
      {
        code: { ...text, description: "Stable and meant for programs, e.g. `STOP_NOT_FOUND`." },
        message: { ...text, description: "Meant for developers." },
        details: { description: "Extra information; its shape depends on the code." },
      },
      ["details"],
    ),
  }),
};

// --- Building blocks for the endpoints -------------------------------------

const json = (description: string, schema: Json): Json => ({
  description,
  content: { "application/json": { schema } },
});

/** Error answers, e.g. { 404: "`STOP_NOT_FOUND`: ..." }. Any endpoint can answer 429. */
const errors = (byStatus: Record<number, string> = {}): Json =>
  Object.fromEntries(
    Object.entries({ ...byStatus, 429: byStatus[429] ?? "`RATE_LIMITED`: too many requests" }).map(
      ([status, description]) => [status, json(description, ref("Error"))],
    ),
  );

const INVALID = "`VALIDATION_ERROR`: a value is missing or invalid";
const CSRF = "`CSRF_REJECTED`: the request came from an unknown website";
const ADMIN = "`ADMIN_ONLY`: the account is not an admin";
const LOGIN = "`LOGIN_REQUIRED`: log in first";
const LINK = "`LINK_INVALID`: the link is unknown, used or too old";
const LINK_LIMIT = "`RATE_LIMITED`: 30 per 15 minutes per address";
const WRONG_PASSWORD = "`PASSWORD_INCORRECT`: the password is wrong";
const PASSWORD_LIMIT = "`RATE_LIMITED`: 10 wrong passwords per 15 minutes per user";

const query = (name: string, schema: Json, description: string, required = false): Json => ({
  name,
  in: "query",
  required,
  description,
  schema,
});
const limit = (maximum: number, defaultValue: number): Json =>
  query("limit", { type: "integer", minimum: 1, maximum, default: defaultValue }, "Most results to return");
const offset = query(
  "offset",
  { type: "integer", minimum: 0, maximum: 100_000, default: 0 },
  "How many results to skip",
);
const body = (schema: Json, example: Json): Json => ({
  required: true,
  content: { "application/json": { schema, example } },
});
const searchText: Json = { type: "string", minLength: 1, maxLength: 100 };
const email: Json = { type: "string", format: "email", maxLength: 254 };
const newPassword: Json = { type: "string", format: "password", minLength: 10, maxLength: 128 };
const linkToken: Json = { type: "string", pattern: "^[A-Za-z0-9_-]{43}$", description: "From the link in the email." };
const exampleToken = "A".repeat(43);
const message: Json = { type: "string", minLength: 10, maxLength: 2000 };
const optionalLine: Json = { type: ["string", "null"], maxLength: 120 };
const stopInput = {
  name: { type: "string", minLength: 2, maxLength: 120 },
  nameNe: optionalLine,
  area: optionalLine,
  municipality: optionalLine,
  landmark: optionalLine,
  location: orNull(location),
  aliases: { ...list(aliasFields), maxItems: 20 },
  isActive: { type: "boolean" },
  verificationStatus: { type: "string", enum: ["unverified", "community", "verified"] },
  allowSameName: { type: "boolean", default: false, description: "Save even if another stop has this name." },
};
const stopExample = {
  name: "Example Chowk",
  nameNe: null,
  area: "Example Area",
  municipality: null,
  landmark: null,
  location: { latitude: 27.7, longitude: 85.3 },
  aliases: [{ alias: "Example Chok", language: "ne-Latn" }],
  isActive: true,
  verificationStatus: "unverified",
};
const routeInput = {
  routeName: { type: "string", minLength: 2, maxLength: 160 },
  routeCode: { type: ["string", "null"], maxLength: 20 },
  vehicleType: { type: "string", pattern: "^[a-z_]{1,30}$", description: "`bus`, `minibus`, `microbus` or `tempo`" },
  directionLabel: { type: "string", minLength: 2, maxLength: 160 },
  reverseRouteId: { ...orNull(id), description: "The return route. The link is saved on both routes." },
  stopIds: {
    ...list(id),
    maxItems: 200,
    description: "In travel order, never the same stop twice in a row. A public route needs at least two.",
  },
  isActive: { type: "boolean" },
  verificationStatus: { type: "string", enum: ["unverified", "community", "verified"] },
  allowDuplicate: {
    type: "boolean",
    default: false,
    description: "Save even if another route has the same name, direction and vehicle.",
  },
};
const routeExample = {
  routeName: "Example Line",
  routeCode: null,
  vehicleType: "bus",
  directionLabel: "Example Chowk to Example Park",
  reverseRouteId: null,
  stopIds: ["1", "2", "3"],
  isActive: true,
  verificationStatus: "unverified",
};
const ROUTE_CONFLICT =
  "`ROUTE_EXISTS`: another route has this name, direction and vehicle; `REVERSE_TAKEN`: the return route belongs " +
  "to another route; `DEMO_STOP` or `DEMO_ROUTE`: demo data cannot be used";
const ROUTE_MISSING = "`STOP_NOT_FOUND`, or `REVERSE_NOT_FOUND`";
const adminFilters = [
  query("status", ref("VerificationStatus"), "Only this status"),
  query("active", { type: "string", enum: ["true", "false"] }, "Only public, or only hidden ones"),
];
const routeAnswer = object({ route: ref("AdminRoute") });
const SAME_NAME = "`STOP_NAME_EXISTS`: another stop has this name; send `allowSameName` if it is a different place";
const stopAnswer = object({ stop: ref("AdminStop") });
const idInPath = { name: "id", in: "path", required: true, schema: id };
const savedJourneyParams = ["fromStopId", "toStopId"].map((name) => ({
  name,
  in: "path",
  required: true,
  schema: id,
}));
const stopIdInPath = { name: "stopId", in: "path", required: true, schema: id };
const placeInput: Json = {
  oneOf: [
    object({ kind: { type: "string", enum: ["home", "work"] } }),
    object({ kind: { const: "other" }, label: { type: "string", minLength: 1, maxLength: 40 } }),
  ],
};
const loginNeeded = [{ session: [] }];
const preferencesInput = {
  type: "object",
  properties: { language, maxWalkMeters: walk },
  minProperties: 1,
  additionalProperties: false,
};
const userAnswer = object({ user: ref("User") });

export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "Bato API",
    version: "0.1.0",
    description:
      "Public transport search for Kathmandu Valley.\n\n" +
      "**Development data is invented.** Stops and routes marked `demo` are not real.\n\n" +
      "Requests are limited to 120 a minute per address.",
  },
  servers: [{ url: "/api/v1" }],
  tags: [
    { name: "Search", description: "Stops, journeys and routes. No login needed." },
    { name: "Accounts", description: "Login is kept in an HttpOnly cookie for 30 days." },
    { name: "Suggestions", description: "Reports that wait for review. They never change data by themselves." },
    { name: "Saved journeys", description: "Login needed. Everyone sees only their own." },
    { name: "Places", description: "Stops a user often travels from or to. Login needed; only their own." },
    { name: "Admin", description: "Only for accounts with the role `admin`." },
    { name: "System" },
  ],
  paths: {
    "/stops": {
      get: {
        tags: ["Search"],
        operationId: "searchStops",
        summary: "Stop autocomplete",
        description: "Matches the English name, the Nepali name and aliases.",
        parameters: [
          query("q", { ...searchText, examples: ["demo"] }, "Text to find", true),
          limit(20, 8),
        ],
        responses: {
          200: json("Matching stops, best match first", object({ stops: list(ref("StopMatch")) })),
          ...errors({ 400: INVALID }),
        },
      },
    },
    "/stops/nearby": {
      post: {
        tags: ["Search"],
        operationId: "findNearbyStops",
        summary: "The 5 nearest stops where a bus can be boarded, at most 3 km away",
        description: "Saves nothing. The position is in the body so that it does not end up in server logs.",
        requestBody: body(
          object({
            latitude: { type: "number", minimum: -90, maximum: 90 },
            longitude: { type: "number", minimum: -180, maximum: 180 },
          }),
          { latitude: 27.7041, longitude: 85.3152 },
        ),
        responses: {
          200: json("Nearest first", object({ stops: list(ref("NearbyStop")) })),
          ...errors({ 400: INVALID }),
        },
      },
    },
    "/ask": {
      post: {
        tags: ["Search"],
        operationId: "askForJourney",
        summary: "Finds the start and the destination in a question, or the stop or route it is about",
        description:
          "For questions in English, Nepali, or Nepali in Latin letters. Answers with stops, not journeys: " +
          "use their ids with `/journeys`. `stop` is set when there is no doubt; otherwise `choices` lists the stops " +
          "that may be meant, and is empty when none has such a name. `from` or `to` is null when the question does " +
          "not name it. A question about the buses at one stop, such as \"which buses stop at Kalanki?\", sets only `about`: " +
          "use its id with `/routes?stop=`. A question about a route, such as \"where does the Sajha bus go?\", sets only " +
          "`routes`: one direction of each route it may be, best first. Saves nothing.",
        requestBody: body(object({ question: { type: "string", minLength: 1, maxLength: 200 } }), {
          question: "kalanki bata ratnapark jane bus",
        }),
        responses: {
          200: json("What was understood", object({ from: orNull(ref("AskedPlace")), to: orNull(ref("AskedPlace")), about: orNull(ref("AskedPlace")), routes: list(ref("RouteSummary")) })),
          ...errors({ 400: INVALID, 503: "`ASK_UNAVAILABLE`: the AI service does not answer" }),
        },
      },
    },
    "/journeys": {
      get: {
        tags: ["Search"],
        operationId: "findJourneys",
        summary: "Journeys between two stops",
        description:
          "Fewest changes first, at most 3; few stops and little walking first. " +
          "A journey with more changes is only listed when it has fewer stops than all with fewer changes. " +
          "Includes walks of up to 500 m to, between and from the buses, or as far as `maxWalk`. " +
          "No journey is a normal answer with an empty list.",
        parameters: [
          query("from", id, "Id of the start stop", true),
          query("to", id, "Id of the destination stop", true),
          limit(10, 5),
          query(
            "maxWalk",
            { type: "integer", minimum: 0, maximum: 500, default: 500 },
            "The longest single walk in metres, in a straight line",
          ),
        ],
        responses: {
          200: json(
            "Both stops and the journeys between them",
            object({ from: ref("StopOnMap"), to: ref("StopOnMap"), journeys: list(ref("Journey")) }),
          ),
          ...errors({
            400: `${INVALID}, or \`SAME_STOP\``,
            404: "`STOP_NOT_FOUND`: `details.field` is `from` or `to`",
          }),
        },
      },
    },
    "/routes": {
      get: {
        tags: ["Search"],
        operationId: "listRoutes",
        summary: "Route list",
        description: "Each direction is its own route, so a two-way line appears twice.",
        parameters: [
          query("q", searchText, "Part of the route name or code"),
          query(
            "vehicleType",
            { type: "string", pattern: "^[a-z_]{1,30}$", examples: ["bus"] },
            "`bus`, `minibus`, `microbus` or `tempo`",
          ),
          query("stop", id, "Only routes that serve this stop, one with the same name within 500 m, or any within 100 m"),
          limit(50, 20),
          offset,
        ],
        responses: {
          200: json(
            "One page of routes; `total` counts every match",
            object({
              total: count, limit: count, offset: count,
              stop: { ...orNull(object({ id, name: text, nameNe: textOrNull })), description: "The stop of the filter" },
              routes: list(ref("RouteSummary")),
            }),
          ),
          ...errors({ 400: INVALID, 404: "`STOP_NOT_FOUND`" }),
        },
      },
    },
    "/routes/{id}": {
      get: {
        tags: ["Search"],
        operationId: "getRoute",
        summary: "One route with its stops",
        parameters: [{ name: "id", in: "path", required: true, schema: id }],
        responses: {
          200: json("The route", object({ route: ref("RouteDetails") })),
          ...errors({ 400: INVALID, 404: "`ROUTE_NOT_FOUND`" }),
        },
      },
    },
    "/auth/register": {
      post: {
        tags: ["Accounts"],
        operationId: "register",
        summary: "Create an account and log in",
        description: "Also sends an email with a link to confirm the address.",
        requestBody: body(
          object({
            email,
            password: newPassword,
            displayName: { type: "string", minLength: 1, maxLength: 80 },
            language: { ...language, default: "en", description: "Of the emails; send the language of the page" },
          }, ["language"]),
          { email: "ram@example.com", password: "a long example password", displayName: "Ram", language: "ne" },
        ),
        responses: {
          201: json("The new account; also sets the login cookie", userAnswer),
          ...errors({
            400: INVALID,
            403: CSRF,
            409: "`EMAIL_TAKEN`",
            429: "`RATE_LIMITED`: 30 sign-ups per 15 minutes per address",
          }),
        },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Accounts"],
        operationId: "login",
        summary: "Log in",
        requestBody: body(
          object({ email, password: { type: "string", format: "password", minLength: 1, maxLength: 128 } }),
          { email: "ram@example.com", password: "a long example password" },
        ),
        responses: {
          200: json("The account; also sets the login cookie", userAnswer),
          ...errors({
            400: INVALID,
            401: "`INVALID_CREDENTIALS`: wrong email or password, or inactive account",
            403: CSRF,
            429: "`RATE_LIMITED`: 10 failed logins per account, or 100 in total, per 15 minutes per address",
          }),
        },
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Accounts"],
        operationId: "logout",
        summary: "Log out this browser",
        description: "Also succeeds when nobody is logged in.",
        responses: { 204: { description: "Logged out" }, ...errors({ 403: CSRF }) },
      },
    },
    "/auth/verify-email": {
      post: {
        tags: ["Accounts"],
        operationId: "verifyEmail",
        summary: "Confirm an email address",
        description: "Needs no login. The link works once, for 24 hours.",
        requestBody: body(object({ token: linkToken }), { token: exampleToken }),
        responses: {
          204: { description: "Confirmed" },
          ...errors({ 400: `${INVALID}; or ${LINK}`, 403: CSRF, 429: LINK_LIMIT }),
        },
      },
    },
    "/auth/verify-email/resend": {
      post: {
        tags: ["Accounts"],
        operationId: "resendVerificationEmail",
        summary: "Send the confirmation email again",
        description: "Sends nothing when the address is confirmed already.",
        security: loginNeeded,
        responses: {
          204: { description: "Sent" },
          ...errors({
            401: LOGIN,
            403: CSRF,
            429: "`RATE_LIMITED`: 5 an hour per user",
            503: "`EMAIL_UNAVAILABLE`: the email could not be sent",
          }),
        },
      },
    },
    "/auth/forgot-password": {
      post: {
        tags: ["Accounts"],
        operationId: "requestPasswordReset",
        summary: "Send an email with a link to choose a new password",
        description: "The answer is the same whether or not an account has this email.",
        requestBody: body(object({ email }), { email: "ram@example.com" }),
        responses: {
          204: { description: "If there is such an account, the email is on its way" },
          ...errors({
            400: INVALID,
            403: CSRF,
            429: "`RATE_LIMITED`: 5 an hour per email, or 30 per 15 minutes per address",
          }),
        },
      },
    },
    "/auth/reset-password": {
      post: {
        tags: ["Accounts"],
        operationId: "resetPassword",
        summary: "Choose a new password",
        description: "Logs out every device and confirms the email address. The link works once, for 1 hour.",
        requestBody: body(object({ token: linkToken, password: newPassword }), {
          token: exampleToken,
          password: "a long example password",
        }),
        responses: {
          204: { description: "Changed; log in with the new password" },
          ...errors({ 400: `${INVALID}; or ${LINK}`, 403: CSRF, 429: LINK_LIMIT }),
        },
      },
    },
    "/auth/me": {
      get: {
        tags: ["Accounts"],
        operationId: "getCurrentUser",
        summary: "Who is logged in",
        responses: {
          200: json("The user, or `null` for a guest", object({ user: orNull(ref("User")) })),
          ...errors(),
        },
      },
      patch: {
        tags: ["Accounts"],
        operationId: "updatePreferences",
        summary: "Change your preferences",
        description: "Only the fields that are sent change.",
        security: loginNeeded,
        requestBody: body(preferencesInput, { language: "ne", maxWalkMeters: 200 }),
        responses: {
          200: json("The account with the new preferences", userAnswer),
          ...errors({ 400: INVALID, 401: LOGIN, 403: CSRF }),
        },
      },
    },
    "/auth/password": {
      post: {
        tags: ["Accounts"],
        operationId: "changePassword",
        summary: "Change your password",
        description: "Needs the current password. Logs out every other device; this one stays logged in.",
        security: loginNeeded,
        requestBody: body(object({ currentPassword: { type: "string", maxLength: 128 }, newPassword }), {
          currentPassword: "the old example password",
          newPassword: "a long example password",
        }),
        responses: {
          204: { description: "Changed" },
          ...errors({ 400: INVALID, 401: LOGIN, 403: `${WRONG_PASSWORD}; or ${CSRF}`, 429: PASSWORD_LIMIT }),
        },
      },
    },
    "/auth/logout-others": {
      post: {
        tags: ["Accounts"],
        operationId: "logoutOtherDevices",
        summary: "Log out every other device",
        security: loginNeeded,
        responses: {
          200: json("How many logins were ended", object({ loggedOut: count })),
          ...errors({ 401: LOGIN, 403: CSRF }),
        },
      },
    },
    "/auth/email": {
      put: {
        tags: ["Accounts"],
        operationId: "changeEmail",
        summary: "Change your email address",
        description:
          "Needs the password. The new address must be confirmed again, links sent to the old one stop " +
          "working, and the old address is told.",
        security: loginNeeded,
        requestBody: body(object({ password: { type: "string", maxLength: 128 }, email }), {
          password: "a long example password",
          email: "sita@example.com",
        }),
        responses: {
          200: json("The account with its new address", userAnswer),
          ...errors({
            400: INVALID,
            401: LOGIN,
            403: `${WRONG_PASSWORD}; or ${CSRF}`,
            409: "`EMAIL_TAKEN`: another account has this email",
            429: PASSWORD_LIMIT,
          }),
        },
      },
    },
    "/auth/delete-account": {
      post: {
        tags: ["Accounts"],
        operationId: "deleteAccount",
        summary: "Delete your account",
        description:
          "Needs the password. Deletes the saved journeys, places and suggestions too, and logs out every device.",
        security: loginNeeded,
        requestBody: body(object({ password: { type: "string", maxLength: 128 } }), {
          password: "a long example password",
        }),
        responses: {
          204: { description: "Deleted" },
          ...errors({ 400: INVALID, 401: LOGIN, 403: `${WRONG_PASSWORD}; or ${CSRF}`, 429: PASSWORD_LIMIT }),
        },
      },
    },
    "/suggestions": {
      get: {
        tags: ["Suggestions"],
        operationId: "listMySuggestions",
        summary: "Your own suggestions, newest first",
        security: loginNeeded,
        parameters: [limit(50, 20), offset],
        responses: {
          200: json(
            "One page of suggestions",
            object({ total: count, limit: count, offset: count, suggestions: list(ref("Suggestion")) }),
          ),
          ...errors({ 400: INVALID, 401: LOGIN }),
        },
      },
      post: {
        tags: ["Suggestions"],
        operationId: "createSuggestion",
        summary: "Send a suggestion",
        security: loginNeeded,
        requestBody: body(
          {
            oneOf: [
              object({ type: { type: "string", enum: ["missing_stop", "missing_route", "other"] }, message }),
              object({ type: { type: "string", const: "wrong_stop" }, message, stopId: id }),
              object({ type: { type: "string", const: "wrong_route" }, message, routeId: id }),
            ],
          },
          { type: "missing_stop", message: "There is a stop missing near the bridge." },
        ),
        responses: {
          201: json("The saved suggestion", object({ suggestion: ref("Suggestion") })),
          ...errors({
            400: INVALID,
            401: LOGIN,
            403: `\`EMAIL_NOT_VERIFIED\`: confirm your email address first; or ${CSRF}`,
            404: "`STOP_NOT_FOUND` or `ROUTE_NOT_FOUND`",
            429: "`RATE_LIMITED`: 10 suggestions a day per user",
          }),
        },
      },
    },
    "/saved-journeys": {
      get: {
        tags: ["Saved journeys"],
        operationId: "listSavedJourneys",
        summary: "Your saved journeys, newest first",
        security: loginNeeded,
        responses: {
          200: json("All of them, at most 50", object({ savedJourneys: list(ref("SavedJourney")) })),
          ...errors({ 401: LOGIN }),
        },
      },
    },
    "/saved-journeys/{fromStopId}/{toStopId}": {
      put: {
        tags: ["Saved journeys"],
        operationId: "saveJourney",
        summary: "Save a journey",
        description: "Saving it again changes nothing.",
        security: loginNeeded,
        parameters: savedJourneyParams,
        responses: {
          200: json("The saved journey", object({ savedJourney: ref("SavedJourney") })),
          ...errors({
            400: `${INVALID}; or \`SAME_STOP\``,
            401: LOGIN,
            403: CSRF,
            404: "`STOP_NOT_FOUND`",
            409: "`TOO_MANY_SAVED`: 50 journeys are saved already",
          }),
        },
      },
      delete: {
        tags: ["Saved journeys"],
        operationId: "removeSavedJourney",
        summary: "Remove a saved journey",
        description: "Also succeeds when it was not saved.",
        security: loginNeeded,
        parameters: savedJourneyParams,
        responses: {
          204: { description: "It is not saved any more" },
          ...errors({ 400: INVALID, 401: LOGIN, 403: CSRF }),
        },
      },
    },
    "/places": {
      get: {
        tags: ["Places"],
        operationId: "listPlaces",
        summary: "Your places: home, work, then the others by name",
        security: loginNeeded,
        responses: {
          200: json("All of them, at most 20", object({ places: list(ref("Place")) })),
          ...errors({ 401: LOGIN }),
        },
      },
    },
    "/places/{stopId}": {
      put: {
        tags: ["Places"],
        operationId: "savePlace",
        summary: "Save a stop as a place, or change one",
        description: "A new home or work replaces the old one. Saving the same stop again changes its kind or name.",
        security: loginNeeded,
        parameters: [stopIdInPath],
        requestBody: body(placeInput, { kind: "other", label: "Grandmother" }),
        responses: {
          200: json("The place", object({ place: ref("Place") })),
          ...errors({
            400: INVALID,
            401: LOGIN,
            403: CSRF,
            404: "`STOP_NOT_FOUND`",
            409: "`TOO_MANY_PLACES`: 20 places are saved already",
          }),
        },
      },
      delete: {
        tags: ["Places"],
        operationId: "removePlace",
        summary: "Remove a place",
        description: "Also succeeds when the stop was not a place.",
        security: loginNeeded,
        parameters: [stopIdInPath],
        responses: {
          204: { description: "It is not a place any more" },
          ...errors({ 400: INVALID, 401: LOGIN, 403: CSRF }),
        },
      },
    },
    "/admin/suggestions": {
      get: {
        tags: ["Admin"],
        operationId: "listSuggestionsForReview",
        summary: "Everyone's suggestions with one status",
        description: "Waiting suggestions come oldest first, reviewed ones latest first.",
        security: loginNeeded,
        parameters: [
          query(
            "status",
            { type: "string", enum: ["pending", "approved", "rejected"], default: "pending" },
            "Which suggestions to list",
          ),
          limit(50, 20),
          offset,
        ],
        responses: {
          200: json(
            "One page of suggestions",
            object({ total: count, limit: count, offset: count, suggestions: list(ref("AdminSuggestion")) }),
          ),
          ...errors({ 400: INVALID, 401: LOGIN, 403: ADMIN }),
        },
      },
    },
    "/admin/suggestions/{id}/review": {
      post: {
        tags: ["Admin"],
        operationId: "reviewSuggestion",
        summary: "Accept or reject a suggestion",
        description: "Final, and visible to the sender. It does not change any stop or route.",
        security: loginNeeded,
        parameters: [{ name: "id", in: "path", required: true, schema: id }],
        requestBody: body(
          object(
            {
              decision: { type: "string", enum: ["approved", "rejected"] },
              note: { type: "string", maxLength: 1000, description: "A reply, shown to the sender." },
            },
            ["note"],
          ),
          { decision: "approved", note: "Thank you, we will add it." },
        ),
        responses: {
          200: json("The reviewed suggestion", object({ suggestion: ref("AdminSuggestion") })),
          ...errors({
            400: INVALID,
            401: LOGIN,
            403: `${ADMIN}, or ${CSRF}`,
            404: "`SUGGESTION_NOT_FOUND`",
            409: "`ALREADY_REVIEWED`",
          }),
        },
      },
    },
    "/admin/stops": {
      get: {
        tags: ["Admin"],
        operationId: "listStopsForAdmin",
        summary: "All stops, including hidden ones, by name",
        security: loginNeeded,
        parameters: [
          query("q", searchText, "Part of a name"),
          ...adminFilters,
          limit(50, 20),
          offset,
        ],
        responses: {
          200: json(
            "One page of stops",
            object({ total: count, limit: count, offset: count, stops: list(ref("AdminStop")) }),
          ),
          ...errors({ 400: INVALID, 401: LOGIN, 403: ADMIN }),
        },
      },
      post: {
        tags: ["Admin"],
        operationId: "createStop",
        summary: "Add a stop",
        security: loginNeeded,
        requestBody: body(object(stopInput, ["allowSameName"]), stopExample),
        responses: {
          201: json("The new stop", stopAnswer),
          ...errors({ 400: INVALID, 401: LOGIN, 403: `${ADMIN}, or ${CSRF}`, 409: SAME_NAME }),
        },
      },
    },
    "/admin/stops/{id}": {
      get: {
        tags: ["Admin"],
        operationId: "getStopForAdmin",
        summary: "One stop, even if it is hidden",
        security: loginNeeded,
        parameters: [idInPath],
        responses: {
          200: json("The stop", stopAnswer),
          ...errors({ 400: INVALID, 401: LOGIN, 403: ADMIN, 404: "`STOP_NOT_FOUND`" }),
        },
      },
      put: {
        tags: ["Admin"],
        operationId: "updateStop",
        summary: "Replace all details of a stop",
        description:
          "Send back the `updatedAt` you received, so that nobody's newer change is lost. " +
          "`lastVerifiedAt` is set when a stop becomes `verified`, and cleared when it stops being so.",
        security: loginNeeded,
        parameters: [idInPath],
        requestBody: body(object({ ...stopInput, updatedAt: dateTime }, ["allowSameName"]), {
          ...stopExample,
          updatedAt: "2026-01-31T08:00:00.000Z",
        }),
        responses: {
          200: json("The changed stop", stopAnswer),
          ...errors({
            400: INVALID,
            401: LOGIN,
            403: `${ADMIN}, or ${CSRF}`,
            404: "`STOP_NOT_FOUND`",
            409: `\`STOP_CHANGED\`: someone changed it after you loaded it; \`DEMO_STOP\`: demo data cannot be edited; or ${SAME_NAME}`,
          }),
        },
      },
    },
    "/admin/routes": {
      get: {
        tags: ["Admin"],
        operationId: "listRoutesForAdmin",
        summary: "All routes, including hidden ones, by name",
        security: loginNeeded,
        parameters: [query("q", searchText, "Part of the route name or code"), ...adminFilters, limit(50, 20), offset],
        responses: {
          200: json(
            "One page of routes",
            object({ total: count, limit: count, offset: count, routes: list(ref("AdminRoute")) }),
          ),
          ...errors({ 400: INVALID, 401: LOGIN, 403: ADMIN }),
        },
      },
      post: {
        tags: ["Admin"],
        operationId: "createRoute",
        summary: "Add one direction of a route",
        security: loginNeeded,
        requestBody: body(object(routeInput, ["allowDuplicate"]), routeExample),
        responses: {
          201: json("The new route", routeAnswer),
          ...errors({
            400: INVALID,
            401: LOGIN,
            403: `${ADMIN}, or ${CSRF}`,
            404: ROUTE_MISSING,
            409: ROUTE_CONFLICT,
          }),
        },
      },
    },
    "/admin/routes/{id}": {
      get: {
        tags: ["Admin"],
        operationId: "getRouteForAdmin",
        summary: "One route, even if it is hidden",
        security: loginNeeded,
        parameters: [idInPath],
        responses: {
          200: json("The route", routeAnswer),
          ...errors({ 400: INVALID, 401: LOGIN, 403: ADMIN, 404: "`ROUTE_NOT_FOUND`" }),
        },
      },
      put: {
        tags: ["Admin"],
        operationId: "updateRoute",
        summary: "Replace all details and the stop list of a route",
        description:
          "Send back the `updatedAt` you received. `lastVerifiedAt` works as for stops. " +
          "Changing the return route also changes `updatedAt` of the other route.",
        security: loginNeeded,
        parameters: [idInPath],
        requestBody: body(object({ ...routeInput, updatedAt: dateTime }, ["allowDuplicate"]), {
          ...routeExample,
          updatedAt: "2026-01-31T08:00:00.000Z",
        }),
        responses: {
          200: json("The changed route", routeAnswer),
          ...errors({
            400: INVALID,
            401: LOGIN,
            403: `${ADMIN}, or ${CSRF}`,
            404: `\`ROUTE_NOT_FOUND\`, ${ROUTE_MISSING}`,
            409: `\`ROUTE_CHANGED\`: someone changed it after you loaded it; ${ROUTE_CONFLICT}`,
          }),
        },
      },
    },
    "/admin/changes": {
      get: {
        tags: ["Admin"],
        operationId: "listAdminChanges",
        summary: "Who changed what, latest first",
        description:
          "Every stop or route added or changed, every suggestion reviewed and every role changed. " +
          "A save that changes nothing is not listed. Changing a return route also lists the other route.",
        security: loginNeeded,
        parameters: [
          query("subject", { type: "string", enum: ["stop", "route", "suggestion", "user"] }, "Only this kind"),
          query("subjectId", id, "Only this item; needs `subject`"),
          limit(50, 20),
          offset,
        ],
        responses: {
          200: json(
            "One page of changes",
            object({ total: count, limit: count, offset: count, changes: list(ref("AdminChange")) }),
          ),
          ...errors({ 400: INVALID, 401: LOGIN, 403: ADMIN }),
        },
      },
    },
    "/health": {
      get: {
        tags: ["System"],
        operationId: "getHealth",
        summary: "Status of the API and its services",
        responses: {
          200: json("The database works", ref("Health")),
          503: json("The database is unavailable", ref("Health")),
          ...errors(),
        },
      },
    },
    "/health/live": {
      get: {
        tags: ["System"],
        operationId: "getLiveness",
        summary: "Whether the API is running, without asking the database",
        responses: {
          200: json("The API is running", {
            type: "object",
            additionalProperties: false,
            required: ["status"],
            properties: { status: { const: "ok" } },
          }),
          ...errors(),
        },
      },
    },
  },
  components: {
    schemas,
    securitySchemes: {
      session: {
        type: "apiKey",
        in: "cookie",
        name: "bato_session",
        description:
          "Set by logging in; the browser sends it by itself. In production it is named `__Host-bato_session`.",
      },
    },
  },
};
