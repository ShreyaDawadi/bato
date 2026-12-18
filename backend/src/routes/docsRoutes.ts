/**
 * API documentation, for development only (routes/index.ts leaves it out in
 * production):
 *   /api/v1/openapi.json   the machine-readable description
 *   /api/v1/docs           a page for reading and trying the endpoints
 */
import { createRequire } from "node:module";
import path from "node:path";
import express, { Router } from "express";
import { openApiSpec } from "../openapi/spec.js";

const swaggerUiDir = path.dirname(
  createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"),
);

const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Bato API</title>
    <link rel="stylesheet" href="/api/v1/docs/assets/swagger-ui.css">
  </head>
  <body>
    <div id="docs"></div>
    <script src="/api/v1/docs/assets/swagger-ui-bundle.js"></script>
    <script src="/api/v1/docs/start.js"></script>
  </body>
</html>
`;

export const docsRouter = Router();
docsRouter.get("/openapi.json", (_req, res) => {
  res.json(openApiSpec);
});
docsRouter.get("/docs", (_req, res) => {
  // Helmet's default policy also upgrades every request to HTTPS, which
  // breaks this page in Safari on http://localhost.
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'",
  );
  res.type("html").send(PAGE);
});
docsRouter.get("/docs/start.js", (_req, res) => {
  res.type("js").send('SwaggerUIBundle({ url: "/api/v1/openapi.json", dom_id: "#docs" });\n');
});
docsRouter.use("/docs/assets", express.static(swaggerUiDir, { index: false }));
