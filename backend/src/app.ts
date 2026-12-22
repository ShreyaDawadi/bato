/**
 * Builds the Express application (without starting it).
 *
 * Keeping "build the app" separate from "listen on a port" (server.ts)
 * lets tests import the app and send it requests with Supertest.
 *
 * Request pipeline (middleware runs top to bottom):
 *   helmet → cors → rate limit → CSRF check → JSON body parser → /api/v1 routes → 404 → error handler
 */
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { env } from "./config/env.js";
import { apiRouter } from "./routes/index.js";
import { csrfProtection } from "./middleware/csrfProtection.js";
import { notFound } from "./middleware/notFound.js";
import { visitorAddress, warnAboutProxySecret } from "./middleware/visitorAddress.js";
import { errorHandler } from "./middleware/errorHandler.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // For requests that do not come through the website: the address the host's own proxy saw.
  // The visitors of the website are told apart in visitorAddress.ts.
  if (env.NODE_ENV === "production") app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Requests without an Origin header (curl, server-to-server) are allowed.
        if (!origin || env.CORS_ORIGINS.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use("/api", warnAboutProxySecret);
  app.use(
    "/api",
    rateLimit({
      keyGenerator: visitorAddress,
      windowMs: 60_000,
      // In tests, every browser test is the same visitor, and the whole suite runs within a minute or two.
      limit: env.NODE_ENV === "test" ? 10_000 : 120,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: { code: "RATE_LIMITED", message: "Too many requests, please slow down" } },
    }),
  );
  app.use("/api", csrfProtection);
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/v1", apiRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
