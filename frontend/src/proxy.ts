import { NextResponse, type NextRequest } from "next/server";

/**
 * Runs before next.config.ts forwards /api/... to the API, and adds the visitor's
 * address: the API only sees this server. PROXY_SECRET proves who is speaking,
 * see backend/src/middleware/visitorAddress.ts.
 *
 * The host must set CLIENT_ADDRESS_HEADER itself and replace what a visitor sends
 * in it. Vercel does so for x-forwarded-for.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // Never pass on a visitor's own version of these.
  headers.delete("x-bato-visitor-address");
  headers.delete("x-bato-proxy-secret");

  const given = request.headers.get(process.env.CLIENT_ADDRESS_HEADER || "x-forwarded-for");
  // In a list, the last address was added by the server nearest to this one.
  const address = given?.split(",").at(-1)?.trim();
  if (address) headers.set("x-bato-visitor-address", address);
  if (process.env.PROXY_SECRET) headers.set("x-bato-proxy-secret", process.env.PROXY_SECRET);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/api/:path*" };
