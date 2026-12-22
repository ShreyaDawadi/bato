"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/i18n/navigation";
import { stopNameIn, TEXT } from "@/i18n/text";
import type { Language } from "@/i18n/config";
import type { StopOnMap } from "@/lib/api";

type MapStop = Pick<StopOnMap, "id" | "name" | "location"> & { nameNe?: string | null };
/** Stops in travel order. Each line starts where the one before it ends. */
export type MapLine = { kind: "ride" | "walk"; stops: MapStop[] };

type Leaflet = typeof import("leaflet");
type Point = [latitude: number, longitude: number];

const isPlaced = (stop: MapStop) => stop.location !== null;
const toPoint = ({ location }: MapStop): Point => [location!.latitude, location!.longitude];

/** Leaflet reads a string as HTML, and names come from people: pass text as an element. */
function textElement(text: string, className = "") {
  const element = document.createElement("span");
  element.className = className;
  element.textContent = text;
  return element;
}

function draw(L: Leaflet, container: HTMLElement, lines: MapLine[], language: Language) {
  const words = TEXT[language].map;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const map = L.map(container, {
    attributionControl: false, // the credit is in the text below the map
    scrollWheelZoom: false, // the wheel and one finger scroll the page
    dragging: !window.matchMedia("(pointer: coarse)").matches,
    zoomAnimation: !calm,
    fadeAnimation: !calm,
  });
  const placed = lines.map(({ kind, stops }) => ({ kind, stops: stops.filter(isPlaced) }));
  const all = placed.flatMap(({ stops }) => stops);
  map.fitBounds(L.latLngBounds(all.map(toPoint)), { padding: [36, 36], maxZoom: 16, animate: false });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);

  // Classes instead of Leaflet's color options, so that the colors come from the theme.
  for (const { kind, stops } of placed) {
    const points = stops.map(toPoint);
    L.polyline(points, { className: "stroke-surface", weight: 9, interactive: false }).addTo(map);
    L.polyline(points, {
      className: kind === "ride" ? "stroke-secondary" : "stroke-muted",
      dashArray: kind === "ride" ? undefined : "1 9",
      weight: 5,
      interactive: false,
    }).addTo(map);
  }

  const mark = (stop: MapStop, className: string, radius: number) =>
    L.circleMarker(toPoint(stop), { className: `${className} fill-surface`, radius, weight: 4, fillOpacity: 1 })
      .bindTooltip(textElement(stopNameIn(language, stop)), { direction: "bottom", offset: [0, 8] })
      .addTo(map);
  for (const { stops } of placed) for (const stop of stops) mark(stop, "stroke-secondary", 5);
  // Where one line ends and the next begins, you change.
  for (const [index, { stops }] of lines.entries()) {
    const changes = [index > 0 && stops[0], index < lines.length - 1 && stops.at(-1)];
    for (const stop of changes) if (stop && isPlaced(stop)) mark(stop, "stroke-accent", 7);
  }

  const label = (stop: MapStop, text: string) => {
    mark(stop, "stroke-primary", 7);
    const html = textElement(text, "map-label");
    L.marker(toPoint(stop), {
      icon: L.divIcon({ html, className: "", iconSize: [0, 0] }),
      interactive: false,
      keyboard: false,
    }).addTo(map);
  };
  const first = lines[0]?.stops[0];
  const last = lines.at(-1)?.stops.at(-1);
  if (first && last && first.id === last.id) {
    if (isPlaced(first)) label(first, all.length > 1 ? words.startAndEnd : words.start);
  } else {
    if (last && isPlaced(last)) label(last, words.end);
    if (first && isPlaced(first)) label(first, words.start);
  }
  return map;
}

/** Everything the map shows is also in the list of stops next to it. */
export function StopMap({ label, lines }: { label: string; lines: MapLine[] }) {
  const container = useRef<HTMLDivElement>(null);
  const language = useLanguage();
  const { map: words } = TEXT[language];
  const [failed, setFailed] = useState(false);
  const stops = lines.flatMap((line) => line.stops);
  const missing = new Set(stops.filter((stop) => !isPlaced(stop)).map((stop) => stop.id)).size;
  const hasMap = stops.some(isPlaced);
  // As text, so that the map is only drawn again when the stops really change.
  const content = JSON.stringify(lines);

  useEffect(() => {
    if (!hasMap) return;
    let map: ReturnType<typeof draw> | undefined;
    let closed = false;
    // Loaded here because Leaflet needs a browser, and most pages have no map.
    // An import of the styles at the top would load them on every page with a link to a map.
    Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")])
      .then(([module]) => {
        if (!closed) map = draw(module.default, container.current!, JSON.parse(content) as MapLine[], language);
      })
      .catch(() => {
        if (!closed) setFailed(true);
      });
    return () => {
      closed = true;
      map?.remove();
    };
  }, [content, hasMap, language]);

  if (!hasMap) return <p className="text-muted">{words.unknown}</p>;
  if (failed) return <p className="text-muted">{words.failed}</p>;
  return (
    <div className="space-y-2">
      {/* isolate: Leaflet's layers must not cover the menu or an open list. */}
      <div
        ref={container}
        role="region"
        aria-label={label}
        className="isolate h-72 rounded-xl border border-border bg-background sm:h-96"
      />
      <p className="text-sm text-muted">
        <span className="hidden pointer-coarse:inline">{words.twoFingers}</span>
        {words.straight}
        {lines.some(({ kind }) => kind === "walk") && words.walks}
        {missing > 0 && words.missing(missing)}{" "}
        {words.credit}{" "}
        <a href="https://www.openstreetmap.org/copyright" className="underline hover:text-primary">
          {TEXT[language].site.osmContributors}
        </a>
      </p>
    </div>
  );
}
