/**
 * Keeps the OpenAPI description true: it must be valid, cover exactly the
 * endpoints that exist, and describe the answers the API really gives.
 */
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { Validator } from "@seriousme/openapi-schema-validator";
import { createApp } from "../../src/app.js";
import { pool } from "../../src/config/database.js";
import { runMigrations } from "../../src/db/migrate.js";
import { runSeeds } from "../../src/db/seed.js";
import { openApiSpec } from "../../src/openapi/spec.js";
import { featureRouters } from "../../src/routes/index.js";

const app = createApp();
const ORIGIN = "http://localhost:3000";
const PASSWORD = "correct horse battery";
async function removeAccounts() {
  // Changes of deleted admins would stay in the record without a name to find them by.
  await pool.query("DELETE FROM admin_changes WHERE admin_id IN (SELECT id FROM users WHERE email LIKE '%@openapi.test')");
  await pool.query("DELETE FROM users WHERE email LIKE '%@openapi.test'");
}

type Operation = {
  parameters?: { name: string; in: string; schema: { minimum?: number; maximum?: number; type?: string } }[];
  requestBody?: object;
  responses: Record<string, { content?: object }>;
};
const paths = openApiSpec.paths as unknown as Record<string, Record<string, Operation>>;

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats.default(ajv);
ajv.addSchema(openApiSpec, "spec");
const pointer = (part: string) => part.replaceAll("~", "~0").replaceAll("/", "~1");
const validatorFor = (...parts: string[]) =>
  ajv.compile({ $ref: `spec#/${parts.map(pointer).map(encodeURIComponent).join("/")}` });

let ids: { a: string; g: string; h: string; route: string };
let cookie: string;

beforeAll(async () => {
  await runMigrations(() => {});
  await removeAccounts();
  const client = await pool.connect();
  try {
    await runSeeds(client);
  } finally {
    client.release();
  }
  const stop = async (name: string) =>
    (await pool.query("SELECT id FROM stops WHERE name = $1", [name])).rows[0].id;
  ids = {
    a: await stop("Demo Stop A"),
    g: await stop("Demo Stop G"),
    h: await stop("Demo Stop H"),
    route: (await pool.query("SELECT id FROM routes WHERE direction_label = 'A to E'")).rows[0].id,
  };
});
afterAll(async () => {
  await removeAccounts();
  await pool.query("DELETE FROM routes WHERE verification_status = 'demo'");
  await pool.query("DELETE FROM stops WHERE verification_status = 'demo'");
  await pool.end();
});

/** Sends a request and checks the answer against the description. */
async function check(method: "get" | "post" | "put" | "patch" | "delete", path: string, url: string, status: number, body?: object) {
  const req = request(app)[method](`/api/v1${url}`).set("Origin", ORIGIN);
  if (cookie) req.set("Cookie", cookie);
  const res = await (body ? req.send(body) : req);
  expect(res.status, res.text).toBe(status);
  const described = paths[path]![method]!.responses[status];
  expect(described, `${method} ${path} does not describe status ${status}`).toBeDefined();
  if (described!.content) {
    const validate = validatorFor(
      "paths", path, method, "responses", String(status), "content", "application/json", "schema",
    );
    validate(res.body);
    expect(validate.errors, `${method} ${url}`).toBeNull();
  } else {
    expect(res.text).toBe("");
  }
  return res;
}

it("is a valid OpenAPI 3.1 document", async () => {
  const result = await new Validator().validate(structuredClone(openApiSpec));
  expect(result.errors ?? []).toEqual([]);
  expect(result.valid).toBe(true);
});

/** Everything a guest may use. Any other endpoint must be marked as needing a login. */
const PUBLIC = [
  "get /health", "get /health/live", "get /stops", "post /stops/nearby", "post /ask", "get /journeys", "get /routes",
  "get /routes/{id}", "post /auth/register", "post /auth/login", "post /auth/logout", "get /auth/me",
  "post /auth/verify-email", "post /auth/forgot-password", "post /auth/reset-password",
];

