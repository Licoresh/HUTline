# HUTline (academic prototype)

Help, Updates & Tracking for water service in Iligan City. Mobile-first PWA-style web app (React + Vite + TypeScript) with a real MapLibre GIS location picker, polygon-based barangay detection, five-second video evidence, and **HUTTIE**, a source-grounded assistant. All notices, schedules and statuses are **sample data**; it is not an official ICWS service.

```powershell
npm install
npm run dev        # http://localhost:5173 (desktop shows a phone/tablet preview frame)
npm test           # unit tests for geo validation, GPS helpers, HUTTIE grounding, and video rules
npm run build
```

## Deploy to Netlify

This is a static Vite app. Connect the repository in Netlify; the root `netlify.toml` runs `npm run build` and publishes `dist`. It uses Node 22 and includes a redirect for client-side routes. No backend or environment variables are required for the sample-data prototype.

The optional local speech service in `speech/` is not hosted by this static deployment. HUTTIE falls back to browser speech; server-based transcription and voice output need a separately hosted speech API and corresponding endpoint configuration.

## Structure
- `src/styles/tokens.css` – the only place colors, spacing, radii, type, motion, layers are defined.
- `src/components/` – AppShell, Screen, PageHeader, HUTDock, buttons, fields, sheets, WaterPulse/Waterline/WaterWindow, chat, GIS picker, evidence (camera, preview, trim).
- `src/geo/` – boundary loader, `validateLocation` (Turf point-in-polygon, longitude first), GPS helpers, map style.
- `src/lib/chat.ts` – deterministic, multilingual (en/fil/ceb) intent engine over the shared sample data.
- `src/lib/video.ts` – recorder format detection, validation, IndexedDB evidence store, trim, demo camera.
- `scripts/` – `prepare_data.py` (boundaries), `make_sample_videos.py` (sample clips).

## GIS data
| Layer | Source | Quality |
|---|---|---|
| City outline | OpenStreetMap relation 3818838 (ref = PSGC 1030900000), ODbL | Full detail. Includes municipal waters. |
| 44 barangays | CCC_FINAL `community-reporting-system/app/assets/iligan-barangays.json` (updated 2026-11-27, PSGC adm4 codes). The earlier 2023 PSGC file (philippines-json-maps, MIT) is kept as `data-src/ccc-barangays.prev-2026-11-26.json`. | 3,268 vertices in total, no overlaps; tighter than the earlier file in urban barangays (for example Tibanga 0.66 km² instead of 0.87). Mapped boundaries, not a certified survey. |

- A point counts as inside Iligan if it is within the city outline or any barangay polygon. Within 25 m of an edge the resident confirms the barangay; points on water/gaps are "not matched" and never assigned to the nearest barangay.
- Map performance: dark restyled OpenFreeMap basemap with clutter layers removed, solid (not dashed) boundary lines, simplified GeoJSON sources, capped pixel ratio, no fade animation, cached bounding boxes. Measured ~5 ms/frame during scripted pan/zoom on a desktop browser (not a low-end phone).
- Production must repeat validation on a backend.

## Video evidence
Five-second target (±0.5 s), 1 Mbps, 8 MB cap (`VITE_MAX_VIDEO_MB`). Camera is requested only on *Record video*, audio is off, tracks are stopped on leave/hide. Uploads longer than 5 s are trimmed by real-time re-recording. Blobs live in IndexedDB keyed by report reference; sample clips are static files in `public/sample-videos/` (animated illustrations, labelled as samples). No server exists: "private to authorized users" is simulated by the sign-in gate.

## Not verified
Live camera capture on real devices (the dev browser blocks the camera; recording was verified through the demo-camera path, which uses the same MediaRecorder code), iOS Safari, Android APK/Capacitor packaging, screen readers, and a real keyboard-open layout.

## Admin site

Open `/admin` (the "Open admin" button in the preview bar links to it). Light mode only.

- Pages: Dashboard (counts from the reports and notices), Reports (search, filters, sort, detail, status updates with a timeline note), Notices (publish, edit, end, delete), Schedules (per-barangay supply windows and water-truck trips, copy from another barangay, back to sample), Residents, Activity (what was changed here), Settings (session, CSV export, reset).
- Layouts: sidebar on desktop, icon rail on tablet, top bar and bottom tabs on phones.
- Data: there is no server yet. The admin site reads and writes the same browser storage the resident app uses (`hutline.v1` for reports, `hutline.admin.v1` for notices and admin changes). A status change here is what the resident sees on their next load; a notice or schedule saved here shows in the resident app after a reload. Reports can be closed as not valid, but only after a field check.
- Access: a prototype. The sign-in screen lets anyone in (the name and password are optional and not checked), because there is no account server yet. Replace it with real server-side admin accounts and roles before launch.
- The resident app link in the admin opens `/?view=device`, which always shows the phone and tablet preview.
