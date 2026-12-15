# Tiny Call Sheet

A tiny, zero-build call sheet web app for film shoots — plain HTML, CSS, and JavaScript.

Producers enter the shoot day, scenes, and cast (or paste a plain-text scene list), auto-saved in `localStorage`. Clicking **Generate share link** compresses the sheet into a URL hash (`#s=...`) so anyone on set can open a clean, read-only, chronological call sheet on their phone without signing in.

![Mobile read-only call sheet](screenshots/mobile-call-sheet.png)

## Features
- **Shoot day**: production title, date, location (with one-tap Google Maps link), and general call time.
- **Scenes & cast**: add, edit, or delete rows with native mobile date/time pickers.
- **Chronological call sheet**: cast calls and shooting schedule are automatically sorted in time order (`TBC` items last, ties preserve entry order).
- **Read-only share link (`#s=...`)**: packs and deflate-compresses (`CompressionStream`) the entire sheet into the URL hash — zero backend, zero sign-in, strictly view-only on recipients' phones while only the creator's browser keeps the editable draft.
- **Smart paste**: paste free-form plain text (scenes, cast, date, location, general call) to preview and add/replace rows.
- **Print-ready**: `@media print` stylesheet hides controls and formats cleanly on paper/PDF.
- **Zero dependencies & zero build step**: runs straight from `index.html`; tests use Node's built-in `node:test`.

## Project structure
```text
call-sheet/
├── index.html          # Single-page markup (Editor + Preview/Read-only Sheet)
├── styles.css          # Mobile-first + @media print styles
├── lib.js              # Pure logic: time sorting, storage, URL compression, text parser
├── app.js              # DOM rendering & event wiring
├── server.js           # Optional zero-dependency Node static server for local dev
├── tests/
│   └── lib.test.js     # 10 unit tests using node:test
├── screenshots/
│   └── mobile-call-sheet.png
└── .github/workflows/
    └── deploy.yml      # Runs tests & deploys static site to GitHub Pages
```

## Run locally

### Option 1 — Open directly
Double-click `index.html` in any browser (or use the VS Code **Live Server** extension).

### Option 2 — Local Node server (recommended for testing share links)
Requires Node.js 18+ (no `npm install` needed — zero external packages):
```bash
npm start
# Opens at http://localhost:4173
```

### Run automated tests
```bash
npm test
```

## Deploy (GitHub Pages / Vercel / Netlify)
- **GitHub Pages**: push to a public GitHub repo (`main` branch), then go to **Settings → Pages → Build and deployment → Source: GitHub Actions**. `.github/workflows/deploy.yml` runs `npm test` and publishes `index.html`, `styles.css`, `lib.js`, and `app.js`.
- **Vercel / Netlify**: import the repo with **Framework Preset: Other** (no build command, output directory `.`).

---

## Submission Notes

- **Live link**: `<YOUR_LIVE_URL>`
- **GitHub repository**: `<YOUR_GITHUB_REPO_URL>`
- **AI tools used & one thing fixed by hand**:
  - Used **Antigravity** (AI coding assistant) to plan the architecture, scaffold the plain HTML/CSS/JS modules, write the `CompressionStream` URL-hash encoder/decoder, and generate unit tests (`node:test`).
  - **Fixed by hand / during testing**:
    1. Switched away from an initial Vite + React setup to zero-build plain HTML/CSS/JS so the app stays tiny and opens directly without a bundler.
    2. In `parseSceneList` (`lib.js`), lines formatted as `Arjun Menon (Leo) 7:15am` without a `Cast:` prefix were initially classified as scenes; fixed the cast-detection rule (`/^[^\d()]+\([^()]+\)/`) so `Name (Character) <time>` lines parse as cast members.
    3. Updated `server.js` to bind dual-stack (`::` / `0.0.0.0`) instead of `127.0.0.1` only so `localhost` resolves immediately over IPv6 and IPv4 on Windows.
- **What was cut, and what I'd do next**:
  - *Cut*: user accounts/backend database, multi-day shoot schedules, crew department grids, weather/nearest-hospital widgets, and server-side PDF generation (browser print handles PDF cleanly).
  - *Next*: optional QR code on the share box for quick on-set scanning, drag-to-reorder for untimed scenes, and an optional LLM endpoint fallback for messy email/PDF call-sheet pastes.
- **Hours taken**: ~2.5 hours.
