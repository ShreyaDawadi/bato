/**
 * Entry point: starts the HTTP server and shuts it down cleanly.
 */
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { closePool } from "./config/database.js";

const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`[bato-api] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal: string) {
  console.log(`[bato-api] ${signal} received, shutting down`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
