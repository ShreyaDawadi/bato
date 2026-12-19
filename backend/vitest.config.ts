import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Integration tests share one test database, so run files one at a time.
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      // Point at a closed port so tests never depend on whether a real
      // AI service happens to be running on this machine.
      AI_SERVICE_URL: "http://127.0.0.1:9",
      AI_SERVICE_TIMEOUT_MS: "1000",
      PROXY_SECRET: "test-proxy-secret-of-32-characters-or-more",
      // Also a closed port, so that tests never send an email.
      SMTP_URL: "smtp://127.0.0.1:9",
    },
  },
});
