/*
 * Bato's service worker: lets the website open without a connection.
 *
 * - Built files (/_next/static/) never change, so the stored copy is used.
 * - Pages and a few answers of the API come from the network first. The last
 *   good answer is stored, and used only when there is no connection.
 * - Answers from storage carry "x-bato-saved-at", so the page can say how old they are.
 * - Nothing about logging in is stored. Logging out deletes DATA (AccountDetails.tsx).
 *
 * Change VERSION when this file changes in a way that needs fresh storage.
 */
const VERSION = "2";
const PAGES = `bato-pages-${VERSION}`;
const STATIC = `bato-static-${VERSION}`;
const DATA = "bato-data";
const KEEP = [PAGES, STATIC, DATA];
/** Opened at once, so that the website works offline after the first visit. */
const START_PAGES = ["/", "/journeys", "/routes", "/offline", "/ne", "/ne/journeys", "/ne/routes", "/ne/offline"];
/** Pages with a login form or a private link are never stored. */
const PRIVATE_PAGES = /^(\/ne)?\/(account|admin|login|register|forgot-password|reset-password|verify-email)(\/|$)/;
/** API answers that are worth having offline. */
const OFFLINE_DATA = /^\/api\/v1\/(journeys|saved-journeys|routes\/\d+)$/;
const MAX_DATA = 40;

async function storeStartPages() {
  const pages = await caches.open(PAGES);
  const files = new Set();
  for (const path of START_PAGES) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) continue;
    const html = await response.clone().text();
    for (const [file] of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) files.add(file);
    await pages.put(path, response);
  }
  const built = await caches.open(STATIC);
  await Promise.all([...files].map((file) => built.add(file).catch(() => {})));
}

self.addEventListener("install", (event) => {
  event.waitUntil(storeStartPages().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !KEEP.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

async function builtFile(request) {
  const stored = await caches.match(request, { cacheName: STATIC });
  if (stored) return stored;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC)).put(request, response.clone());
  return response;
}

async function page(request, path) {
  try {
    const response = await fetch(request);
    if (response.ok && !PRIVATE_PAGES.test(path)) (await caches.open(PAGES)).put(path, response.clone());
    return response;
  } catch {
    // A page is the same for every search (?from=…): the browser reads the address.
    const offline = /^\/ne(\/|$)/.test(path) ? "/ne/offline" : "/offline";
    return (await caches.match(path, { cacheName: PAGES })) ?? (await caches.match(offline, { cacheName: PAGES })) ?? Response.error();
  }
}

async function data(request, path) {
  const store = await caches.open(DATA);
  let response;
  try {
    response = await fetch(request);
  } catch {
    const stored = await store.match(request, { ignoreVary: true });
    return stored ?? Response.error();
  }
  if (response.ok) {
    const headers = new Headers(response.headers);
    headers.set("x-bato-saved-at", new Date().toISOString());
    const copy = new Response(await response.clone().blob(), { status: response.status, headers });
    await store.delete(request); // so that the newest is last
    await store.put(request, copy);
    const keys = await store.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_DATA)).map((key) => store.delete(key)));
  } else if (path === "/api/v1/saved-journeys") {
    await store.delete(request); // logged out somewhere else: forget the list
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/")) event.respondWith(builtFile(request));
  else if (request.mode === "navigate") event.respondWith(page(request, url.pathname));
  else if (OFFLINE_DATA.test(url.pathname)) event.respondWith(data(request, url.pathname));
});
