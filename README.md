# dji-mission-planner

English | **[Português](README.pt.md)**

> Browser-based drone mapping mission planner: survey areas, photogrammetric/LiDAR flight grids with terrain following, corridors along linear features, facades, orbits and inspection points, battery-sized block splitting, and KML / DJI WPML (KMZ) export for DJI Pilot 2.

> [!WARNING]
> **Disclaimer.** Software provided as is, without warranty (GPL-3.0). The remote pilot is solely responsible for the operation; check every mission in DJI Pilot 2 before flying. Some modes have not yet been flight-tested: see the [compatibility matrix](docs/VALIDACAO.md#5-matriz-de-compatibilidade-a-preencher). The app shows the full disclaimer the first time it is opened.

[![React](https://img.shields.io/badge/React-19-20232a.svg?logo=react&logoColor=61dafb)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?logo=vite&logoColor=ffd62e)](https://vitejs.dev)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900.svg?logo=leaflet&logoColor=white)](https://leafletjs.com)
[![Turf.js](https://img.shields.io/badge/Turf.js-7-35495d.svg)](https://turfjs.org)
[![three.js](https://img.shields.io/badge/three.js-r186-000000.svg?logo=threedotjs&logoColor=white)](https://threejs.org)
[![Target](https://img.shields.io/badge/Target-DJI_Pilot_2-1f6feb.svg)](https://enterprise.dji.com)
[![WPML](https://img.shields.io/badge/Format-WPML_%2B_KML-1f6feb.svg)](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html)
[![UI](https://img.shields.io/badge/UI-PT_%7C_EN-informational.svg)](#usage)
[![Data](https://img.shields.io/badge/Elevation-Terrarium_%7C_DGT_LiDAR-8a63d2.svg)](#data-sources)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/PedroMMGoncalves/dji-mission-planner?logo=github&label=Release)](https://github.com/PedroMMGoncalves/dji-mission-planner/releases)
[![DOI](https://zenodo.org/badge/1332291768.svg)](https://doi.org/10.5281/zenodo.22238440)
[![CI](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/ci.yml)
[![deploy](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml/badge.svg)](https://github.com/PedroMMGoncalves/dji-mission-planner/actions/workflows/deploy.yml)
[![Live](https://img.shields.io/website?url=https%3A%2F%2Fpedrommgoncalves.github.io%2Fdji-mission-planner%2F&label=GitHub%20Pages&logo=github&up_message=online&down_message=offline)](https://pedrommgoncalves.github.io/dji-mission-planner/)
[![Last commit](https://img.shields.io/github/last-commit/PedroMMGoncalves/dji-mission-planner.svg?logo=github)](https://github.com/PedroMMGoncalves/dji-mission-planner/commits/main)

A single-page web application, 100% client-side (no backend, no API keys), that plans drone mapping missions end to end: aircraft+payload profiles, area definition, concave-safe flight grids, terrain following from a DEM, battery-sized block splitting, face mode, multi-level orbits, inspection points, GCP placement, a printable mission report and a field checklist. Missions export as plain KML or as the official DJI WPML structure (`wpmz/template.kml` + `waylines.wpml`), ready to import in **DJI Pilot 2**.

This tool is the **mission planning engine only**. Airspace authorisation, UAS-zone licensing and flight execution are done upstream/downstream and are NOT part of this app. Always validate the imported mission in DJI Pilot 2 before flying.

**Live app:** <https://pedrommgoncalves.github.io/dji-mission-planner/>

<!-- Screenshots are captured during the release QA pass and restored here.
![Planner overview](docs/img/overview.png "Planner: area, grid and panel — screenshot to be added") -->

## Contents

[Quick start](#quick-start) - [Summary](#summary) - [Method](#method) - [Validation status](#validation-status) - [Requirements](#requirements) - [Data sources](#data-sources) - [Usage](#usage) - [Exports](#exports) - [DJI Pilot 2 notes](#dji-pilot-2-notes) - [Development](#development) - [Deployment](#deployment) - [Limitations and notes](#limitations-and-notes) - [Citation](#citation) - [License](#license)

---

## Quick start

1. **Open the app** at the live URL (or `npm install && npm run dev` locally).
2. **Pick the aircraft and payload** (M3E, M4T, M300 RTK with P1, YellowScan Mapper+ or the MagDrone R3 magnetometer, Matrice 400 with P1, Zenmuse L3 or the R3, or custom) and a **survey type** — or set altitude/GSD, speed and overlaps by hand.
3. **Pick the mission type** in the mode bar on the left of the panel: **Area** (nadir/oblique grid), **Corridor** (parallel passes along a centreline), **Face** (vertical serpentine over a wall), **Orbit** (multi-level circles around a target) or **Circular** (a grid of overlapping circles over the area, camera aimed at each centre — circlegrammetry). Inspection points live as an extra layer of the Area mode.
4. **Area**: draw a polygon, a rectangle (from one side and a depth, or from its centre) or a square with the drawing bar over the map, or import KML / GeoJSON / zipped Shapefile / WPML KMZ. The **Optimal** direction shortcut finds the orientation with the fewest lines inside the real polygon.
5. **Split into flights** when the area exceeds one battery: strips by area, whole lines cut by the usable time per flight, battery-sized rectangular blocks along the lines (capped by the aircraft's visual range) or manual tiles with clickable cells.
6. **Terrain**: there is no mission without terrain. The global DEM downloads as soon as a geometry is closed (and retries if it fails); an imported DEM is never replaced while it touches the area; with no terrain under the route, export is blocked; enable *terrain follow* for per-waypoint heights, or import a DGT LiDAR GeoTIFF (50 cm / 2 m). Check the **3D view** and the **elevation profile** — the 3D view also renders face passes, orbit rings and circular grids.
7. **Export**: the KML (the area, or one KML per block in a ZIP with blocks active) or the WPML mission (KMZ) — one KMZ per block (ZIP) with blocks active, one KMZ per level for orbits, one per battery block for circular missions. Print the **mission report** and take the **field checklist**.

---

## Summary

- **Aircraft + payload model** (`src/data/drones.js`): aircraft with speed limits, default battery and WPML enums; payloads with camera optics or LiDAR beam geometry, including the YellowScan Mapper+ on the M300 (PSDK enum `65535/0`, as Pilot 2 writes it); useful flight time per battery type (landing reserve already taken off) and visual range per aircraft in the **Settings** window, stored in the browser and exportable as a file; automatic migration of old projects.
- **Concave-safe flight grid** (`src/utils/geo.js` + `src/utils/sweepRoute.js`): boustrophedon cellular decomposition (Choset & Pignon, 1998) — on concave polygons it picks the route with the fewest links outside the area and, among those, the shortest (exact up to 8 regions); on convex areas it is the classic serpentine (guarded by test). **Optimal direction** search (fewest segments inside the real polygon), per-line **overshoot** (turns outside the area), a perpendicular **tie line** for LiDAR strip adjustment, and global line alignment across blocks.
- **Numerical honesty**: oblique GSD from the slant range to the frame centre (at −60° it is ~15% worse than nadir; spacing deliberately stays nadir-based because the error is conservative); LiDAR point density (PRR ÷ speed × swath, with the Mapper+ 170 pts/m² anchor verified, all grids added up); LiDAR coverage measured over the terrain, blocking the export when ground is left unscanned; per-payload operational AGL ceiling warning.
- **Magnetic survey design** (SENSYS MagDrone R3 on the M300 RTK and the Matrice 400; `src/mission/magnetometer.js`), in its own **Geophysics** mode in the side menu, which picks the sensor and splits the survey into blocks: strips across the lines with the boundaries on control lines flown from both sides, each strip cut into balanced flights by the usable battery time. The sensor has no optics, gimbal or trigger, so the panel asks for the line spacing and the time the processing cuts at each line end, which sets the overshoot (2 s × speed). Height and spacing are proposed from the survey objective and the smallest source of interest (Reid, 1980), at the top of card 3, and only a button applies them. Control lines perpendicular to the survey lines every N spacings, optional extra control segments for the short lines of non-rectangular areas, an optional overlap of lines between consecutive flights, a calibration figure-of-eight at the head of the first flight (also exported on its own for the other field days), a margin in metres and exclusion zones. In the split by lines each flight flies its own control segments, sized by the criteria of the processing software (at least 100 m useful and two survey lines crossed, crossings at least 10 m inside the useful part). Terrain following is mandatory. The flight time uses a model measured on one survey (line length at cruise speed, 41 s per line change, 3.5 min for take-off and landing, transit to the base, and 2 min on the ground that count for the field day but not for the battery); the values are editable and remain an order of magnitude until more flights are measured.
- **Zenmuse L3 and Matrice 400**: the L3 is planned from the published specifications (80° FOV, pulse rates of 100 to 2000 kHz with the returns and recommended maximum height of each); the Matrice 400 is in the catalogue with the P1, the L3 and the R3. The L3 export follows an area route written by Pilot 2 on an M400: point-cloud recording on the useful part of each line, RGB photos every 2 s, IMU calibration at the start and end of each flight and in the middle of lines longer than 225 s flown in a single leg (counted in the flight time), 30 m line extensions and the same stops. Every pulse rate, return count, scan mode and photo size is exported, with the values read from Pilot 2 routes; without IMU calibration the route takes the turns without stopping and records in one go, as in Pilot 2. The elevation-optimisation line Pilot 2 appends is not included (see Limitations).
- **Circular mode, circlegrammetry** (`src/utils/circular.js`): the area covered by a grid of overlapping circles, each flown with the camera tilted (−45° by default) and heading at its centre, one photo per point. Circle overlap sets the centre spacing `2R(1−p)`; the grid is centred on the area's box, aligned with its longest edge, and overshoots the boundary as UgCS does; rows alternate rotation and are flown as a serpentine, each circle entered at the point facing the previous one. Per-point terrain following, whole-circle battery blocks, an overlap advisor (the largest overlap that does not add a circle), the smallest radius that fits when there are too many circles, and the Area-grid time side by side. Geometry from Bilodeau et al. (2025).
- **Corridor mapping** (`src/utils/corridor.js`): covers linear infrastructure — roads, pipelines, watercourses, power lines — from a drawn centreline instead of a polygon. Set a half-width and the pass count follows from it, the altitude and the side overlap; the count grows one pass at a time as the corridor widens, never in jumps. Parallel offsetting uses **miter joins**, so a vertex stays exactly the offset distance from *both* adjoining segments (an averaged normal would shrink coverage to `offset · cos φ` precisely on the bend). Where the curvature is tighter than the offset, the offset line would fold back on itself and the aircraft would fly a loop: every offset point is therefore kept only if it lies the full offset distance from the centreline, so folds vanish by construction and the pass splits into runs — the panel says how many split and why. With terrain loaded, **terrain following** puts each pass over its own ground (every bend kept, points added where the relief requires, the ±30 m side corridor as in the area, and no height ceiling), and per-waypoint photos are re-indexed rather than refused; the area and the corridor share one DTM. Photo positions are sampled **by each pass's own arc length**, not projected outward from the centreline, because on a curve the inner pass is shorter than the outer one and projecting would over-sample inside and under-sample on the outer verge, exactly where the overlap is needed.
- **Face mode** (`src/utils/faceMode.js`): vertical serpentine over the face foot drawn on the map — passes at increasing heights, heading perpendicular to the local segment, one photo per waypoint; a 5 m safety floor bounds the whole pass range (at short standoffs the image is narrow, so the panel reports the strip at the foot of the face that stays uncovered); **clearance check against a local DSM** (vertical and along-heading), with an explicit "standoff unverified" warning when only global tiles are available.
- **Multi-level orbits** (`src/utils/orbit.js`): stacked circles around a POI, points per revolution from the overlap, heading at the target, per-level gimbal aimed at the target centre height, continuous curved flight export — single mission or one KMZ per level. Capture is **photo** (rings, one photo per waypoint), **video** (a continuous spiral climbing one step per turn, recording from the first to the last point, with the gimbal turning without steps) or **several pitches** (a stop at each point and one photo per pitch, also on the face).
- **Inspection points** (`src/utils/inspect.js`): individually placed waypoints with a label, per-point heading/pitch/photo, drag ordering or nearest-neighbour suggestion, their own export and a table in the mission report.
- **3D crosshatch with an optional nadir pass**: two perpendicular grids at −60° plus, when enabled, a third nadir grid flown last (the gimbal rotates to −90° through waypoint actions) — the displayed GSD switches to nadir, the governing ortho resolution.
- **Blocks**: strips by maximum area; **by lines**, the route cut at the end of a line, with the fewest flights that fit the usable time, transit and terrain included, and the lines shared out between them (lines stay whole and in plan order); battery-sized blocks: rectangles along the lines, in the fewest flights of similar duration, each one checked against its real planned time (useful time per flight − transit from a base at a block corner), or equal squares when those serve better, with both sides capped by the aircraft's visual range from the Settings window (1000 m on the M300 RTK and the Matrice 400, 500 m on the others; a value typed in the panel wins); square tiles clipped to the area, with the grid offset that leaves the fewest cells and slivers, slivers merged into a neighbour when the result still fits a battery, and square edges parallel to the flight lines by default; a note when the mission needs more flights than the team's battery sets, or than fit in a day with the recharged ones, and which flights fall on each day; the area's theoretical minimum of batteries and a comparison of the splits by number of batteries (`src/mission/batteryPlan.js`); manual tiles with clickable cells and Ctrl+Z; centre-point N×M grids.
- **Several take-off bases** (area mission): bases A, B, C... marked and dragged on the map, or proposed from the blocks within the aircraft's visual range (with an optional maximum of flights per base; with terrain, on flat or high sites with a clear radio link to their blocks, never a low one); each base is a take-off zone (100 m by default, shrunk near a cliff) and planning takes the worst case — each block's heights refer to the lowest point of its base's zone, visual range and transit are measured from the zone's worst point; blocks tinted by base and numbered base by base (A-1, A-2, B-3); per-block preflight (visual range, battery with transit, zone, base outside the terrain). **Assign blocks to this base**, by hand: press it in the base's row (or click the base's pin) and click on the map the blocks to move to it, one by one — their label or their area; a second click leaves the block there, "Done" or Esc ends, nothing changes by itself, a block beyond visual range moves anyway and the preflight warns, Ctrl+Z undoes one click at a time; with no base selected a click enables or disables the cell. **Export**: all flights loose in one ZIP (`_voos.zip`), all flights with one folder per base (`_voos-por-base.zip`: with several pilots, each takes the folders of their bases) or a single flight, each KMZ named after its flight (`mission_area-tf_A-1.kmz`, also the mission title Pilot 2 shows); a per-base field sheet in the checklist and the report (coordinates with a maps link, zone, reference elevation and gain, flights with time incl. transit and KMZ names, battery sets vs the team's, visual range) — in the checklist, one A4 page per base with a QR code of the base point's maps link, the critical take-off items and the flight log to fill in by hand, printed one by one or all at once; a "Bases and blocks" KML for Google Earth or a phone; in the 3D view each flight, block outline and area is tinted by base, with each base's label and take-off zone, and the jumps between flights are not drawn.
- **Viewsheds and radio link** (area mission with bases and blocks): each block seen at eye height from the best point of its base's take-off zone (the operator walks to the edge of the flat ground to see down a convex slope; the panel and field sheet say where: "eyes 90 m E of the base"; with vegetation added, from the base point) on a 25 m grid, with Earth curvature and refraction, at the height the aircraft actually flies (flat or terrain-following); a "Viewsheds" map layer (off by default, remembered on this device) paints what lies behind the terrain and, in a lighter hatch, what is in sight but intrudes into 60 % of the first Fresnel zone of the 2.4 GHz controller link; per flight in the bases panel and the field sheet ("82 % visible — blocked at ~420 m from the pilot"); per-flight preflight warnings from 5 % of the block. Vegetation and obstacle height per mission added to a DTM or the global terrain (never to an imported file marked as DSM); eye and controller heights in **Settings**. Computed in ~12 ms slices after a pause in editing, cached per block.
- **Terrain following** (`src/utils/terrain.js`): Terrarium tiles (~30 m) with despiking, or a DGT LiDAR GeoTIFF read lazily by window (`src/utils/demFile.js`, multi-GB safe); densify + Douglas-Peucker into per-waypoint heights, on the survey lines and on the links the boustrophedon flies between them; steep-slope suggestions (lines along the contours, oblique gimbal). The reference for relative heights is the home point when it lies on loaded terrain, otherwise the minimum terrain under the route — never 0 and never the first waypoint — and the same reference feeds the profile, the 3D view, the ground-clearance check and the export; the 3D view fills DEM gaps by diffusion instead of dropping the surface to zero.
- **WPML exporter** (`src/utils/exporters.js`): per-waypoint actions (fixed heading, gimbal, photo), a per-waypoint trigger mode for area grids (passes densified at equal steps ≤ interval, one take-photo action per point, no distance trigger), interval trigger groups in `sequence`, configurable turn mode, `startRecord`/`stopRecord` for the video orbit, `wpml:distance` and `wpml:duration` so Pilot 2 shows progress and time remaining, no camera actions for LiDAR payloads, file names encoding the mission type (`mission_area-crosshatch-nadir_A-1`, `mission_face_p1-6`, `mission_orbit_n3`, `mission_circular_n20`). Audited against the WPML specification: transitional speed capped at 15 m/s, gimbal pitch clamped to the payload's range, the M4T lens written in `payloadParam`, takeoff security height within [1.2, 1500] m.
- **GCPs, report and checklist**: edge+centre GCP heuristic; printable A4 report with a map; a 75+ item checklist with groups conditional on the payload (LiDAR) and on the mode (face), its phases in tabs with their progress and glove-sized items (52 px rows, 24 px boxes), a flight selector in the in-field phase, flight and GCP logs, JSON export and printing.
- **Preflight**: a single check before exporting — blockers (no plan, terrain that does not cover the route, terrain following without elevation data, a route that enters the terrain, a home point the battery cannot reach, consecutive waypoints closer than the 2 m DJI asks for, WPML waypoint limit) disable the KMZ button; warnings (battery, AGL ceiling, shutter, route size, speed above the 15 m/s the WPML specification documents, ground clearance under 15 m, home point more than 2 km away, gimbal pitch outside the payload's range, climb rate, long segments, no home point over rugged terrain) and reminders (heights relative to take-off) are listed from a pill in the header, in a list that opens over the map — blockers first, then warnings, then notes (collapsed, with their count), each with a button that fixes it or opens the right card when there is one, and with repeated warnings of the same kind (the take-off zone reduced at several bases, flights far from their base) gathered in one table.
- **Panel in cards**: the Area panel is a column of seven numbered cards in work order (Mission, Area and terrain, Flight parameters, Split into flights, Bases and safety, Extras, Summary and export), each with the essentials; one card is open at a time: a card opens and closes on its title (opening another closes it), shows the essentials on one line when closed, and the one left open (or none) is remembered on this device; a closed card opens by itself when it has something to show (an import error, placing a base), without changing that choice. The rest of a card opens in a side drawer next to the panel, over the map, from the button at the end of the card that names what it holds (e.g. **Flight lines, trigger and camera ›**: one at a time, ✕ or Esc closes, focus moves in and back, over the map on a tablet); the bases are a table whose rows open the base's detail. In every panel the fixed explanations sit behind a **?** next to the field or heading (click, touch or keyboard; it is also the control's description for a screen reader); warnings, states and this mission's values stay in view.
- **Safety actions**: what the aircraft does at the end of the mission (return home, hover, land, go back to the first waypoint) and when the controller signal is lost (stop the mission and return home, land or hover, or continue the route), chosen once for every mode, written to the `missionConfig` of every KMZ, stored in the project and listed in the field checklist.
- **Panels of the other modes**: Face, Orbit, Corridor and Circular use the same panel in numbered sections as the Area mode, in work order (aircraft, what to draw or mark, the parameters, capture or terrain, flights, take-off and safety, summary), one open at a time, each closed one showing its essentials on one line and its status. The results sit where they are decided — the passes and GSD under the face parameters, the rings seen from the side under the orbit geometry, the passes under the corridor half-width, the circle count and the overlap advice under the circles, the corridor flights in a table with their base and transit — and every panel ends with Summary and export: tiles, the longest flight against the battery, the preflight line, the export button (the header's), the file name and **What goes into the KMZ**, which keeps the WPML technical names.
- **Projects**: browser autosave plus save/open as JSON; an aggregate strip (time, batteries, photos) when several plans coexist. **Bilingual UI** (PT/EN).

<!-- Screenshots are captured during the release QA pass and restored here.
![Face mode preview](docs/img/face-mode.png "Face mode: baseline, offset line and headings — screenshot to be added") -->
<!-- Screenshots are captured during the release QA pass and restored here.
![Multi-level orbits](docs/img/orbit-mode.png "Orbit: ring, POI and headings — screenshot to be added") -->

---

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

Line spacing comes from the across-track ground footprint, `altitude × sensor_width / focal_length`, times `(1 − side_overlap)`; the photo interval uses the along-track footprint and the front overlap (the LiDAR swath uses `2 × altitude × tan(FOV/2)`). The grid is computed in a rotated frame (area rotated by `90° − azimuth` about a shared pivot) with horizontal scanlines grouped into contiguous cells; with blocks, every cell shares one alignment origin, keeping lines collinear across block boundaries.

---

## Validation status

**Export verified against the WPML specification, against 81 real KMZ written by DJI Pilot 2 and by automated tests; the first real flight (M3E, September 2026) has been flown and the calibration against flight logs is pending.** Two suites run in CI on every push (`npm test`): `smoke-test.mjs` covers the planning math and the structure of the exported files, and `smoke-test-io.mjs` covers the file boundary — the KML/GeoJSON, WPML and GeoTIFF readers, including malformed input, with a round-trip that exports a mission and imports it back. A third layer, `npm run test:e2e`, drives the production build in headless Chromium the way an operator would — imports a polygon and a synthetic DEM, toggles crosshatch, terrain follow and battery blocks, exports the KMZ — and measures the exported file: ground clearance along the whole route, trigger groups, one KMZ per block. A fourth layer, `npm run test:unit`, holds property-based unit tests (Vitest + fast-check). Every generated `template.kml` and `waylines.wpml` — a 287-case mode × aircraft × payload matrix, the golden files and each KMZ the E2E exports — is validated against a dictionary built from DJI's WPML documentation (`tests/lib/wpml-conformidade.mjs`). Together, 1,000+ assertions; what they cannot cover is in the manual protocol [docs/QA_MANUAL.md](docs/QA_MANUAL.md), run once per release — the run for the current version is still pending. The first flight exposed two things no test could: Pilot 2 takes the progress and the time remaining from `wpml:distance` and `wpml:duration`, which the exporter now writes, and a photo-per-waypoint grid stopped at every point, which is why grids now fly through photo points by default. A second flight (M4T, October 2026, distance trigger) took photos only at the waypoints — the strip corners: the interval trigger groups were written with an `actionGroupMode` of `parallel`, which the specification does not define (only `sequence` exists), and had never flown; fixed, **still to be flown — count the photos on the first flight**. The M3E enums flew on a real controller; the M300 values come from real Pilot 2 files, are outside DJI's Cloud API product table and have not been imported on a controller yet; the M4T enums were accepted and flown by a real controller — see the notes below.

**Profile status:** all camera profiles (M3E, M4T wide and thermal, P1) and the Mapper+ use published spec-sheet values. The M4T wide camera (1/1.3", 24 mm eq., 6.72 mm real focal, 4032×3024 in the 12 MP mode the aircraft writes by default) and thermal camera (640×512 VOx, 12 µm, 12 mm focal, DFOV 45°) are confirmed against the EXIF of original photos from the aircraft (firmware 10.00.21.17); the thermal GSD is computed on the physical detector, not on the 1280×1024 super-resolution R-JPEG. For 48 MP wide photos use the custom sensor with 8064 px (GSD halves).

## Requirements

- A recent browser (Chrome or Edge 111, Firefox 128, Safari 16.4, or newer). No account, no API keys.
- For development: Node.js ≥ 22 and npm.
- Internet access for base maps, CAOP overlays and the global DEM (a local GeoTIFF works as the elevation source once imported).

## Data sources

- **Base maps:** Esri World Imagery / labels / topographic, OpenStreetMap.
- **Geology:** geological maps of Portugal at 1:50 000, 1:200 000, 1:500 000 and 1:1 000 000 and the magnetic anomaly map of southern Portugal, © LNEG, from the public services at `sig.lneg.pt`, as semi-transparent layers for reading the strike of the structures and orienting the lines of a geophysical survey. The 1:50 000 map exists only where a sheet has been published.
- **Administrative boundaries:** CAOP © Direcção-Geral do Território (CC-BY 4.0) — municipalities bundled as simplified vectors, parishes via the DGT WMS.
- **Global elevation:** Terrarium terrain tiles (Mapzen / AWS Open Data, ~30 m).
- **High-resolution elevation:** [LiDAR survey of mainland Portugal](https://www.dgterritorio.gov.pt/levantamento-lidar-de-portugal-continental-0) © DGT (CC-BY 4.0) — download the DTM GeoTIFF (50 cm or 2 m) for your area from the [CDD portal](https://cdd.dgterritorio.gov.pt/) and import it; only the window covering the survey area is read, so multi-GB files open in seconds.

## Usage

The mode bar on the left of the panel picks the mission type (**Area | Face | Orbit | Corridor | Circular**) and swaps the drawing tool and the parameters; inspection points are an extra layer of the Area mode. The corridor centreline and the foot of the face can also be imported from KML, KMZ, GeoJSON or zipped Shapefile (the longest line in the file), and the Circular mode imports the area like the Area mode. In the Area mode the drawing tools float over the map (polygon, rectangle, square, and **Base** and **Inspection**, short labels of the cards' **Set base** and **Place inspection points**: the same action has the same name everywhere), and with no area yet the “First steps” sit below them; every mode has its own, which follow the work through to the export. Within each mode the panel drives top-down, in numbered cards; in the Area mode the cards open and close on their title, one at a time (closed, the essentials on one line) and each card's less-used controls open in a side drawer over the map, from the button at the end of the card that names them; the header holds the 3D view, the mission report, the checklist, the open tab's exports, help and language. Everything recomputes reactively; an imported or opened area is framed below the drawing bar and to the left of the open metrics card; the metrics card (an opaque card on the right of the map, shown once there is a plan, collapsible into a button with the GSD and the flights, and collapsed by default on a narrow map) shows the longest flight against a battery's useful time, with a bar, and three groups: quality (GSD or LiDAR density, footprint, spacing, trigger interval), flight (area, lines, waypoints, distance, photos, time) and operations (flights, bases, battery sets, total time with transit), amber or red near or past a limit; the legend (bottom left of the map) draws each layer as the map does and switches it on or off, and in the 3D view uses the scene's colours, with the terrain elevation scale and the vertical exaggeration; the elevation profile shows each flight on its own and, for the whole route, leaves the jumps between flights out of the clearance and distance, with the minimum clearance highlighted and the colour limits written out; the settings have four sections with an index, and the help a topic index and a search; and a line above the metrics card sums the totals when several plans coexist in the project.

In the header, the mission name opens the project menu (rename, save and open the project, the same actions as card 1, and whether the browser has saved it); the **Export** button is a split button: its main part exports the open tab's mission (the same button as at the end of that tab's panel), and its arrow opens **Export area KML**, the KML counterpart of the main part (the area polygon or, with the area split into flights, the block KMLs in a ZIP, by base with bases) — with the area split, also the area polygon alone (“Area polygon (KML)”) —, in every tab, and the tab's other exports under the panel's names — in the Area mode, with the area split into flights, the flight and block exports of the Summary card; in the Orbit mode, the KMZ per level; in the Circular mode, the KMZ per block.

With the area split into flights and the bases set, the **Operation of the day** button below the metrics opens the field-day panel on the right of the map (the metrics and the parameters panel step aside while it is open): the battery sets needed against the team's, the total time with transit and the longest flight; the **Next** flight, which **Show on the map** frames and **Mark done** marks; and the order of the day, one row per flight in flying order (A-1, B-2, …) with its base, a bar of the time in the block and of the transit against the usable time, the percentage and the furthest distance from the base. On the map the flight in focus gets its block outline and a ring on its base, and the flights done a tick. A flight is done when it has an **End time** in the field checklist's **Flight log**: **Mark done** writes the current time there (adding the plan's rows first, as **Import plan blocks** does) and unmarking clears it, so the panel and the checklist always agree. The mark belongs to the block flown and follows it if the flight label changes; a redrawn block is still to fly, and the panel warns about records that no longer match any flight in the plan. A change to the area that would put flights done back to be flown asks first, saying how many. On a narrow screen (a tablet, up to 1179 px wide) the header fits on one line with 44 px buttons, the settings, help and language in a **⋮** menu (on an upright tablet, the views too), the parameters panel is a sheet that collapses from its own button, and the metrics start as a button; the **Panel** button at the bottom of the mode bar shows and hides the parameters panel on any screen.

Editing gestures: click adds vertices (while drawing, Backspace or Ctrl+Z removes the last vertex, clicking the first vertex or double-click closes, Esc cancels; for exact sides, type the distance and point the direction, or press Tab and type the azimuth, and Enter places the vertex; Shift snaps to 45° angles; the bar at the bottom of the map has the same fields, and **By coordinates…** to type the vertex in PT-TM06 or WGS84 degrees; the cursor snaps to existing vertices and sides, and Alt releases it; **Reference layers**, in card 2, load a cadastre, tracks or the lines of an earlier flight only to look at and to snap to, without entering the project or the exports); drag vertices, drag edge midpoints to insert, click a vertex to select it (arrow keys move it 1 m, Shift 10 m, Delete removes it, and the box that opens on the map has its coordinates and the length and azimuth of the side leading to it, to type them, and **Copy coordinates** for all of them); drag the handle at the centre to move the whole area with its zones, or the one above it to rotate it (arrow keys work on both; card 2 takes the angle typed); click a side to make the flight lines parallel or perpendicular to it; **Ruler** measures the distance and azimuth between two clicks, without changing the project; **Draw zone** opens an exclusion zone inside the area (polygon, circle or strip), or marks an obstacle outside it or across its outline (always “no overflight”), edited the same way (the typed distance and azimuth also work for a polygon and a strip; for a circle, the typed number is the radius), and **Import zones** adds the polygons of a file to the area as zones (“No survey” unless you mark them as no overflight, which also takes those outside the area); click tile cells to toggle them; **Ctrl+Z** undoes area, cell and base edits (bases added, moved, removed, zone radius, block assignments, proposals), one step at a time in order, and **Ctrl+Y** (or Ctrl+Shift+Z) redoes them; inspection-point cards drag within their list.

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
| Project JSON | Full planner state; documented by the published [JSON Schema](public/schema/project-v2.schema.json) (`$schema` in the file) | Archive, sharing |
| Mission templates JSON | Named configurations (nothing about the site), from the aircraft card of each mode | Repeating a configuration at another site or on another computer |
| Checklist JSON / print | Field record | Operations log |
| Mission report (print) | Identification, map with the operation and legend, parameters, flights by base (one line per base; the full field sheets on a button below), GCPs, inspection points, safety, preflight, reproducibility, signatures | Field folder / annexes |

## DJI Pilot 2 notes

The WPML enums shipped are `M3E = 77/66`, `M4T = 99/1/89`, `M300 RTK + P1 = 60/50/1` and `M300 + Mapper+ = 60/65535`. The two M300 payload values were taken from 81 real KMZ exported by DJI Pilot 2 on an M300 RTK (2023-2026), which write `65535/0` for third-party PSDK payloads — not the `65534` of DJI's 2024 documentation — and `50/1` for the P1. Those files also declare the namespace `wpmz/1.0.3`, and the real Matrice 4 files `wpmz/1.0.6`, while we write `1.0.2` — the one in DJI's examples and the only one flown (M3E and M4T). If Pilot 2 rejects an import, the namespace is the first thing to try: in the panel, next to the safety actions, **WPML version** switches both files to `1.0.3` (what Pilot 2 writes on an M300) or `1.0.6` (what it writes on the Matrice 4), stored in the project and the same for every mode. Only the namespace attribute changes — the files keep the `1.0.2` elements — and the preflight notes it while the version is not `1.0.2`; record the result in `docs/VALIDACAO.md` (section 5.3). The M3E enums (`77/66`) were **confirmed in flight** in September 2026 (Pilot 2 9.2.0.26, firmware 02.01.0322); the M4T enums follow DJI's documentation and **were accepted and flown by a real controller in October 2026** — if Pilot 2 rejects an import, adjust the enums in `src/data/drones.js` (or in the UI for the custom profile) against the [DJI Cloud API WPML reference](https://developer.dji.com/doc/cloud-api-tutorial/en/api-reference/dji-wpml/overview.html). Heights are relative to the takeoff point: for terrain-following missions mark the home point at the real takeoff location before exporting (without a home point the planner references the minimum terrain under the route, and warns when the relief exceeds 10 m); for faces, take off at the face-foot elevation.

**M300 payloads (known limitation).** DJI's Cloud API product support table lists only the H20/H30 series for the M300 RTK and says third-party payloads are not supported: neither the P1 nor a PSDK payload such as the Mapper+ is in it, so the `50/1` and `65535/0` we write rest only on what Pilot 2 itself writes, and no KMZ of ours with them has been imported on a controller yet (the preflight says so for those two combinations). If Pilot 2 refuses the file or does not recognise the payload, [section 5.4 of the validation protocol](docs/VALIDACAO.md#54-p1-e-mapper-no-m300-enums-fora-da-tabela-do-cloud-api-por-fazer) gives what to try, in order and without touching the code — namespace `1.0.3`, the real mount, then `50/0` or `65534/0` through the custom payload — and, as the fallback for the field day, planning the mission on the controller from the area KML.

The payload mount (`payloadPositionIndex`, DJI's gimbal index) is chosen in the panel when the aircraft has more than one: on the M300 RTK and the custom aircraft, **Payload position** offers lower left (0), lower right (1) and upper (2), left and right as seen looking towards the nose (index 7 is the FPV camera and is never offered). It is stored in the project, shown in the report and checklist next to the aircraft, and written to the payload info and to every camera and gimbal action, in both files (and to the template's `payloadParam`, when the payload names a lens); it **must match the port the payload is really fitted to**, or the actions go to an empty mount. The integrated aircraft (M3E, M4T) always write 0. Which port our P1 and Mapper+ use, and whether Pilot 2 routes the actions of a non-zero index to the right payload, are still to be checked in the field (`docs/VALIDACAO.md`, section 5).

Mission-level safety fields are written from the WPML enumerations and validated on export, so an out-of-range value can never reach the file: `finishAction` (`goHome` / `noAction` / `autoLand` / `gotoFirstWaypoint`), `exitOnRCLost` (`executeLostAction` / `goContinue`) and `executeRCLostAction` (`goBack` / `landing` / `hover`). They default to return-to-home (and, on signal loss, stop and return home); the first three are chosen in the panel (**Safety actions**, the same for every mode, stored in the project), while `rthHeightM` is an exporter override the panel does not expose. `globalRTHHeight` defaults to the higher of 100 m and the mission ceiling plus 20 m, so the return leg never descends into the survey area — **check it against the terrain and obstacles on your site before flying.**

Turn parameters follow the turn mode rather than being fixed: face and inspection missions fly straight legs with a stop at each waypoint (`useStraightLine` 1), while orbits and circular missions use continuous curvature with `useStraightLine` 0, which is what the specification requires for a genuine curved path. Area and corridor grids stop only at strip corners by default and fly through photo points, terrain vertices and pass bends (Pilot 2's "Turns before waypoint. Flies through": continuous curvature with `useStraightLine` 1 and a small turn damping); **Stop at waypoints: At every waypoint** restores a stop at each point.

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

Exported documents are compared against reference files in `tests/golden/`, so any change to the WPML output appears as a reviewable diff. When the change is intended, regenerate with `npm run test:update-golden` and include the diff in the commit. Every generated file is also validated against a JSON dictionary of the WPML specification (`tests/spec/wpml-spec.json`, built from the tables of the live pages of DJI's official documentation, Matrice 4 included): elements, enums (the aircraft and camera enums from the product support page), ranges, required fields, per-model support, namespace version, child order, template ↔ waylines coherence and KMZ packaging, over a matrix of 287 cases (every mode on every aircraft and payload, payload positions 1 and 2, namespaces 1.0.3 and 1.0.6) and the golden files; every deviation from the tables is listed with its proof in `tests/lib/wpml-conformidade.mjs`.

On top of that, each release runs the ~15-minute manual protocol in [docs/QA_MANUAL.md](docs/QA_MANUAL.md) (browser UI, including a tablet check), recording the run in the table at the end.

## Deployment

Pushes to `main` build and publish automatically to GitHub Pages via [.github/workflows/deploy.yml](.github/workflows/deploy.yml). The Vite `base` is set to the repository name.

## Limitations and notes

- Heights use the WPML `relativeToStartPoint` mode; the reference is the marked home point when it lies on loaded terrain, otherwise the minimum terrain elevation under the route (never the first waypoint). In face mode the standoff is only verified with a local DSM — global tiles lack resolution at face scale.
- Battery block sizing uses a flight-time model (line length, connectors, turn cost, transit) — it is an estimate; validate against your aircraft's real endurance (the September 2026 flight logs are the input for the calibration, not yet applied).
- Mosaic and battery cells are clipped to the area. A survey line that falls on the edge of a cell is flown 0.6 m to one side, in one cell only.
- Corridor line spacing lands about 0.6% wider than requested (the planar-frame constant against the true metres-per-degree), so the realised side overlap is marginally *below* the figure you set — 69.8% for a requested 70%. Immaterial at normal overlaps; worth knowing if you plan close to a minimum.
- Corridor mapping is nadir only and does not support battery block splitting. The buffered strip drawn on the map is illustrative: it shows the requested width, not the width actually covered, which is smaller wherever a pass had to be split.
- The circular mode and the orbit video spiral have not flown yet: the continuous curved links between circles and between rings are the same mechanism, still to be confirmed on the aircraft. The circular flight-time estimate charges two turns per link and is uncalibrated.
- The M300 payload enums (P1 `50/1`, Mapper+ `65535/0`) are outside DJI's Cloud API product table and not yet confirmed on a controller; the workaround is in the [DJI Pilot 2 notes](#dji-pilot-2-notes).
- The magnetometer missions, the Matrice 400 and the Zenmuse L3 have not been flown with a route exported by this application. The magnetometer KMZ reproduces the structure of a route flown on an M300 RTK in December 2026 that was planned in another program; the control-line rules follow the processing software but have not been tested on real data; the Matrice 400 payload value with the magnetometer (H30 declared in its place) is an assumption. The P1 and L3 KMZ on the M400 reproduce the values of Pilot 2 routes but have not been imported into a controller.
- An exclusion zone is, by default, a no-survey zone: the aircraft flies over it. Marked as "no overflight", the route goes around it, with terrain follow on (without it, the order of the passes almost always keeps clear of it, and the preflight blocks when it does not), the transit to and from the base goes around it in the same way, once the base is marked, but a return in mid-flight (signal lost, low battery) is straight, over it, and none of this has been flown. This also holds for the zones drawn outside the area or across its outline, in the Area mode only: in the other modes the preflight only warns.
- With the magnetometer above 10 m/s the preflight warns: the sensor has only been flown at that speed.
- Battery-sized cells with the magnetometer stay within the usable time but give more flights than the split by blocks or by lines, because each cell carries its own control lines and take-off time.
- GCP placement is a geometric heuristic; it does not model image geometry.
- Planning needs the network (base maps, CAOP, the global DEM). For the field, the terrain tiles of areas already seen and the application's on-demand modules stay cached in the browser (Settings has a button to clear that cache), so a mission planned in the office opens without coverage; base maps do not.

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
> mission planner for DJI Pilot 2* (v1.6.0) [Software]. Zenodo.
> https://doi.org/10.5281/zenodo.22238440

```bibtex
@software{goncalves_dji_mission_planner,
  author  = {Gon\c{c}alves, Pedro},
  title   = {dji-mission-planner: browser-based drone mapping mission planner for DJI Pilot 2},
  year    = {2026},
  version = {1.6.0},
  doi     = {10.5281/zenodo.22238440},
  url     = {https://doi.org/10.5281/zenodo.22238440}
}
```

## User guide

[docs/guia/](docs/guia/README.md) (Portuguese) is the guide for whoever plans and flies: an area mission in the order of the panel cards, and the magnetic survey with the MagDrone R3, from the survey design to the line table.

## Methods

[docs/METODOS.md](docs/METODOS.md) (Portuguese) is the reference for every number the app shows: the formulas as implemented (footprint, GSD, spacing and interval, flight-time and battery model, block splitting, terrain following with vertical Douglas-Peucker, trigger ranges, facade, orbit, corridor, circular grid, GCPs, WPML heights and validation), the constants and tolerances in one table, the vertical datums as actually handled, what is not modelled, and the calibration planned for the September 2026 flights.

## Field validation protocol

[docs/VALIDACAO.md](docs/VALIDACAO.md) (Portuguese) fixes the reference missions (`docs/validacao/missoes/`, with the planner's prediction in `esperado.json`), the per-mission procedure, the acceptance criteria (`tools/lib/criterios.mjs`), the Pilot 2 / firmware compatibility matrix and the semantic round-trip test. `tools/relatorio-validacao.mjs` turns the planned-vs-measured outputs into the validation report and fails when a quantity is out of tolerance; `tools/ensaio-seco.mjs` runs the whole chain on synthetic flights. The first flight (M3E, September 2026) is logged in the compatibility matrix; the planned-vs-measured report is pending the remaining flights.

## Planned vs measured (field validation)

After a real flight, `tools/planeado-vs-medido.mjs` compares what the planner predicted with what the flight produced, from the project file plus any of: the photos (a folder of JPEGs read via EXIF/XMP, or a CSV from `exiftool -csv -n`), the LiDAR cloud (`.las`, with the CRS of the file) and the flight log (Airdata-style CSV). It reports AGL height, GSD, photo interval and front overlap, strip spacing and side overlap, strip and photo counts, photos inside the area, duration, point density (overall and minimum per 10 m cell) and speed, each as planned / measured / deviation:

```bash
node tools/planeado-vs-medido.mjs --projecto missao-projecto.json --fotos fotos.csv \
  --las nuvem.las --crs EPSG:3763 --log voo.csv --md relatorio.md
```

It runs on synthetic data in the test suite; the September 2026 flights are its first real input.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md): development loop, what each test layer guarantees, conventions and the release process. Releases ship a CycloneDX SBOM and a SLSA provenance attestation (`gh attestation verify <file> --repo PedroMMGoncalves/dji-mission-planner`).

## License

[GPL-3.0](LICENSE)
