# URBINIX 2.0 — Smart City Command Platform

**Team Code of Duty** · Bengaluru · React + Flask + MySQL · built for a national hackathon.

URBINIX is an integrated civic operations platform for a city authority. It gives citizens a
single place to report road damage, waste and safety issues, and gives the municipal command
centre one operational picture: a complaint register with audit trails, a 3D city twin, computer-vision
road inspection, transit visibility, emergency dispatch and waste logistics — all on one API.

> **Honesty first.** Everything in this repository distinguishes *observed* data from *simulated*
> demo data. The city twin labels procedural geometry as illustrative, transit ETAs are derived from
> published headways (not live GPS), and RoadTrace reports the inference engine it actually ran.
> There is no fabricated "AI confidence" anywhere: detection numbers come from real OpenCV
> inference on the uploaded image, and YOLO is a drop-in upgrade path (see
> [`docs/ROADTRACE_YOLO.md`](docs/ROADTRACE_YOLO.md)).

---

## 1. What is in the box

| Area | Interface | Route |
| --- | --- | --- |
| Public | Landing page with live platform metrics | `/` |
| Auth | Sign in / citizen registration | `/login`, `/register` |
| Citizen | Personal dashboard: my reports, city advisories, quick actions | `/dashboard` |
| Command | City command dashboard: KPIs, trend, ward pressure, infrastructure | `/dashboard` (staff view) |
| Twin | Interactive 3D digital twin with 2D fallback | `/city-twin` |
| AI | RoadTrace — pothole detection → GPS → complaint | `/roadtrace` |
| Civic | Complaint management: filters, map, CSV export, detail + audit trail | `/complaints`, `/complaints/:id` |
| Transit | Smart Bus: routes, stops, arrivals, fleet load, headways | `/bus` |
| Safety | Emergency response: units, dispatch, request lifecycle | `/emergency` |
| Sanitation | Waste intelligence: fleet fill, segregation guide, schedules, reports | `/waste` |
| Insight | Analytics & reports: trends, SLA, hotspots, ward scorecards | `/analytics` |
| Admin | Admin command: triage queue, staff workload, activity log | `/admin` |
| Admin | Users & roles: create accounts, change roles, revoke access | `/admin/users` |
| Account | Profile, password, notification preferences, API health | `/profile` |

The same build serves both roles: citizens see their own reports and filing tools, staff see the
command surfaces. Access is enforced by the API, not just by hiding navigation.

---

## 2. Stack

| Layer | Choice |
| --- | --- |
| UI | React 18, Vite 5, TypeScript (strict), Tailwind CSS 3, Lucide icons |
| Charts | Recharts 2 |
| 3D | Three.js via React Three Fiber 8 + Drei 9 (procedural city, orbit/zoom/pan, day-night) |
| Maps | Leaflet 1.9 + React-Leaflet 4, OpenStreetMap / CARTO dark tiles |
| API | Python 3.11, Flask 3.1, Flask-SQLAlchemy, PyJWT, Flask-CORS |
| AI | OpenCV (real inference) with an integration-ready Ultralytics YOLO loader |
| DB | MySQL 8 via PyMySQL in production; SQLite fallback for laptop demos |
| Files | Pillow-validated uploads, served from `/uploads` |

No CDN is required at runtime except map tiles and the optional Inter webfont; both degrade gracefully.

---

## 3. Quick start

### 3.1 One-command demo (single port, recommended for judges)

```bash
# from the repository root
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt

cd frontend && npm install && npm run build && cd ..

cd backend && PORT=8000 ../.venv/bin/python app.py
```

Open **http://localhost:8000**. Flask serves the built SPA and the API from the same origin, so
there is no CORS or proxy setup. The database is created and seeded automatically on first boot.

### 3.2 Development (two servers, hot reload)

```bash
# terminal 1 — API on :5000
cd backend && ../.venv/bin/python app.py

# terminal 2 — Vite on :5173, /api and /uploads proxied to :5000
cd frontend && npm run dev
```

