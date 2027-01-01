# dji-mission-planner

English | **[Português](README.pt.md)**

> Browser-based drone mission planner for DJI Pilot 2: photogrammetry, LiDAR and magnetic surveys over an area, corridors, faces, orbits and inspection points, with terrain following, exclusion zones, a split into battery-sized flights and KML / DJI WPML (KMZ) export.

> [!WARNING]
> **Disclaimer.** Software provided as is, without warranty (GPL-3.0). The remote pilot is solely responsible for the operation; check every mission in DJI Pilot 2 before flying. Some modes have not yet been flight-tested: see the [compatibility matrix](docs/VALIDACAO.md#5-matriz-de-compatibilidade-a-preencher). The app shows the full disclaimer the first time it is opened.

[![React](https://img.shields.io/badge/React-19-20232a.svg?logo=react&logoColor=61dafb)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?logo=vite&logoColor=ffd62e)](https://vitejs.dev)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900.svg?logo=leaflet&logoColor=white)](https://leafletjs.com)
[![Turf.js](https://img.shields.io/badge/Turf.js-7-35495d.svg)](https://turfjs.org)
[![three.js](https://img.shields.io/badge/three.js-r187-000000.svg?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Target](https://img.shields.io/badge/Target-DJI_Pilot_2-1f6feb.svg)](https://enterprise.dji.com)
[![WPML](https://img.shields.io/badge/Format-WPML_%2B_KML-1f6feb.svg)](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html)
[![UI](https://img.shields.io/badge/UI-PT_%7C_EN-informational.svg)](#features)
[![Data](https://img.shields.io/badge/Elevation-Terrarium_%7C_DGT_LiDAR-8a63d2.svg)](#data-sources)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/PedroMMGoncalves/dji-mission-planner?logo=github&label=Release)](https://github.com/PedroMMGoncalves/dji-mission-planner/releases)
[![DOI](https://zenodo.org/badge/1332291768.svg)](https://doi.org/10.5281/zenodo.22238440)
[![CI](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml)
[![deploy](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml)
[![Live](https://img.shields.io/website?url=https%3A%2F%2Fpedrommgoncalves.github.io%2Fdji-mission-planner%2F&label=GitHub%20Pages&logo=github&up_message=online&down_message=offline)](https://pedrommgoncalves.github.io/dji-mission-planner/)
[![Last commit](https://img.shields.io/github/last-commit/PedroMMGoncalves/dji-mission-planner.svg?logo=github)](https://github.com/PedroMMGoncalves/dji-mission-planner/commits/main)

A web page that plans a drone survey from the outline of the area to the files the controller flies. It runs entirely in the browser: no account, no API key, and no server receives your project. The interface is in Portuguese and English.

**Who it is for.** Anyone who plans and flies photogrammetry, LiDAR or magnetometer surveys with a DJI aircraft and DJI Pilot 2, always within visual line of sight: a survey too large for one battery is split into blocks, each flown from a base with the aircraft in view.

**What it does not do.** Airspace authorisation, UAS-zone licensing and the flight itself are outside the app. Always check the imported mission in DJI Pilot 2 before flying.

**Live app:** <https://pedrommgoncalves.github.io/dji-mission-planner/>

![The Area mode: a demo area split into four flights, with a base, an exclusion zone and the metrics](docs/img/overview-en.jpg)

## Contents

[Quick start](#quick-start) - [Features](#features) - [Exports](#exports) - [Limitations and notes](#limitations-and-notes) - [Validation status](#validation-status) - [DJI Pilot 2 notes](#dji-pilot-2-notes) - [Requirements](#requirements) - [Data sources](#data-sources) - [Method](#method) - [Documentation](#documentation) - [Development](#development) - [Deployment](#deployment) - [Contributing](#contributing) - [Third-party code](#third-party-code) - [Citation](#citation) - [License](#license)

---

## Quick start

1. **Open the app** at the live URL (or `npm install && npm run dev` locally) and choose the mission type in the bar on the left: **Area**, **Geophysics**, **Face**, **Orbit**, **Corridor** or **Circular**.
2. **Draw the area** with the bar over the map (polygon, rectangle or square), or import it (KML, KMZ, GeoJSON, zipped Shapefile, WPML mission).
3. **Mark the exclusion zones**, if there are obstacles or places to avoid.
4. **Choose the aircraft, the sensor and the flight parameters**: height or GSD, speed, overlaps or line spacing, line direction.
5. **Check the terrain.** The global one downloads by itself; to fly low, import a local GeoTIFF. **Follow the terrain** is on by default.
6. **Split into flights** if one battery is not enough, and **mark the bases** you will take off from.
7. **Read the preflight**, in the header, and solve the blockers.
8. **Export** the KMZ, print the mission report and take the field checklist.

The **First steps**, over the map, follow this order in every mode and say what is still missing. The full walk-through is in the [user guide](docs/guia/README.md) (Portuguese); the in-app help (“?”, in the header) has a topic index and a search.

---

## Features

### Mission types

| Mode | What it flies |
| --- | --- |
| **Area** | A grid of parallel lines over a polygon, nadir or oblique, with optional crosshatch, nadir pass, Smart Oblique (Zenmuse P1 and M4T, not yet tried on a controller) and LiDAR tie line. Inspection points are an extra layer of this mode |
| **Geophysics** | A magnetic survey with the SENSYS MagDrone R3 on the Matrice 300 RTK or the Matrice 400: survey lines, control lines and a calibration flight. Height and spacing are proposed from the objective and the smallest source of interest |
| **Face** | A vertical serpentine in front of a wall or slope, from a line drawn along its foot, with the clearance checked against a local surface model |
| **Orbit** | Circles at several levels around a target, in photos, several camera pitches or a continuous video spiral |
| **Corridor** | Parallel passes along a centreline: roads, pipelines, watercourses, power lines |
| **Circular** | A grid of overlapping circles over an area, with the camera aimed at each centre (circlegrammetry) |

Aircraft in the catalogue: Mavic 3 Enterprise, Matrice 4T, Matrice 300 RTK (Zenmuse P1, YellowScan Mapper+, MagDrone R3) and Matrice 400 (P1, Zenmuse L3, R3), plus a custom profile.

### 1. The area

- **Draw** a polygon, a rectangle **by one side** (two points and a depth) or **by the centre**, or a square.
- **Exact measures**: while drawing, type the distance and the azimuth of each side, or the coordinates of the vertex in PT-TM06 or WGS84. <kbd>Shift</kbd> gives 45° angles. The perimeter, the area and the distance to the bases stay in view.
- **Snapping** to existing vertices and sides, and to **reference layers**: files (a cadastre, tracks, earlier lines) shown only to look at and to snap to, which never enter the project or the exports.
- **Edit** a vertex by dragging it, with the arrow keys or by typing its coordinates; **move or rotate** the whole area with the zones inside it; **align** the flight lines with one of its sides.
- **Undo and redo** the edits of the area, the zones, the cells and the bases. A change that would put flights already done back to be flown asks first, also in a flight parameter, the split or a template; once confirmed, Ctrl+Z reverts it.
- A **ruler** gives the distance and azimuth between two points.

### 2. Exclusion zones

Draw them as a **polygon**, a **circle** or a **strip** (a power line, a road), or import them from a file. Each one is of a type:

- **No survey**: the lines are split, but the aircraft may fly over it.
- **No overflight**: with terrain following on, the route goes around it at the distance you set, and so does the way between the base and the block. If there is no safe way, the export is blocked and the preflight says why.

An obstacle **outside the area**, or across its outline, is marked where it is: a house between the base and the block, for example. It is always “No overflight”, and it stays in place when the area is moved or rotated.

### 3. Flight parameters and terrain

- GSD, footprint, spacing, trigger interval, LiDAR point density and swath are recomputed at each change; the **Optimal** button finds the orientation with the fewest lines.
- **LiDAR**: type the wanted density and the app proposes the speed and spacing that reach it with the fewest flights. The Zenmuse L3 also has the pulse rate, the **scan pattern** (linear, star-shaped or non-repetitive, each with when to use it) and the photo overlap, with the maximum speed it allows.
- **Terrain following** gives each waypoint its height, from the global model (~30 m) or a local GeoTIFF, such as the DGT LiDAR one (50 cm or 2 m). No mission is exported without terrain under the route.
- The **3D view** and the **elevation profile** show the route over the terrain and where the clearance is smallest.

### 4. Flights and bases

- **Split into flights** by lines, by area, in battery-sized cells, in square tiles or, in Geophysics, in blocks; **Compare splits** says how many batteries each one takes.
- **Bases** are marked on the map or proposed by the app. Each is a take-off zone, and the heights, the VLOS range and the transit are planned for its worst point. Blocks are assigned to a base by hand if needed.
- **Viewsheds** show which part of each block the terrain hides from the pilot, or where it gets in the way of the radio link.
- With the magnetometer and bases marked, the **calibration figure** is a flight of its own, the first of the plan, from the nearest base.
- **LiDAR IMU calibration**: the L3 one is automatic, at the start and end of each flight, and the map and the 3D view show where. The YellowScan Mapper+ one is flown by hand: it is not in the KMZ, and the field checklist describes the figure.

### 5. Preflight and export

- The **preflight**, in the header, lists the **blockers**, which prevent the export (no terrain, a route that enters the ground or a no-overflight zone, a base the battery cannot reach, consecutive waypoints closer than 2 m), the warnings and the notes, with a button that opens the place to solve each one.
- **Airspace**, the shield in the header: a national map (Portugal) with the ANAC zones (aviation, nature, military and NOTAM), the temporary restrictions published by the AAN and the harbour offices. A tap says what applies at that point, what to request, from whom and up to what height, with the request form or platform. In protected areas it says whether the ICNF (or the IFCN, in Madeira) may authorise the flight and for what purposes, and it shows the strip of land counted for each harbour office. The preflight warns about what the mission touches. It is a copy, with its time shown: check ANAC and the NOTAM before flying.
- **Safety actions**: what the aircraft does at the end of the mission and when the signal is lost.
- The export gives one KMZ per flight, grouped by base. All the files are in [Exports](#exports).

### 6. Day of flight

- **Operation of the day**: the flights in order, the next one, the time and distance of each, and which are done.
- **Field checklist**, by phase, with the flight log and one printable sheet per base (coordinates, QR code, flights, batteries).
- **Mission report** for printing, with the map, the parameters and the flights.

The project is saved in the browser and in a `.json` file. The app's modules and the terrain already seen stay in the browser, so a planned mission opens in the field with no network; the base maps do not.

### Keys

| Key | While drawing | Vertex selected | At any time |
| --- | --- | --- | --- |
| <kbd>0–9</kbd> | Distance of the side (m), radius or depth | | |
| <kbd>Tab</kbd> | Switches between distance and azimuth | | |
| <kbd>Enter</kbd> | Places the vertex; with nothing typed, finishes | Goes to its coordinates | |
| <kbd>Shift</kbd> | 45° angles | With the arrows, 10 m | |
| <kbd>Alt</kbd> | Releases the snap | Releases the snap, while dragging | |
| Arrows | | Move it 1 m | On an area handle, move 1 m or rotate 1° |
| <kbd>Backspace</kbd> | Deletes what was typed, then the last vertex | | |
| <kbd>Delete</kbd> | As <kbd>Backspace</kbd> | Removes it | |
| <kbd>Ctrl+Z</kbd> | Removes the last vertex | | Undoes the last edit |
| <kbd>Ctrl+Y</kbd>, <kbd>Ctrl+Shift+Z</kbd> | | | Redoes it |
| <kbd>Esc</kbd> | Cancels | Deselects it | Closes the open drawer or window |

---

## Exports

| Export | Content | Use |
| --- | --- | --- |
| Area KML | The outer ring of the survey polygon alone (no holes: Pilot 2 has no exclusion zones; the button says so); “Export area KML” with the area in one flight, “Area polygon (KML)” under the export arrow otherwise | Defining the area in DJI Pilot 2 and setting the mission up there |
| WPML (KMZ) — Area | `template.kml` + `waylines.wpml`, per-waypoint heights with terrain follow, distance/time/per-waypoint trigger (suspended on links longer than 2.5 line spacings: one action group per contiguous run), `_area[-variants]`, one KMZ per flight `_area[-variants]_A-1` | Direct import in DJI Pilot 2; split areas: all flights (`_voos.zip`), flights by base (`_voos-por-base.zip`, one folder per base) or one flight; with bases the header button — the same as the one at the end of the Summary card — downloads the ZIP by base |
| WPML (KMZ) — Corridor | Passes along a centreline, nadir gimbal, distance or per-waypoint trigger, per-pass terrain following, `_corridor_nN` (`-tf` with terrain) | Roads, pipelines, watercourses, power lines |
| WPML (KMZ) — Circular | Grid of overlapping circles, heading at each centre, fixed oblique gimbal, one photo per point, continuous curved flight, `_circular_nN` (single or per-block ZIP, `-tf` with terrain) | 3D of vegetation, outcrops, quarries, confined sites |
| WPML (KMZ) — Face | Fixed heading and one photo per waypoint, `_face_p1-N` | Faces, slopes, structures |
| WPML (KMZ) — Orbit | Continuous curved flight, heading at the POI, per-level gimbal, `_orbit_nN` (single or per-level ZIP); video spiral with `startRecord`/`stopRecord`, `_orbit-video_nN` | Inspection/3D of isolated targets |
| WPML (KMZ) — Inspection | Individual points with heading/pitch/photo, `_inspect_nN` | Directed inspection |
| Line table (CSV) — magnetometer | `<mission>-linhas.csv`: one row per line with the flight, the KMZ it belongs to, the line of the plan, the type (`line`, `control`, `repeat`, `calibration`, `reciprocal`), the ends of the useful part in WGS84, the bearing, the flown and useful lengths, the mean planned height above ground and the speed, plus the minimum, maximum and requested heights. Exported only with terrain following on | Input for the magnetic processing software |
| GCPs KML | Numbered GCP points | RTK rover / field |
| Bases and blocks KML | Base points with their field sheet, take-off zones and block outlines labelled with the flight | Google Earth, phone, field |
| All blocks (KML, ZIP) | One KML per block (the polygon only, for a Pilot 2 mapping mission), all loose, in flight order: `_kml.zip`, also without bases | Letting Pilot 2 plan each block itself |
| Blocks by base (KML, ZIP) | The same block KMLs in one folder per base, plus `mapa/` with the base, zone and blocks (several features: Google Earth, not Pilot 2): `_kml-por-base.zip` | Letting Pilot 2 plan each block itself, base by base |
| Project JSON | Full planner state; documented by the published [JSON Schema](public/schema/project-v3.schema.json) (`$schema` in the file) | Archive, sharing |
| Mission templates JSON | Named configurations (nothing about the site), from the aircraft card of each mode | Repeating a configuration at another site or on another computer |
| Checklist JSON / print | Field record | Operations log |
| Mission report (print) | Identification, map with the operation and legend, parameters, flights by base (one line per base; the full field sheets on a button below), GCPs, inspection points, safety, preflight, reproducibility, signatures | Field folder / annexes |

## Limitations and notes

### Not flown or not tested yet

- **Exclusion zones and their detours.** No route around a no-overflight zone, inside or outside the area, on the lines or on the way to and from the base, has been flown or opened in Pilot 2.
- **Magnetometer, Matrice 400 and Zenmuse L3.** None has flown a route exported by this app, the separate calibration flight included. The magnetometer KMZ reproduces the structure of a route flown on an M300 RTK in December 2026, planned in another program; the control-line rules follow the processing software but have not been tested on real data; the Matrice 400 payload value with the magnetometer (H30 declared in its place) is an assumption. The P1 and L3 KMZ on the M400 reproduce the values of Pilot 2 routes but have not been imported into a controller.
- **Circular mode and video spiral.** The continuous curved links between circles and between rings are the same mechanism, still to be confirmed on the aircraft. The circular flight-time estimate charges two turns per link and is uncalibrated.
- **M300 payload enums** (P1 `50/1`, Mapper+ `65535/0`): outside DJI's Cloud API product table and not yet confirmed on a controller; the workaround is in the [DJI Pilot 2 notes](#dji-pilot-2-notes).
- **Distance between waypoints.** The route keeps consecutive waypoints more than 2 m apart, because DJI's documentation says the aircraft skips a closer one; no flight has tested it.
- **Touch and screen readers.** The drawing and editing tools have only been tested in a desktop browser, with touch simulated: never on a real tablet or phone, nor with a screen reader.

### What the app cannot control

- **A return in mid-flight** (signal lost, low battery, or the return button) is decided by the aircraft: it goes straight, at the return height, and may pass over a no-overflight zone. The same goes for resuming a mission midway.
- **What you did not mark.** The app only knows the zones you draw or import, and “Propose bases” does not look at them: a base proposed too close to a zone blocks the export until you move it.
- **The real take-off point.** The heights and the detours count from the marked base. Taking off elsewhere, the aircraft goes straight to the first point.
- In the **Face, Orbit, Corridor and Circular** modes the route does not go around zones: a route that crosses a no-overflight zone is blocked. The straight way to and from the base gets a warning when it crosses a zone or passes closer than the requested distance.

### Model limits

- Heights use the WPML `relativeToStartPoint` mode; the reference is the marked home point when it lies on loaded terrain, otherwise the minimum terrain elevation under the route (never the first waypoint). In face mode the standoff is only verified with a local DSM: global tiles lack resolution at face scale.
- The flight time is an estimate (line length, connectors, turn cost, transit); validate it against your aircraft's real endurance. The September 2026 flight logs are the input for the calibration, not yet applied.
- Mosaic and battery cells are clipped to the area. A survey line that falls on the edge of a cell is flown 0.6 m to one side, in one cell only.
- Corridor mapping is nadir only. The strip drawn on the map shows the requested width, not the width actually covered, which is smaller wherever a pass had to be split. The line spacing lands about 0.6% wider than requested, so the real side overlap is marginally below the figure you set (69.8% for a requested 70%).
- With the magnetometer above 10 m/s the preflight warns: the sensor has only been flown at that speed.
- With the magnetometer, the split by “Tiles” and an imported grid leave each flight on its own, with no lines or crossings in common with the others: the level between flights cannot be matched. Split by “Battery” or “Custom blocks”, with control lines, they are linked.
- The elevation-optimisation line Pilot 2 appends to L3 routes is not included.
- GCP placement is a geometric heuristic; it does not model image geometry.
- Planning needs the network (base maps, CAOP, the global DEM); see [Day of flight](#6-day-of-flight) for what works offline.

## Validation status

**Export verified against the WPML specification, against 81 real KMZ written by DJI Pilot 2 and by automated tests; the first real flight (M3E, September 2026) has been flown and the calibration against flight logs is pending.**

Two suites run in CI on every push (`npm test`): `smoke-test.mjs` covers the planning math and the structure of the exported files, and `smoke-test-io.mjs` covers the file boundary — the KML/GeoJSON, WPML and GeoTIFF readers, including malformed input, with a round-trip that exports a mission and imports it back. A third layer, `npm run test:e2e`, drives the production build in headless Chromium the way an operator would — imports a polygon and a synthetic DEM, toggles crosshatch, terrain follow and battery blocks, exports the KMZ — and measures the exported file: ground clearance along the whole route, trigger groups, one KMZ per block. A fourth layer, `npm run test:unit`, holds property-based unit tests (Vitest + fast-check).

Every generated `template.kml` and `waylines.wpml` — a 302-case mode × aircraft × payload matrix, the golden files and each KMZ the E2E exports — is validated against a dictionary built from DJI's WPML documentation (`tests/lib/wpml-conformidade.mjs`). Together, 1,000+ assertions; what they cannot cover is in the manual protocol [docs/QA_MANUAL.md](docs/QA_MANUAL.md), run once per release — the run for the current version is still pending.

The first flight exposed two things no test could: Pilot 2 takes the progress and the time remaining from `wpml:distance` and `wpml:duration`, which the exporter now writes, and a photo-per-waypoint grid stopped at every point, which is why grids now fly through photo points by default. A second flight (M4T, October 2026, distance trigger) took photos only at the waypoints — the strip corners: the interval trigger groups were written with an `actionGroupMode` of `parallel`, which the specification does not define (only `sequence` exists), and had never flown; fixed, **still to be flown — count the photos on the first flight**. The M3E enums flew on a real controller; the M300 values come from real Pilot 2 files, are outside DJI's Cloud API product table and have not been imported on a controller yet; the M4T enums were accepted and flown by a real controller — see the notes below.

**Profile status:** all camera profiles (M3E, M4T wide and thermal, P1) and the Mapper+ use published spec-sheet values. The M4T wide camera (1/1.3", 24 mm eq., 6.72 mm real focal, 4032×3024 in the 12 MP mode the aircraft writes by default) and thermal camera (640×512 VOx, 12 µm, 12 mm focal, DFOV 45°) are confirmed against the EXIF of original photos from the aircraft (firmware 10.00.21.17); the thermal GSD is computed on the physical detector, not on the 1280×1024 super-resolution R-JPEG. For 48 MP wide photos use the custom sensor with 8064 px (GSD halves).

## DJI Pilot 2 notes

The WPML enums shipped are `M3E = 77/66`, `M4T = 99/1/89`, `M300 RTK + P1 = 60/50/1` and `M300 + Mapper+ = 60/65535`. The two M300 payload values were taken from 81 real KMZ exported by DJI Pilot 2 on an M300 RTK (2023-2026), which write `65535/0` for third-party PSDK payloads — not the `65534` of DJI's 2024 documentation — and `50/1` for the P1. Those files also declare the namespace `wpmz/1.0.3`, and the real Matrice 4 files `wpmz/1.0.6`, while we write `1.0.2` — the one in DJI's examples and the only one flown (M3E and M4T). If Pilot 2 rejects an import, the namespace is the first thing to try: in the panel, next to the safety actions, **WPML version** switches both files to `1.0.3` (what Pilot 2 writes on an M300) or `1.0.6` (what it writes on the Matrice 4), stored in the project and the same for every mode. Only the namespace attribute changes — the files keep the `1.0.2` elements — and the preflight notes it while the version is not `1.0.2`; record the result in `docs/VALIDACAO.md` (section 5.3). The M3E enums (`77/66`) were **confirmed in flight** in September 2026 (Pilot 2 9.2.0.26, firmware 02.01.0322); the M4T enums follow DJI's documentation and **were accepted and flown by a real controller in October 2026** — if Pilot 2 rejects an import, adjust the enums in `src/data/drones.js` (or in the UI for the custom profile) against the [DJI Cloud API WPML reference](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html). Heights are relative to the takeoff point: for terrain-following missions mark the home point at the real takeoff location before exporting (without a home point the planner references the minimum terrain under the route, and warns when the relief exceeds 10 m); for faces, take off at the face-foot elevation.

**M300 payloads (known limitation).** DJI's Cloud API product support table lists only the H20/H30 series for the M300 RTK and says third-party payloads are not supported: neither the P1 nor a PSDK payload such as the Mapper+ is in it, so the `50/1` and `65535/0` we write rest only on what Pilot 2 itself writes, and no KMZ of ours with them has been imported on a controller yet (the preflight says so for those two combinations). If Pilot 2 refuses the file or does not recognise the payload, [section 5.4 of the validation protocol](docs/VALIDACAO.md#54-p1-e-mapper-no-m300-enums-fora-da-tabela-do-cloud-api-por-fazer) gives what to try, in order and without touching the code — namespace `1.0.3`, the real mount, then `50/0` or `65534/0` through the custom payload — and, as the fallback for the field day, planning the mission on the controller from the area KML.

The payload mount (`payloadPositionIndex`, DJI's gimbal index) is chosen in the panel when the aircraft has more than one: on the M300 RTK and the custom aircraft, **Payload position** offers lower left (0), lower right (1) and upper (2), left and right as seen looking towards the nose (index 7 is the FPV camera and is never offered). It is stored in the project, shown in the report and checklist next to the aircraft, and written to the payload info and to every camera and gimbal action, in both files (and to the template's `payloadParam`, when the payload names a lens); it **must match the port the payload is really fitted to**, or the actions go to an empty mount. The integrated aircraft (M3E, M4T) always write 0. Which port our P1 and Mapper+ use, and whether Pilot 2 routes the actions of a non-zero index to the right payload, are still to be checked in the field (`docs/VALIDACAO.md`, section 5).

Mission-level safety fields are written from the WPML enumerations and validated on export, so an out-of-range value can never reach the file: `finishAction` (`goHome` / `noAction` / `autoLand` / `gotoFirstWaypoint`), `exitOnRCLost` (`executeLostAction` / `goContinue`) and `executeRCLostAction` (`goBack` / `landing` / `hover`). They default to return-to-home (and, on signal loss, stop and return home); the first three are chosen in the panel (**Safety actions**, the same for every mode, stored in the project), while `rthHeightM` is an exporter override the panel does not expose. `globalRTHHeight` defaults to the higher of 100 m and the mission ceiling plus 20 m, so the return leg never descends into the survey area — **check it against the terrain and obstacles on your site before flying.**

Turn parameters follow the turn mode rather than being fixed: face and inspection missions fly straight legs with a stop at each waypoint (`useStraightLine` 1), while orbits and circular missions use continuous curvature with `useStraightLine` 0, which is what the specification requires for a genuine curved path. Area and corridor grids stop only at strip corners by default and fly through photo points, terrain vertices and pass bends (Pilot 2's "Turns before waypoint. Flies through": continuous curvature with `useStraightLine` 1 and a small turn damping); **Stop at waypoints: At every waypoint** restores a stop at each point.

## Requirements

- A recent browser (Chrome or Edge 111, Firefox 128, Safari 16.4, or newer). No account, no API keys.
- For development: Node.js ≥ 22 and npm.
- Internet access for base maps, CAOP overlays and the global DEM (a local GeoTIFF works as the elevation source once imported).

## Data sources

- **Base maps:** Esri World Imagery / labels / topographic, OpenStreetMap.
- **Geology:** geological maps of Portugal at 1:50 000, 1:200 000, 1:500 000 and 1:1 000 000 and the magnetic anomaly map of southern Portugal, © LNEG, from the public services at `sig.lneg.pt`, as semi-transparent layers for reading the strike of the structures and orienting the lines of a geophysical survey. The 1:50 000 map exists only where a sheet has been published.
- **Flight zones:** ANAC (UAS geographical zones), a dated copy, or the file you download from ANAC and open in the app. Temporary restrictions: the list on the website of the Autoridade Aeronáutica Nacional (AAN), copied every hour. Protected areas: the regulations published in the Diário da República and on the IFCN website, read on 31 December 2026. Harbour offices: notices from the Autoridade Marítima Nacional; approximate areas, from the DGT coastline, the DGRM maritime limits and rivers © OpenStreetMap contributors.
- **Administrative boundaries:** CAOP © Direcção-Geral do Território (CC-BY 4.0) — municipalities bundled as simplified vectors, parishes via the DGT WMS.
- **Global elevation:** Terrarium terrain tiles (Mapzen / AWS Open Data, ~30 m).
- **High-resolution elevation:** [LiDAR survey of mainland Portugal](https://www.dgterritorio.gov.pt/levantamento-lidar-de-portugal-continental-0) © DGT (CC-BY 4.0) — download the DTM GeoTIFF (50 cm or 2 m) for your area from the [CDD portal](https://cdd.dgterritorio.gov.pt/) and import it; only the window covering the survey area is read, so multi-GB files open in seconds.

## Method

```mermaid
flowchart TD
    P["Aircraft + payload + preset<br/>optics, beam, limits, WPML enums"]
    P --> C["Footprint / GSD / spacing<br/>pin-hole model, overlaps"]
    A["Area / baseline / POI<br/>draw, centre point, import"]
    A --> V["Topology validation<br/>turf.kinks + vertex editing"]
    V --> G["Grid engine<br/>scanlines in a rotated frame,<br/>boustrophedon cells, optimal direction"]
    C --> G
    G --> B["Blocks<br/>strips / battery blocks /<br/>mosaic / N×M grid"]
    D["DEM<br/>Terrarium ~30 m (auto) or<br/>DGT LiDAR GeoTIFF 50 cm/2 m"]
    D --> T["Terrain follow<br/>densify + Douglas-Peucker<br/>per-waypoint heights"]
    B --> T
    FC["Face mode<br/>vertical passes,<br/>clearance vs local DSM"]
    OR["Orbits<br/>levels, heading at POI,<br/>trigonometric gimbal"]
    CI["Circular<br/>grid of overlapping circles,<br/>camera at each centre"]
    A --> FC
    A --> OR
    A --> CI
    D --> CI
    T --> O3["3D view + elevation profile"]
    FC --> O3
    OR --> O3
    CI --> O3
    B --> E2["WPML KMZ<br/>per-waypoint actions,<br/>one KMZ per block/level"]
    FC --> E2
    OR --> E2
    CI --> E2
    E2 --> PILOT["DJI Pilot 2<br/>(validate before flying)"]

    classDef step fill:#1f6feb,stroke:#0d3b8a,color:#ffffff;
    classDef data fill:#eaf2ff,stroke:#1f6feb,color:#0b2a5b;
    classDef ext fill:#f5f5f5,stroke:#999999,color:#333333,stroke-dasharray:4 3;
    class P,C,V,G,B,T,FC,OR,CI step;
    class A,D,O3,E2 data;
    class PILOT ext;
```

Line spacing comes from the across-track ground footprint, `altitude × sensor_width / focal_length`, times `(1 − side_overlap)`; the photo interval uses the along-track footprint and the forward overlap (the LiDAR swath uses `2 × altitude × tan(FOV/2)`). The grid is computed in a rotated frame (area rotated by `90° − azimuth` about a shared pivot) with horizontal scanlines grouped into contiguous cells; with blocks, every cell shares one alignment origin, keeping lines collinear across block boundaries.

## Documentation

### User guide

[docs/guia/](docs/guia/README.md) (Portuguese) is the guide for whoever plans and flies: an area mission in the order of the panel cards, the LiDAR survey with the Zenmuse L3 or the YellowScan Mapper+, and the magnetic survey with the MagDrone R3, from the survey design to the line table.

### Methods

[docs/METODOS.md](docs/METODOS.md) (Portuguese) is the reference for every number the app shows: the formulas as implemented (footprint, GSD, spacing and interval, flight-time and battery model, block splitting, terrain following with vertical Douglas-Peucker, trigger ranges, facade, orbit, corridor, circular grid, GCPs, WPML heights and validation), the constants and tolerances in one table, the vertical datums as actually handled, what is not modelled, and the calibration planned for the September 2026 flights.

### Field validation protocol

[docs/VALIDACAO.md](docs/VALIDACAO.md) (Portuguese) fixes the reference missions (`docs/validacao/missoes/`, with the planner's prediction in `esperado.json`), the per-mission procedure, the acceptance criteria (`tools/lib/criterios.mjs`), the Pilot 2 / firmware compatibility matrix and the semantic round-trip test. `tools/relatorio-validacao.mjs` turns the planned-vs-measured outputs into the validation report and fails when a quantity is out of tolerance; `tools/ensaio-seco.mjs` runs the whole chain on synthetic flights. The first flight (M3E, September 2026) is logged in the compatibility matrix; the planned-vs-measured report is pending the remaining flights.

### Planned vs measured (field validation)

After a real flight, `tools/planeado-vs-medido.mjs` compares what the planner predicted with what the flight produced, from the project file plus any of: the photos (a folder of JPEGs read via EXIF/XMP, or a CSV from `exiftool -csv -n`), the LiDAR cloud (`.las`, with the CRS of the file) and the flight log (Airdata-style CSV). It reports AGL height, GSD, photo interval and front overlap, strip spacing and side overlap, strip and photo counts, photos inside the area, duration, point density (overall and minimum per 10 m cell) and speed, each as planned / measured / deviation:

```bash
node tools/planeado-vs-medido.mjs --projecto missao-projecto.json --fotos fotos.csv \
  --las nuvem.las --crs EPSG:3763 --log voo.csv --md relatorio.md
```

It runs on synthetic data in the test suite; the September 2026 flights are its first real input.

## Development

```bash
npm install
npm run dev                # local dev server
npm run lint               # ESLint (react-hooks rules included)
npm run typecheck          # tsc --checkJs over the whole src/ (JSDoc, React and Vite types; no emit)
npm run format:check       # Prettier (npm run format fixes)
npm run test               # smoke + I/O suites and the Vitest unit tests (also run in CI before every deploy)
npm run test:unit          # Vitest only: properties (fast-check), schema, dictionaries, WPML conformance, real files (tests/unit/)
npm run test:coverage      # the three suites under c8 with coverage thresholds on src/utils/ and src/mission/
npm run test:update-golden # regenerate tests/golden/ after an intended export change
npm run spec:wpml          # regenerate tests/spec/wpml-spec.json from the live DJI pages in .cache/dji-docs (download them first with -- --fetch)
npm run test:e2e           # browser E2E on the production build (needs npm run build; Chromium via Playwright)
npm run build              # production build in dist/
npm run size               # bundle budget check (needs a build first)
```

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs Prettier, ESLint, the typecheck, the three suites with their coverage thresholds, a production build with its bundle budget, `npm audit` and the browser E2E on every push and every pull request; the site ([deploy.yml](.github/workflows/deploy.yml)) and the release ([release.yml](.github/workflows/release.yml)) only publish after CI is green on that commit, so `main` cannot publish red; [nightly.yml](.github/workflows/nightly.yml) reruns the property tests every night with a random seed. [codeql.yml](.github/workflows/codeql.yml) runs GitHub's static analysis on `main`, on pull requests and weekly, and Dependabot keeps npm packages and the workflow actions current. Every action is pinned to a commit SHA, and both workflows declare `contents: read` — the deploy job is the only place with write scope.

Exported documents are compared against reference files in `tests/golden/`, so any change to the WPML output appears as a reviewable diff. When the change is intended, regenerate with `npm run test:update-golden` and include the diff in the commit. Every generated file is also validated against a JSON dictionary of the WPML specification (`tests/spec/wpml-spec.json`, built from the tables of the live pages of DJI's official documentation, Matrice 4 included): elements, enums (the aircraft and camera enums from the product support page), ranges, required fields, per-model support, namespace version, child order, template ↔ waylines coherence and KMZ packaging, over a matrix of 302 cases (every mode on every aircraft and payload, payload positions 1 and 2, namespaces 1.0.3 and 1.0.6) and the golden files; every deviation from the tables is listed with its proof in `tests/lib/wpml-conformidade.mjs`.

On top of that, each release runs the manual protocol in [docs/QA_MANUAL.md](docs/QA_MANUAL.md) (browser UI, including a tablet check), recording the run in the table at the end.

## Deployment

Pushes to `main` build and publish automatically to GitHub Pages via [.github/workflows/deploy.yml](.github/workflows/deploy.yml). The Vite `base` is set to the repository name.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md): development loop, what each test layer guarantees, conventions and the release process. Releases ship a CycloneDX SBOM and a SLSA provenance attestation (`gh attestation verify <file> --repo PedroMMGoncalves/dji-mission-planner`).

## Third-party code

The planning engine was written for this project and contains no code from other
planners. The libraries are listed in `package.json`.

The order of the passes (`src/utils/sweepRoute.js`) follows a published algorithm:
Choset & Pignon, *Coverage Path Planning: The Boustrophedon Cellular
Decomposition*, Field and Service Robotics, 1998. Up to version 1.6.0 that part
(`gridRoute.js`) was an adapted translation of `grid_route.py` from
[dronnix-io/FlyPath](https://github.com/dronnix-io/FlyPath) (GPL-3.0), and it
remains so in the history; it was replaced by an implementation written from
scratch (#186). The idea of searching for the best direction by the smallest
number of passes (`findOptimalDirection`) also came from FlyPath, with our own code.

The interface font, Inter (© The Inter Project Authors), ships with the build
from `@fontsource-variable/inter` under the SIL Open Font License 1.1, so the
planner keeps its typeface offline in the field.

The QR code on each base's field sheet (the base point's maps link) is encoded
by `lean-qr` 2.7.4 (© David Evans, MIT licence; the licence text is in the
package), which ships with the build, so the sheet prints with no network.

## Citation

Every release is archived on Zenodo with its own DOI. To cite a specific
version use its DOI (v1.0.1: 10.5281/zenodo.22238441); to cite the software
regardless of version use the concept DOI **10.5281/zenodo.22238440**, which always
resolves to the latest release. The repository also ships a `CITATION.cff`
(GitHub shows it under *Cite this repository*).

> Gonçalves, P. (2026). *dji-mission-planner: browser-based drone mapping
> mission planner for DJI Pilot 2* (v2.1.0) [Software]. Zenodo.
> https://doi.org/10.5281/zenodo.22238440

```bibtex
@software{goncalves_dji_mission_planner,
  author  = {Gon\c{c}alves, Pedro},
  title   = {dji-mission-planner: browser-based drone mapping mission planner for DJI Pilot 2},
  year    = {2026},
  version = {2.1.0},
  doi     = {10.5281/zenodo.22238440},
  url     = {https://doi.org/10.5281/zenodo.22238440}
}
```

## License

[GPL-3.0](LICENSE)
