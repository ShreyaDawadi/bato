import type { NextConfig } from "next";

/**
 * Same-origin API proxy.
 * The browser always calls /api/... on the frontend's own domain, and
 * Next.js forwards it to the Express backend. This avoids CORS problems
 * and makes secure session cookies simpler once we deploy to Vercel + Render.
 */
const backendUrl = process.env.BACKEND_INTERNAL_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
};

export default nextConfig;
