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
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/api/")) return pages(request);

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

/**
 * English pages keep the plain addresses: /routes shows app/[lang]/routes with
 * lang "en", without changing the address. /ne/... are the Nepali pages, and an
 * address that starts with /en/ is sent to the plain one, so each page has one address.
 */
function pages(request: NextRequest) {
  const url = request.nextUrl.clone();
  if (/^\/ne(\/|$)/.test(url.pathname)) return NextResponse.next();
  if (/^\/en(\/|$)/.test(url.pathname)) {
    url.pathname = url.pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  url.pathname = `/en${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // The API, and every page; not built files, icons, the manifest or the service worker.
  matcher: [
    "/api/:path*",
    "/((?!api/|_next/|sw\\.js$|manifest\\.webmanifest$|icons/|icon\\.svg$|apple-icon\\.png$|opengraph-image\\.png$|favicon\\.ico$).*)",
  ],
};