### 3.3 Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@uribinix.in` | `Admin@123` |
| Officer | `officer@uribinix.in` | `Officer@123` |
| Citizen | `citizen@uribinix.in` | `Citizen@123` |

Registration creates citizen accounts. Staff accounts are created by an administrator in
**Admin → Users & roles**. Change the demo passwords before any real deployment.

---

## 4. The 7-minute demo

A timed script with exact clicks and talking points is in [`docs/DEMO.md`](docs/DEMO.md).
The spine of the story:

1. **Citizen** uploads a pothole photo in RoadTrace → real inference returns boxes + confidence →
   GPS is picked from the map → "File complaint" creates a complaint linked to the detection and image.
2. The complaint appears immediately in **Complaints**, on the **3D twin** as a road-issue marker,
   and in the **Admin** triage queue.
3. **Admin** verifies → assigns an officer → officer marks in progress → **Resolved** with a
   resolution note. Every transition is written to the complaint timeline and `activity_logs`;
   the citizen receives a notification.
4. **Judges explore**: bus headways and arrivals, emergency dispatch, waste fleet fill and reporting,
   analytics with ward scorecards and CSV export, and the twin's day/night toggle.

---

## 5. Architecture

```
backend/
  app.py                 app factory, health/meta, uploads, SPA fallback, CLI seed
  config.py              env-driven config, SQLite fallback, upload limits
  extensions.py          db, cors, jwt helpers
  models.py              all 18 tables, relationships, indexes, to_dict() serialisers
  security.py            JWT issue/verify, @auth_required/@roles_required, validation, audit log
  blueprints/            auth, complaints, roadtrace, dashboard, notifications,
                         transit, emergency, waste, analytics, admin, city
  services/
    detector.py          RoadTrace inference (OpenCV engine + YOLO loader)
    metrics.py           aggregation helpers shared by dashboard/analytics/admin
    seed.py              deterministic demo dataset (idempotent; refuses to duplicate)
  data/bengaluru.py      curated geography: wards, landmarks, roads, parks, bus network,
                         emergency units, waste fleet, departments, SLA policy
frontend/src/
  lib/                   typed API client, auth context, hooks, formatters, types
  components/            design system (panel, modal, drawer, tabs, charts, map)
    city/CityTwin.tsx    procedural 3D twin (R3F)
  pages/                 the 14 interfaces listed above
```

Conventions: every endpoint returns JSON with explicit provenance where data is simulated;
errors use `{ error, message, status, details? }`; list endpoints return `{ items, total, page, limit }`.

---

## 6. Database

MySQL is the production target; SQLite is used automatically when `DATABASE_URL` is empty.

| Table | Purpose | Key relationships / indexes |
| --- | --- | --- |
| `roles` | role catalogue + description | unique `name` |
| `users` | citizens, officers, admins | FK `role_id`, indexed `email` (unique), `ward_id`, `is_active` |
| `wards` | 16 Bengaluru wards with population/zone/centroid | unique `code`, indexed `name` |
| `geographic_locations` (`locations`) | landmarks/parks with coordinates + provenance | indexed `kind`, `ward` |
| `civic_complaints` | the civic register | FK user, ward, assignee, department; image + detection FKs; indexed `status`, `category`, `severity`, `ward`, `created_at`; `ref` unique |
| `uploaded_images` | validated uploads (sha256, size, dimensions, MIME) | FK `uploaded_by`, `complaint_id` |
| `pothole_detections` | RoadTrace runs: counts, confidence, boxes JSON, engine, timings | FK image, user, complaint; indexed `created_at` |
| `bus_routes` | 8 BMTC demo corridors with polyline path JSON | unique `code` |
| `bus_stops` | 18 stops | indexed `name`, `ward` |
| `bus_stop_routes` | many-to-many stop↔route service map | composite PK |
| `bus_vehicles` | fleet positions and occupancy (simulated feed) | FK `route_id` |
| `emergency_units` | 10 units (ambulance/fire/police/disaster) | indexed `kind`, `status` |
| `emergency_requests` | dispatch lifecycle | FK user, unit; indexed `status`, `created_at` |
| `waste_vehicles` | 8 collection vehicles, fill %, ward | indexed `ward`, `status` |
| `waste_reports` | citizen waste reports (optionally linked to a complaint) | FK user, complaint; indexed `status`, `ward` |
| `waste_schedules` | weekly ward collection windows | indexed `ward`, `day_of_week` |
| `notifications` | per-user feed with level and deep link | FK user; indexed `is_read`, `created_at` |
| `activity_logs` | append-only audit trail (actor, action, entity, IP) | indexed `action`, `created_at` |