describe("who may use what", () => {
  const operations = Object.entries(paths).flatMap(([path, ops]) =>
    Object.entries(ops).map(([method, op]) => ({ key: `${method} ${path}`, method, path, op })),
  );
  const call = (method: string, path: string, user?: string) => {
    const req = request(app)[method as "get"](`/api/v1${path.replace(/\{\w+\}/g, "1")}`).set("Origin", ORIGIN);
    if (user) req.set("Cookie", user);
    return method === "get" ? req : req.send({});
  };

  it("every endpoint is public on purpose, or needs a login", () => {
    const open = operations.filter(({ op }) => !(op as { security?: unknown }).security).map(({ key }) => key);
    expect(open.sort()).toEqual([...PUBLIC].sort());
  });

  it("refuses guests wherever a login is needed", async () => {
    for (const { key, method, path } of operations.filter(({ key }) => !PUBLIC.includes(key))) {
      const res = await call(method, path);
      expect([res.status, res.body.error?.code], key).toEqual([401, "LOGIN_REQUIRED"]);
    }
  });

  it("lets only admins use the admin endpoints", async () => {
    const account = { email: "guard@openapi.test", password: PASSWORD, displayName: "Guard" };
    const signUp = await request(app).post("/api/v1/auth/register").set("Origin", ORIGIN).send(account);
    const user = signUp.get("Set-Cookie")![0]!.split(";")[0]!;
    const admin = operations.filter(({ path }) => path.startsWith("/admin"));
    expect(admin.length).toBeGreaterThan(5);
    for (const { key, method, path } of admin) {
      const res = await call(method, path, user);
      expect([res.status, res.body.error?.code], key).toEqual([403, "ADMIN_ONLY"]);
    }
  });
});

it("describes exactly the endpoints that exist", () => {
  type Layer = { route?: { path: string; stack: { method: string }[] } };
  const real = Object.entries(featureRouters).flatMap(([mount, router]) =>
    (router.stack as unknown as Layer[]).flatMap(({ route }) =>
      route
        ? [...new Set(route.stack.map((s) => s.method))].map(
            (method) => `${method} ${(mount + route.path).replace(/\/$/, "").replace(/:(\w+)/g, "{$1}")}`,
          )
        : [],
    ),
  );
  const described = Object.entries(paths).flatMap(([path, operations]) =>
    Object.keys(operations).map((method) => `${method} ${path}`),
  );
  expect(real.length).toBeGreaterThan(0);
  expect(described.sort()).toEqual(real.sort());
});

