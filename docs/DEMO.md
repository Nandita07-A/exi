# URBINIX 2.0 — 7-minute demo script

**Setup before judges arrive**

```bash
cd backend && PORT=8000 ../.venv/bin/python app.py   # keep this terminal visible
```

Open `http://localhost:8000` in one browser window; keep a second tab on `/login` for role switching.
Sign in as **admin@uribinix.in / Admin@123**. Have `docs/fixtures/sample-pothole.jpg` ready to upload
if the judges do not bring their own pothole photo.

Two rules while presenting:

1. Name the data mode. Say *"complaints and fleets are seeded demonstration data; this label stays on
   screen"* rather than implying a live municipal feed.
2. Never say "our AI model" when the engine badge says `opencv-heuristic`. Say *"real CV inference today,
   trained YOLO drop-in tomorrow"* and show the engine dialog if asked.

---

## 0:00 — Landing page (30 s)

- Headline, city coverage strip, and the **live platform metrics** pulled from `/api/dashboard`.
- Point at the honesty caption: demo dataset, not a live city feed.
- Click **Enter command centre**.

## 0:30 — Sign in + citizen framing (30 s)

- Sign in as **citizen@uribinix.in / Citizen@123** to show the citizen view first.
- Dashboard: *"This is what a resident sees — their reports, the city advisory feed, and one-tap filing."*
- Click **Report road damage** (RoadTrace).

## 1:00 — RoadTrace: photo → inference → GPS → complaint (2 min)

This is the spine of the demo. Go slowly.

1. Drop the pothole photo on the upload zone (or click **Choose image**).
2. Click **Run road-damage inference**. While it runs (~0.3 s):
   *"Validation rejects non-images and oversized files; the image is normalised and analysed by a real
   OpenCV pipeline — dark-defect segmentation plus a shallow-patch pass, IoU suppression at 0.30."*
3. Detection report appears: boxes drawn on the annotated image, count, max confidence, `processingMs`,
   and the **engine badge**. Open the engine dialog and read the honesty line aloud:
   *"Trained weights not installed; heuristic engine. When `roadtrace_yolov8.pt` is present this same
   endpoint reports `yolov8`."*
4. Scroll to **Location**. The map centres on the detections; click **Use photo GPS** (or click the map
   at the pothole). Ward and address auto-fill; severity is derived from confidence and box count.
5. Click **File complaint**. Note the returned reference (`UBX-…`) and that the annotated evidence is
   attached to the record.

If the demo photo yields fewer boxes than expected, say so plainly: *"heuristic detection is sensitive to
lighting and texture; this is exactly why the YOLO upgrade path matters."* Then upload a second photo.

## 3:00 — The complaint lands everywhere (45 s)

- Navigate to **Complaints**: your new report is at the top, status *Submitted*, evidence thumbnail present.
- Open **City twin** and point at the new orange road-damage marker. Toggle **day / night**, orbit the
  camera, click a landmark. Read the provenance badge: *"landmarks are approximate real coordinates;
  building masses are illustrative."*
- Switch to **2D** to prove the same data renders on Leaflet.

## 3:45 — Staff triage: the accountability loop (1 min 30 s)

- Sign out (avatar menu) → sign in as **admin@uribinix.in / Admin@123**.
- **Admin** shows the open queue, SLA compliance, officer workload and the activity log.
- Open the new complaint from the queue:
  1. **Verify report** — status chip turns blue.
  2. Choose an officer in **Assign officer** → **Assign**.
  3. **Mark in progress**.
  4. **Resolve**, type a resolution note ("Cold-mix patch applied and compacted"), confirm.
- Open the citizen's **Profile → My complaints** (or Notification bell) to show the status notification.
- Return to the complaint detail and show the **audit trail**: every transition timestamped with actor.
- Attempt an illegal move if a judge asks: the API returns `409` and the UI surfaces the message.

## 5:15 — Explore the other modules (1 min 15 s)

- **Smart Bus** — pick a stop (Majestic), show arrivals with ETAs, headway chart, fleet occupancy.
  Say: *"ETAs are schedule-derived, not live GPS; the feed label says so."*
- **Emergency** — raise a request (medical, use my location). Show the nearest unit being dispatched with
  ETA, then advance the lifecycle. Point at the helpline cards.
- **Waste** — fleet fill bars, segregation guidance, a ward's schedule, and a citizen report that also
  creates a linked complaint.
- **Analytics** — switch 30/60/90/180-day ranges, show the SLA gauge, hotspot map, ward scorecard and
  **CSV export**.

## 6:30 — Admin governance + close (30 s)

- **Admin → Users & roles**: role changes, deactivation, creation of an officer account. Note that the
  API rejects self-lockout and logs every action.
- Close on the architecture: *"React + Three.js + Leaflet on the front, Flask with role-based JWT auth,
  eighteen SQL tables with indexes and audit logs, and a detector that tells you exactly what ran."*

---

## Q&A cheat sheet

| Question | Answer |
| --- | --- |
| Is this real Bengaluru data? | Geography (wards, landmarks, roads) is approximate real; civic records are a seeded demo dataset, labelled in UI and API. |
| Is the pothole AI trained? | Today: heuristic OpenCV, real inference. Trained YOLOv8 is a drop-in — see `docs/ROADTRACE_YOLO.md`. |
| Why SQLite? | The sandbox had no MySQL server; `DATABASE_URL` switches to MySQL 8 with the same schema. |
| How is security handled? | scrypt password hashing, JWT expiry, role decorators, ownership checks, upload validation, audit trail. |
| Does it scale? | Stateless API + JWT, indexed queries, instanced 3D meshes, capped pixel ratio; SQLite is the only demo constraint. |
| Can citizens edit others' reports? | No — ownership check returns `403`; staff-only transitions are enforced server-side. |