Validation lives in the API (types, bounds, enums, transition rules) and in SQLAlchemy column
constraints. Status changes are guarded by an explicit transition table — illegal jumps such as
`submitted → resolved` return `409`, and non-staff updates return `403`.

---

## 7. API surface (51 endpoints)

| Group | Endpoints |
| --- | --- |
| Meta | `GET /api/health`, `GET /api/meta` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET/PATCH /api/auth/me`, `POST /api/auth/change-password` |
| Complaints | `GET/POST /api/complaints`, `GET /api/complaints/meta`, `GET/PATCH /api/complaints/:id`, `GET /api/complaints/:id/history`, `GET /api/complaints/nearby` |
| RoadTrace | `GET /api/roadtrace/status`, `POST /api/roadtrace/detect` (multipart), `GET /api/roadtrace/history`, `GET /api/roadtrace/detections/:id`, `POST /api/roadtrace/detections/:id/complaint` |
| Dashboard | `GET /api/dashboard` |
| Twin | `GET /api/city/twin` (per-layer provenance) |
| Transit | `GET /api/transit/routes`, `routes/:id`, `stops`, `network`, `vehicles`, `arrivals?stopId=`, `analytics` |
| Emergency | `GET /api/emergency/summary`, `units`, `requests`, `contacts`; `POST /api/emergency/requests`; `PATCH /api/emergency/requests/:id` |
| Waste | `GET /api/waste/summary`, `vehicles`, `schedules`, `reports`, `by-ward`; `POST /api/waste/reports`; `PATCH /api/waste/reports/:id` |
| Analytics | `GET /api/analytics/overview?days=30|60|90|180`, `GET /api/analytics/export.csv` |
| Admin | `GET /api/admin/stats`, `GET /api/admin/activity`, `GET/POST /api/admin/users`, `GET /api/admin/roles`, `PATCH /api/admin/users/:id` |
| Notifications | `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all` |

---

## 8. RoadTrace (AI pothole detection)

**What runs today.** A real, deterministic computer-vision pipeline (`backend/services/detector.py`):

1. Upload validation (MIME sniffing, Pillow decode, 8 MB cap, min dimensions).
2. Normalisation to 1000 px long edge; median-blur prefilter to suppress asphalt speckle.
3. Pass A — dark-defect segmentation: local contrast, solidity, extent, area and aspect filters.
4. Pass B — patch detection for shallow depressions: texture ratio and brightness delta.
5. Intersection-over-union NMS (0.30), max 6 boxes, 0.45 confidence floor.
6. Annotated JPEG written next to the original; detections persisted with engine name and timings.

The endpoint reports `engine`, `isTrainedModel`, `threshold` and `processingMs`, so no caller can
mistake heuristics for a trained detector. On the demo fixture set it returns 1–2 boxes at
51–314 ms per image.

**Integrating trained YOLO weights.** Drop `roadtrace_yolov8.pt` into
`backend/uploads/models/` (or set `ROADTRACE_YOLO_WEIGHTS`), install `ultralytics`, and the loader
picks it up automatically — response contract unchanged, `engine` becomes `yolov8`. Full steps and
a verification checklist: [`docs/ROADTRACE_YOLO.md`](docs/ROADTRACE_YOLO.md).

---

## 9. The 3D digital twin

- 2,500+ procedural building masses, landmark meshes (Vidhana Soudha, Cubbon Park, Chinnaswamy
  Stadium, Bengaluru Palace, metro corridors), arterial road ribbons and intersections, parks.
- Layers: complaint markers, bus routes and stops, emergency units, waste vehicles, hotspots.
- Controls: orbit, zoom, pan, reset; building hover/click with a detail card; day/night toggle;
  a 2D map switch that reuses the same data on Leaflet.
- Performance: instanced meshes, capped device pixel ratio, reduced building count on small
  screens, and no post-processing — it runs on integrated laptop GPUs and mid-range Android.

**Provenance is explicit.** `GET /api/city/twin` ships a `provenance` block and the interface shows
a persistent badge: ward/landmark coordinates are approximate real WGS-84 positions, while building
footprints are *illustrative procedural massing*, not surveyed geometry. We do not claim the model is
an accurate twin of Bengaluru.

---

## 10. Security

- Passwords hashed with Werkzeug **scrypt**; never returned by any serializer.
- JWT (HS256) with expiry, issued on login/registration; bearer auth on every protected endpoint.
- Role-based decorators (`@auth_required`, `@roles_required('admin')`) plus per-object ownership
  checks (a citizen can only edit their own report).
- Server-side validation on every write: enums, numeric bounds, string lengths, transition rules.
- Upload validation: extension + MIME + Pillow decode + size cap; randomised filenames; images
  served read-only from a dedicated directory.
- Environment-driven secrets; `.env` is git-ignored and `.env.example` contains no real values.
- Audit trail: logins, complaint transitions, assignments, dispatches, waste updates, user
  administration — each with actor, IP and timestamp.
- CORS restricted by configuration; SPA fallback only serves known static files.

---

## 11. Verification performed

```bash
# frontend typecheck + production build (strict TS)
cd frontend && npm run build