describe("real answers match the description", () => {
  it("search", async () => {
    await check("get", "/stops", "/stops?q=demo", 200);
    await check("get", "/stops", "/stops?q=chowk", 200);
    await check("get", "/stops", "/stops", 400);
    const near = await check("post", "/stops/nearby", "/stops/nearby", 200, { latitude: 27.7, longitude: 85.32 });
    expect(near.body.stops.length).toBeGreaterThan(0);
    await check("post", "/stops/nearby", "/stops/nearby", 400, {});
    await check("post", "/ask", "/ask", 400, {});
    // No AI service runs here; ask-api.test.ts checks real answers.
    await check("post", "/ask", "/ask", 503, { question: "A to B" });
    const found = await check("get", "/journeys", `/journeys?from=${ids.a}&to=${ids.g}`, 200);
    expect(found.body.journeys).toHaveLength(2);
    await check("get", "/journeys", `/journeys?from=${ids.a}&to=${ids.h}`, 200);
    await check("get", "/journeys", `/journeys?from=${ids.a}&to=${ids.a}`, 400);
    await check("get", "/journeys", `/journeys?from=${ids.a}&to=999999999`, 404);
    await check("get", "/routes", "/routes", 200);
    await check("get", "/routes", "/routes?limit=0", 400);
    await check("get", "/routes/{id}", `/routes/${ids.route}`, 200);
    await check("get", "/routes/{id}", "/routes/abc", 400);
    await check("get", "/routes/{id}", "/routes/999999999", 404);
    await check("get", "/health", "/health", 200);
    await check("get", "/health/live", "/health/live", 200);
  });

  it("accounts and suggestions", async () => {
    const account = { email: "ram@openapi.test", password: PASSWORD, displayName: "Ram" };
    const credentials = { email: account.email, password: PASSWORD };
    await check("get", "/auth/me", "/auth/me", 200);
    await check("get", "/suggestions", "/suggestions", 401);
    await check("post", "/auth/register", "/auth/register", 201, account);
    await check("post", "/auth/register", "/auth/register", 409, account);
    await check("post", "/auth/register", "/auth/register", 400, {});
    await check("post", "/auth/login", "/auth/login", 401, { ...credentials, password: "wrong" });
    const login = await check("post", "/auth/login", "/auth/login", 200, credentials);
    cookie = login.get("Set-Cookie")![0]!.split(";")[0]!;
    await check("get", "/auth/me", "/auth/me", 200);
    await check("patch", "/auth/me", "/auth/me", 200, { language: "ne", maxWalkMeters: 200 });
    await check("patch", "/auth/me", "/auth/me", 400, { maxWalkMeters: 9000 });

    const token = "t".repeat(43);
    const addToken = (purpose: string) =>
      pool.query(
        `INSERT INTO account_tokens SELECT $1, id, $2, now(), now() + interval '1 hour' FROM users WHERE email = $3`,
        [createHash("sha256").update(token).digest(), purpose, account.email],
      );
    await check("post", "/suggestions", "/suggestions", 403, { type: "other", message: "Not confirmed yet." });
    // The mail server of these tests does not exist.
    await check("post", "/auth/verify-email/resend", "/auth/verify-email/resend", 503);
    await check("post", "/auth/verify-email", "/auth/verify-email", 400, {});
    await check("post", "/auth/verify-email", "/auth/verify-email", 400, { token });
    await addToken("verify_email");
    await check("post", "/auth/verify-email", "/auth/verify-email", 204, { token });
    await check("post", "/auth/verify-email/resend", "/auth/verify-email/resend", 204);
    await check("post", "/auth/forgot-password", "/auth/forgot-password", 400, {});
    await check("post", "/auth/forgot-password", "/auth/forgot-password", 204, { email: "nobody@openapi.test" });
    await check("post", "/auth/reset-password", "/auth/reset-password", 400, { token, password: PASSWORD });
    await addToken("reset_password");
    await check("post", "/auth/reset-password", "/auth/reset-password", 204, { token, password: PASSWORD });
    await check("post", "/auth/verify-email/resend", "/auth/verify-email/resend", 401);
    const again = await check("post", "/auth/login", "/auth/login", 200, credentials);
    cookie = again.get("Set-Cookie")![0]!.split(";")[0]!;

    const message = "A message that is long enough.";
    const stop = { type: "wrong_stop", message, stopId: ids.a };
    await check("post", "/suggestions", "/suggestions", 201, { type: "other", message });
    await check("post", "/suggestions", "/suggestions", 201, stop);
    await check("post", "/suggestions", "/suggestions", 201, { type: "wrong_route", message, routeId: ids.route });
    await check("post", "/suggestions", "/suggestions", 400, { type: "other" });
    await check("post", "/suggestions", "/suggestions", 404, { ...stop, stopId: "999999999" });
    await pool.query("UPDATE suggestions SET status = 'approved', reviewed_at = now() WHERE stop_id = $1", [ids.a]);
    const mine = await check("get", "/suggestions", "/suggestions", 200);
    expect(mine.body.total).toBe(3);

    const savedPath = "/saved-journeys/{fromStopId}/{toStopId}";
    const saved = `/saved-journeys/${ids.a}/${ids.g}`;
    await check("put", savedPath, saved, 200);
    await check("put", savedPath, `/saved-journeys/${ids.a}/${ids.a}`, 400);
    await check("put", savedPath, `/saved-journeys/${ids.a}/999999999`, 404);
    await check("get", "/saved-journeys", "/saved-journeys", 200);
    await check("delete", savedPath, saved, 204);
    await check("delete", savedPath, "/saved-journeys/a/b", 400);

    const placePath = "/places/{stopId}";
    await check("put", placePath, `/places/${ids.a}`, 200, { kind: "home" });
    await check("put", placePath, `/places/${ids.g}`, 200, { kind: "other", label: "Grandmother" });
    await check("put", placePath, `/places/${ids.a}`, 400, { kind: "home", label: "No" });
    await check("put", placePath, "/places/999999999", 404, { kind: "work" });
    await check("get", "/places", "/places", 200);
    await check("delete", placePath, `/places/${ids.a}`, 204);
    await check("delete", placePath, "/places/a", 400);

    const review = `/admin/suggestions/${mine.body.suggestions.find((s: { type: string }) => s.type === "other").id}/review`;
    const reviewPath = "/admin/suggestions/{id}/review";
    await check("get", "/admin/suggestions", "/admin/suggestions", 403);
    await check("post", reviewPath, review, 403, { decision: "approved" });
    await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [account.email]);
    await check("get", "/admin/suggestions", "/admin/suggestions", 200);
    await check("get", "/admin/suggestions", "/admin/suggestions?status=no", 400);
    await check("post", reviewPath, review, 400, {});
    await check("post", reviewPath, review, 200, { decision: "approved", note: "Thanks" });
    await check("post", reviewPath, review, 409, { decision: "approved" });
    await check("post", reviewPath, "/admin/suggestions/999999999/review", 404, { decision: "approved" });

    const onePath = "/admin/stops/{id}";
    const input = {
      name: "Openapi Test Stop", nameNe: null, area: null, municipality: null, landmark: null,
      location: { latitude: 27.7, longitude: 85.3 }, aliases: [{ alias: "Openapi alias", language: "en" }],
      isActive: true, verificationStatus: "verified",
    };
    try {
      const made = (await check("post", "/admin/stops", "/admin/stops", 201, input)).body.stop;
      const one = `/admin/stops/${made.id}`;
      await check("post", "/admin/stops", "/admin/stops", 409, input);
      await check("post", "/admin/stops", "/admin/stops", 400, {});
      await check("get", "/admin/stops", "/admin/stops?q=openapi", 200);
      await check("get", "/admin/stops", "/admin/stops?active=maybe", 400);
      await check("get", onePath, one, 200);
      await check("get", onePath, "/admin/stops/abc", 400);
      await check("get", onePath, "/admin/stops/999999999", 404);
      const change = { ...input, location: null, updatedAt: made.updatedAt };
      await check("put", onePath, one, 200, change);
      await check("put", onePath, one, 409, change);
      await check("put", onePath, one, 400, input);
      await check("put", onePath, "/admin/stops/999999999", 404, change);

      const second = (await check("post", "/admin/stops", "/admin/stops", 201, { ...input, allowSameName: true })).body.stop;
      const routePath = "/admin/routes/{id}";
      const line = {
        routeName: "Openapi Test Line", routeCode: "OA-1", vehicleType: "bus", directionLabel: "One to two",
        reverseRouteId: null, stopIds: [made.id, second.id], isActive: true, verificationStatus: "verified",
      };
      const out = (await check("post", "/admin/routes", "/admin/routes", 201, line)).body.route;
      const back = { ...line, directionLabel: "Two to one", reverseRouteId: out.id };
      await check("post", "/admin/routes", "/admin/routes", 201, back);
      await check("post", "/admin/routes", "/admin/routes", 409, line);
      await check("post", "/admin/routes", "/admin/routes", 404, { ...back, reverseRouteId: "999999999" });
      await check("post", "/admin/routes", "/admin/routes", 400, {});
      await check("get", "/admin/routes", "/admin/routes?q=openapi", 200);
      await check("get", "/admin/routes", "/admin/routes?status=maybe", 400);
      const linked = (await check("get", routePath, `/admin/routes/${out.id}`, 200)).body.route;
      await check("get", routePath, "/admin/routes/abc", 400);
      await check("get", routePath, "/admin/routes/999999999", 404);
      const edit = { ...line, updatedAt: linked.updatedAt };
      await check("put", routePath, `/admin/routes/${out.id}`, 200, edit);
      await check("put", routePath, `/admin/routes/${out.id}`, 409, edit);
      await check("put", routePath, `/admin/routes/${out.id}`, 400, line);
      await check("put", routePath, "/admin/routes/999999999", 404, edit);

      const history = await check("get", "/admin/changes", `/admin/changes?subject=route&subjectId=${out.id}`, 200);
      expect(history.body.changes.map((c: { action: string }) => c.action)).toEqual(["changed", "changed", "created"]);
      await check("get", "/admin/changes", "/admin/changes", 200);
      await check("get", "/admin/changes", `/admin/changes?subjectId=${out.id}`, 400);
    } finally {
      await pool.query("DELETE FROM routes WHERE route_name = 'Openapi Test Line'");
      await pool.query("DELETE FROM stops WHERE name = $1", [input.name]);
    }
    await check("post", "/auth/logout", "/auth/logout", 204);
    cookie = "";
  });

  it("changing and deleting an account", async () => {
    const account = { email: "sita@openapi.test", password: PASSWORD, displayName: "Sita" };
    const signUp = await check("post", "/auth/register", "/auth/register", 201, account);
    cookie = signUp.get("Set-Cookie")![0]!.split(";")[0]!;
    const next = "another long password";
    await check("post", "/auth/password", "/auth/password", 403, { currentPassword: "wrong", newPassword: next });
    await check("post", "/auth/password", "/auth/password", 400, { currentPassword: PASSWORD, newPassword: "short" });
    await check("post", "/auth/password", "/auth/password", 204, { currentPassword: PASSWORD, newPassword: next });
    await check("post", "/auth/logout-others", "/auth/logout-others", 200);
    await check("put", "/auth/email", "/auth/email", 409, { password: next, email: "ram@openapi.test" });
    await check("put", "/auth/email", "/auth/email", 403, { password: PASSWORD, email: "gita@openapi.test" });
    await check("put", "/auth/email", "/auth/email", 200, { password: next, email: "gita@openapi.test" });
    await check("post", "/auth/delete-account", "/auth/delete-account", 400, {});
    await check("post", "/auth/delete-account", "/auth/delete-account", 204, { password: next });
    await check("post", "/auth/logout-others", "/auth/logout-others", 401);
    cookie = "";
  });

  it("the example request bodies match their own schemas", () => {
    const withBody = Object.entries(paths).flatMap(([path, ops]) =>
      Object.entries(ops).filter(([, op]) => op.requestBody).map(([method, op]) => ({ path, method, op })),
    );
    expect(withBody).toHaveLength(18);
    for (const { path, method, op } of withBody) {
      const { example } = (op.requestBody as { content: Record<string, { example: unknown }> }).content[
        "application/json"
      ]!;
      const validate = validatorFor("paths", path, method, "requestBody", "content", "application/json", "schema");
      validate(example);
      expect(validate.errors, `${method} ${path}`).toBeNull();
    }
  });
});

