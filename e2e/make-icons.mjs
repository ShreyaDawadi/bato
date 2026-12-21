/**
 * Draws the PNG icons and the link preview image from frontend/src/app/icon.svg.
 * Run "npm run icons" in e2e/ after changing the logo (it needs a browser, like the tests).
 */
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const path = (file) => fileURLToPath(new URL(`../frontend/${file}`, import.meta.url));
const logo = await readFile(path("src/app/icon.svg"), "utf8");
// Phones cut their own shape out of the icon, so these have no round corners.
const square = logo.replace('rx="16" ', "");
const font = async (name) =>
  `data:font/woff2;base64,${await readFile(path(`node_modules/@fontsource-variable/${name}`), "base64")}`;

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || undefined });
const page = await browser.newPage();

async function draw(file, width, height, html) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>body { margin: 0 } svg { display: block; width: 100% }</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path(file), omitBackground: true });
}

await mkdir(path("public/icons"), { recursive: true });
await draw("public/icons/icon-192.png", 192, 192, logo);
await draw("public/icons/icon-512.png", 512, 512, logo);
await draw("src/app/apple-icon.png", 180, 180, square);
// Android may cut off everything outside the middle 80 %.
await draw(
  "public/icons/icon-maskable-512.png", 512, 512,
  `<div style="background:#CDB8F2;height:512px;display:grid;place-items:center"><div style="width:410px">${square}</div></div>`,
);
await draw(
  "src/app/opengraph-image.png", 1200, 630,
  `<style>
     @font-face { font-family: Heading; font-weight: 200 800; src: url(${await font("plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2")}) }
     @font-face { font-family: Nepali; font-weight: 100 900; src: url(${await font("noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2")}) }
     main { box-sizing: border-box; height: 630px; padding: 90px; background: #fbf6ea; color: #261f33;
            display: flex; flex-direction: column; justify-content: space-between; border-bottom: 24px solid #cdb8f2 }
     header { display: flex; align-items: center; gap: 36px; font: 700 92px Heading; color: #3b2a5c }
     header div { width: 150px } small { font: 500 64px Nepali; color: #5f566e }
     h1 { margin: 0; font: 700 76px/1.15 Heading; letter-spacing: -0.02em }
   </style>
   <main><header><div>${logo}</div>Bato <small>बाटो</small></header><h1>Your smarter way<br>around Kathmandu.</h1></main>`,
);
await browser.close();