# API smoke matrix (Node fetch against a running server)
node scripts/smoke.mjs        # 30 checks: auth, RBAC, transitions, dispatch, waste, analytics, CSV
```

The checked-in smoke script covers: citizen/staff/admin permission boundaries, illegal status
transitions (409), profile and password changes, emergency dispatch and progression, waste report →
complaint linkage, arrivals, analytics and CSV export. Detection was additionally exercised on four
real pothole photographs (1–2 boxes each) and a fresh synthetic road image (1 box, 0.91 confidence).

---

## 12. Deliberate limitations

- Municipal data is a **seeded demonstration dataset** (168 complaints, 42 waste reports, 18 emergency
  requests, 8 bus routes). It is labelled as such in the UI and API.
- Bus ETAs come from headways, not vehicle telemetry; the fleet feed is synthetic and says so.
- The 3D city is procedural massing, not a surveyed model.
- RoadTrace's default engine is heuristic CV, not a trained network. Trained weights are an
  optional drop-in; no accuracy claim is made until they are installed.
- SQLite is used in the sandbox because no MySQL server was available; set `DATABASE_URL` for MySQL.

---

## 13. Environment variables

See [`.env.example`](.env.example). Important keys: `SECRET_KEY`, `DATABASE_URL`, `JWT_EXPIRES_HOURS`,
`MAX_UPLOAD_MB`, `UPLOAD_DIR`, `ROADTRACE_YOLO_WEIGHTS`, `ROADTRACE_CONFIDENCE`, `AUTO_SEED`,
`CORS_ORIGINS`. Never commit a filled `.env`.

---

## 14. Team

**Code of Duty** — interface design, civic data modelling, Flask API, computer vision, 3D visualisation.

Built as a hackathon prototype with production-shaped seams: real auth, real audit trails, real
inference, real SQL schema, and honest labels wherever the data is simulated.