it("describes the real limits of number parameters", async () => {
  const base: Record<string, string> = {
    "/stops": "q=demo", "/journeys": `from=${ids.a}&to=${ids.g}`, "/routes": "",
  };
  for (const [path, search] of Object.entries(base)) {
    const numbers = paths[path]!.get!.parameters!.filter((p) => p.schema.type === "integer");
    expect(numbers.length).toBeGreaterThan(0);
    for (const { name, schema } of numbers) {
      const status = async (value: number) =>
        (await request(app).get(`/api/v1${path}?${search}&${name}=${value}`)).status;
      expect(await status(schema.minimum!), `${path} ${name} minimum`).toBe(200);
      expect(await status(schema.maximum!), `${path} ${name} maximum`).toBe(200);
      expect(await status(schema.minimum! - 1), `${path} ${name} below minimum`).toBe(400);
      expect(await status(schema.maximum! + 1), `${path} ${name} above maximum`).toBe(400);
    }
  }
});

it("serves the description and the docs page with its files", async () => {
  const spec = await request(app).get("/api/v1/openapi.json");
  expect(spec.body.info.title).toBe("Bato API");
  const page = await request(app).get("/api/v1/docs");
  expect(page.status).toBe(200);
  const files = [...page.text.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]!);
  expect(files).toHaveLength(3);
  for (const file of files) expect((await request(app).get(file)).status, file).toBe(200);
});
