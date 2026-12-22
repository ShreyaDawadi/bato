# Design system

The colors, fonts and shared styles are in `frontend/src/app/globals.css`, the
shared components in `frontend/src/components/ui`.

## Logo

A road from an orange bus stop to a location pin: "from here to there".

- `frontend/src/app/icon.svg` is the original. `BatoLogo.tsx` is the same drawing
  with the colors of the theme, for the header. Change both together.
- The PNG icons and the link preview image are drawn from it: `cd e2e && npm run icons`.
- Write the name as **Bato**, or बाटो in Nepali.

## Colors

| Name | Use |
|---|---|
| `brand`, `brand-strong` (pastel purple) | Main buttons and the logo, with `primary-deep` text. Too light for text |
| `primary`, `primary-deep` (deep purple) | Links, the name in the header, start and end of a journey |
| `background`, `surface` (ivory) | The page, and the cards on it |
| `lilac` | Selected or pointed at, friendly messages |
| `accent` (orange) | Small marks only: the current page, a change of bus. Too light for text |
| `text`, `muted` | Text, and text that matters less |
| `border` | Edges of cards and lines, for decoration |
| `control` | Edges of form fields, dark enough to see where to type |
| `success`, `warning`, `error` | Dots, edges and tints. Message text stays in `text` |

Use the names (`bg-brand`), never a color code. Color never says something
alone: a badge has a word, an error has a sentence.

## Dark colors

Every color name has a dark value in `globals.css`. They follow the device
(`prefers-color-scheme`), unless someone picks Light or Dark under "Colors" in the
footer (`ThemeChoice.tsx`, kept in this browser only). The dark values are written
twice, once for the device and once for the choice: change both together. A saved
choice is applied by `ThemeScript` before the page is drawn, so it never flashes.
Maps keep the light pictures of OpenStreetMap.

## Shared styles

| Class | Use |
|---|---|
| `page-title` | The one `h1` of a page |
| `section-title` | An `h2` |
| `card` | An ivory box with one thing in it |
| `link` | A link, or a button that looks like one |

Components: `Button` (`primary` once per form, `quiet` for the rest), `TextField`,
`Field` with `controlStyle` for other controls, `Combobox`, `Notice`,
`VerificationBadge`, `TrustNotice`, `StopName`.

## Offline and installing

Bato can be added to a phone's home screen and opens in its own window
(`app/manifest.ts`). The service worker `public/sw.js` keeps the pages, and the
answers for journeys, saved journeys and routes, so they work without a connection.
An answer from the device says how old it is ("Offline copy from …"). Pages with a
login form or a private link, and anything about logging in, are never kept; logging
out deletes the kept answers. The service worker only runs in a built website, not in
`npm run dev`.

## English and Nepali

Every page except admin is in both languages. English pages keep their plain
addresses (`/routes`); Nepali pages are the same address under `/ne` (`/ne/routes`).
`frontend/src/proxy.ts` sends plain addresses to `app/[lang]` as English, and an
old `/en/...` address to the plain one. The footer links to the same page in the
other language.

- All words are in `frontend/src/i18n/en.ts` and `ne.ts`. TypeScript refuses `ne.ts`
  when an entry is missing. Admin pages keep their English words in their own files.
- Client components use `useText()`; server components and metadata use
  `await serverText()` (`i18n/server.ts`).
- Write links with `Link` and `useRouter` from `@/i18n/navigation`, never from Next.js
  directly: they keep the language of the page.
- On Nepali pages, stop and vehicle names show the Nepali name first (`useNames()`,
  `StopName`), and numbers and dates use Devanagari digits and Nepali month names.
  `ne.ts` writes them by hand: some browsers lack Nepali data for `Intl` and would
  write 0–9 or English months. Dates are in the Gregorian calendar, not Bikram Sambat.
- A sentence with a link in the middle is `{ before, link, after }` in the dictionary,
  shown with `LinkedText`, because the word order differs between the languages.
- The Nepali text has not been read by a native speaker yet.

## Account dashboard

`/account` holds the account, the preferences (language of emails, longest walk),
the places and links to saved journeys and suggestions. Preferences are saved as
soon as a choice changes. The longest walk is also kept in the browser
(`lib/walkPreference.ts`), so that a search uses it before the login is checked and
without a connection; results say when it is shorter than 500 m.

## Maps

`StopMap` draws rides and walks on OpenStreetMap with Leaflet. Everything it shows must
also be in the text next to it: the map cannot be used with a screen reader. The credit
below the map has to stay. Give Leaflet names as elements, never as strings: it reads
strings as HTML.

## Rules

- Everything to tap is at least 44 px high (`min-h-11`). Links inside a sentence
  are the exception.
- The ring around the focused element comes from `globals.css`. Do not remove it
  or add another.
- Pages work at 320 px wide without scrolling sideways.
- Text in the other language than the page gets its own `lang`, so it has the right
  font and line height.
- Short sentences and everyday words. An error says what to do next.

`e2e/tests/accessibility.spec.ts` checks contrast, names and tap sizes on every
page. Add new pages to its lists.
