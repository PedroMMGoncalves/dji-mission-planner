// Ajuda: os tópicos em inglês.
import { DISCLAIMER_LINK, Kbd, whatChanged } from './shared.jsx'

/** @typedef {import('./topicsPt.jsx').Topic} Topic */

/**
 * Os tópicos em inglês, com os mesmos ids e a mesma ordem.
 * @param {{onShowDisclaimer: (() => void)|null, t: (key: string) => string}} o
 * @returns {Topic[]}
 */
export function topicsEn({ onShowDisclaimer, t }) {
  return [
    {
      id: 'fluxo',
      title: 'Basic workflow',
      body: (
        <ol>
          <li>
            Pick the <strong>aircraft and sensor</strong> and set the flight height (or target GSD),
            speed and overlaps.
          </li>
          <li>
            Define the <strong>area</strong>: draw it with the bar over the map (polygon; rectangle,
            from two points on one side plus the depth, or from the centre; or square, from the
            centre), or import KML/GeoJSON/Shapefile (card 2). The “First steps”, over the map, say
            what is missing until the export.
          </li>
          <li>
            Check the <strong>terrain</strong> (card 2: the global terrain downloads on its own, or
            import a DTM; no terrain, no export) and, if you wish, set the <strong>base</strong>{' '}
            (“Set base”, in card 5 or in the bar over the map, where it reads “Base”), split into{' '}
            <strong>blocks</strong> and plan <strong>GCPs</strong>.
          </li>
          <li>
            <strong>Export</strong>: WPML/KMZ (full mission for DJI Pilot 2) with the{' '}
            <strong>Export</strong> button in the header, or simple KML (area) from the arrow next
            to it.
          </li>
        </ol>
      ),
    },
    {
      id: 'painel',
      title: 'Panel in cards',
      body: (
        <p>
          In the Area mode the panel is a column of seven cards numbered in work order:{' '}
          <strong>1 Mission</strong> (name, project, aircraft, sensor, RTK, survey type),{' '}
          <strong>2 Area and terrain</strong>, <strong>3 Flight parameters</strong>,{' '}
          <strong>4 Split into flights</strong>, <strong>5 Bases and safety</strong>,{' '}
          <strong>6 Extras</strong> (GCPs and inspection points) and{' '}
          <strong>7 Summary and export</strong>. The cards open and close on their title, one at a
          time: opening one closes the one that was open, and pressing the title of the open one
          closes it (they can all be closed); closed, each shows the essentials on one line (e.g.
          “451.96 ha · global terrain (~30 m)”). At first card 2 is open and, when the area arrives,
          card 3, unless you have already opened another; the card you leave open (or none) is
          remembered on this device. A closed card opens by itself when it has something to show — a
          project that does not open or was saved by an earlier version (1); an error, a warning or
          the coordinate question when importing the area, or drawing it (2); placing a base or
          picking it on the map (5); placing inspection points (6) — and closes the one that was
          open, without changing what is remembered. The rest of some cards opens in a drawer next
          to the panel, over the map (one at a time; ✕ or <Kbd>Esc</Kbd> closes it), from the button
          at the end of the card, which says what it holds: “More aircraft options” (1, with the
          “Custom” aircraft: the custom sensor and the WPML enums); “Vertical datum and more
          options” (2: the shape centred on a point, the slope suggestion and the terrain source);
          “Flight lines, trigger and camera” (3: manual spacing, buffer, overshoot, trigger, gimbal,
          heading, crosshatch, tie line); “Cells and block orientation” (4, with “Tiles” or
          “Battery”); “Ground control points (GCP)” and “Inspection points” (6). In card 5 the bases
          are in a table (base, flights, zone, elevation): a base’s row opens its detail (zone
          radius, flights, view, “Assign blocks to this base” or, with no blocks yet, “Show the zone
          on the map”, remove); the viewsheds and the safety actions are in the same card. The other
          modes use the same look, also with one section open at a time. In all of them, the “?”
          next to a field or a heading opens its explanation underneath; warnings, states and this
          mission’s values are always in view. In Geophysics, card 3 starts with the objective and
          ends with the calibration flight, with the rest under “Control lines, margin and times”.
        </p>
      ),
    },
    {
      id: 'tipos',
      title: 'Mission types',
      children: [
        {
          id: 'tipo-area',
          title: 'Area',
          body: (
            <p>
              <strong>Area</strong> (in the mode bar, left of the panel) — nadir/oblique grid over a
              polygon; includes the 3D crosshatch with “Extra nadir pass (orthomosaic)” and{' '}
              <strong>inspection points</strong> as an extra layer: place them on the map (“Place
              inspection points”, under the “Inspection points” button of card 6 or in the bar over
              the map, where it reads “Inspection”), edit label/heading/pitch/photo, reorder by drag
              or “Suggest order”, and export as a mission of its own.
            </p>
          ),
        },
        {
          id: 'tipo-face',
          title: 'Face',
          body: (
            <p>
              <strong>Face</strong> — in the “Foot of the face” section, click “Draw” and mark the
              foot of the face on the map (the drawing direction defines left/right, and the “Flight
              side” is chosen there); end with “Finish” or a double click. In “Face parameters” set
              height, standoff, overlaps and minimum clearance: the blue box below gives the passes,
              the vertical step and the GSD on the face, and the preview shows the offset flight
              line and the headings. No pass drops below the 5 m safety floor — at short standoffs
              the image is narrow and the panel warns about the part left uncovered at the foot of
              the face. Exports with a fixed heading and one photo per waypoint. On a face with
              corners, the extra photos sit on an arc around the edge (outside) or spread before and
              after the vertex (inside). It can wait at each photo (hover action) and take several
              pitches at each point (“Capture”), extend the ends by half an image (“Face
              parameters”) and take off from a base (“Take-off and safety”): heights then become
              relative to it. In every mode, the aircraft and sensor are chosen in the panel’s
              section 1, “Aircraft and sensor”.
            </p>
          ),
        },
        {
          id: 'tipo-orbita',
          title: 'Orbit',
          body: (
            <p>
              <strong>Orbit</strong> — in the “Point of interest (POI)” section, “Mark POI” and
              click the target; in “Orbit geometry” set radius (or target GSD), levels and step, and
              the rings appear seen from the side, with the points per turn and the gimbal per
              level. Capture as photo (rings, one photo per waypoint), video (a continuous recording
              spiral, with the gimbal turning without steps) or{' '}
              <strong>several pitches (with stops)</strong>: the aircraft stops at each point and
              takes one photo per pitch (by default −45°, 0° and the gimbal limit minus 5°). In the
              summary, exports a single mission (“Export to Pilot 2”, the same button as in the
              header) or one KMZ per level (ZIP); “What goes into the KMZ” says what each file
              carries, with the WPML names. Like the face, it can take off from a base.
            </p>
          ),
        },
        {
          id: 'tipo-circular',
          title: 'Circular',
          body: (
            <p>
              <strong>Circular</strong> — a grid of overlapping circles over the same polygon as the
              Area mode (“Area to cover”: the polygon is shared; changing it here also changes the
              area mission, and it is imported in the Area tab), camera tilted and aimed at each
              circle centre, one photo per point (circlegrammetry). In “Circles”, radius and circle
              overlap set the circle count; the blue box suggests the largest overlap that does not
              add a circle (“Use …”) and the “?” next to the fields explains the sum. With too many
              circles (maximum 400), the card gives the smallest radius that fits, with a button
              that applies it. Height and forward overlap: the area’s, or its own (“Flight
              parameters”). “Flights and batteries” groups the circles into blocks, one per battery,
              and the summary exports a single mission or one KMZ per block (ZIP).
            </p>
          ),
        },
        {
          id: 'tipo-corredor',
          title: 'Corridor',
          body: (
            <p>
              <strong>Corridor</strong> — for linear infrastructure (roads, pipelines, watercourses,
              power lines). In the “Centreline and width” section, click “Draw the centreline” and
              mark the <em>centreline</em> on the map; end with “Finish” or a double click. Set the{' '}
              <strong>half-width</strong> (distance covered on each side of the centreline — the
              total width is twice that) and the number of parallel passes follows from it, the
              flight height and the side overlap: the blue box below says it. In “Flight parameters”
              choose distance or per-waypoint triggering. It is <strong>nadir only</strong>; height
              and overlaps are the area’s, or its own. In “Flights and bases”, “Split into flights:
              By battery” cuts the centreline into stretches that fit the battery; the table gives
              each flight with its base, the time on the stretch and with transit; each flight takes
              off from the nearest base and goes into its own KMZ (ZIP). With terrain loaded,
              “Follow terrain” (“Terrain” section) puts each pass over its own ground; the area and
              the corridor share one DTM.
            </p>
          ),
        },
      ],
    },
    {
      id: 'desenhar',
      title: 'Drawing and editing the area',
      body: (
        <>
          <h3>Polygon drawing</h3>
          <ul>
            <li>
              <Kbd>Click</Kbd> — adds a vertex.
            </li>
            <li>
              <Kbd>Backspace</Kbd> or <Kbd>Ctrl+Z</Kbd> — removes the last vertex (also on the face
              foot and the corridor centreline).
            </li>
            <li>
              <Kbd>Click the first vertex</Kbd> (with 3 or more) or <Kbd>Double click</Kbd> (left or
              right) — closes the polygon.
            </li>
            <li>
              <Kbd>Esc</Kbd> — cancels drawing.
            </li>
          </ul>
          <h3>Exact measures</h3>
          <ul>
            <li>
              <strong>By coordinates…</strong> (bar at the bottom of the map) — types the next
              vertex, or the first one, in PT-TM06 or degrees. It stays open, for a list.
            </li>
            <li>
              <strong>Snap to vertices</strong> — near an existing vertex or side, the cursor snaps
              to it (amber ring). <Kbd>Alt</Kbd> releases it, also while dragging a vertex; the
              button in the bar turns it off for drawing. Typed values and 45° angles take
              precedence.
            </li>
            <li>
              <strong>Reference layers</strong> (card 2) — show a cadastre, tracks or the lines of
              an earlier flight (KML, KMZ, GeoJSON or shapefile .zip), only to look at and to snap
              to. They can be hidden in the legend. They are not part of the plan or the exports,
              and are not saved: after reloading the page, load them again.
            </li>
            <li>
              <strong>Ruler</strong> (map toolbar) — two clicks give the distance and the azimuth,
              without changing the project. <Kbd>Esc</Kbd> clears the measurement.
            </li>
          </ul>
          <h3>Area editing</h3>
          <ul>
            <li>
              <Kbd>Drag a vertex</Kbd> — moves it; <Kbd>drag a midpoint</Kbd> — inserts a new
              vertex.
            </li>
            <li>
              <Kbd>Right-click a vertex</Kbd> — removes it (minimum 3).
            </li>
            <li>
              <Kbd>Click a vertex</Kbd> — selects it (amber). The <Kbd>arrow keys</Kbd> move it 1 m,
              10 m with <Kbd>Shift</Kbd>; <Kbd>Delete</Kbd> removes it; <Kbd>Esc</Kbd> deselects it.
            </li>
            <li>
              The <strong>vertex box</strong>, at the bottom of the map, has its coordinates, in
              PT-TM06 or WGS84 degrees, and the length and azimuth of the side leading to it. Type
              and press <Kbd>Enter</Kbd> or <strong>Apply</strong>: only this vertex moves.{' '}
              <Kbd>Enter</Kbd> on a selected vertex goes to the fields.
            </li>
            <li>
              <strong>Copy coordinates</strong> (in the box and in card 2) — the list of vertices,
              to paste into a spreadsheet.
            </li>
            <li>
              <Kbd>Drag the centre handle</Kbd> — moves the whole area with its zones;{' '}
              <Kbd>drag the handle above it</Kbd> — rotates it. With the focus on either, the{' '}
              <Kbd>arrow keys</Kbd> move it 1 m or rotate it 1° (10 with <Kbd>Shift</Kbd>).
              “Rotate”, in card 2, takes the angle typed. The bases stay, and the flight line
              azimuth does not change.
            </li>
            <li>
              <Kbd>Click a side</Kbd> — selects it, to make the flight lines parallel or
              perpendicular to it. Also under “Align with a side”, in card 3.
            </li>
            <li>
              <Kbd>Ctrl+Z</Kbd> — undoes the last edit of the area, the zones, the cells or the
              bases; <Kbd>Ctrl+Y</Kbd> or <Kbd>Ctrl+Shift+Z</Kbd> — redoes it, as long as you do not
              edit anything else. Flight parameters typed in the fields are not included.
            </li>
            <li>Red vertices with a warning = self-intersection; fix before exporting.</li>
          </ul>
          <h3>Exclusion zones</h3>
          <p>
            Once there is an area, <strong>Draw zone</strong> (card 2) or <strong>Zone</strong> (map
            toolbar) opens a hole in it, or marks an obstacle outside it.
          </p>
          <ul>
            <li>
              <strong>Polygon</strong> — the same gestures as the area. Starts as “No survey”: the
              aircraft may fly over it.
            </li>
            <li>
              <strong>Circle</strong> — click the centre and then at the radius distance, or type
              the radius. Starts as “No overflight”.
            </li>
            <li>
              <strong>Strip</strong> — click along a power line or a road, with the width typed.
              Starts as “No overflight”.
            </li>
          </ul>
          <p>
            Zones, imported ones included, are edited like the area; the bin in the card deletes
            them and <Kbd>Ctrl+Z</Kbd> undoes. A zone does not touch another one: a vertex on
            another zone, or on the outline from inside, moves back half a metre.
          </p>
          <p>
            A house between the base and the block, or a power line across the area, is drawn where
            it is. <strong>Outside the area</strong>, or across its outline, the zone is kept whole
            and is always “No overflight”; the card says how far away it is. Draw the power line as
            far as it goes: the route may go around the end of the zone. These zones do not move
            with the area and stay when you draw another one; “Clear area” deletes them.
          </p>
          <p>
            <strong>Import zones</strong> (card 2) adds the polygons of a file to the existing area.
            They come in as “No survey”; to keep the route from flying over them, turn on{' '}
            <strong>Mark as no overflight</strong> before adding them: only then do those outside
            the area go in too, and those that stick out go in whole. The notice on the map counts
            the clipped, outside and refused ones. Lines and points give no zone: draw a strip.
          </p>
          <p>
            With <strong>Terrain follow</strong> on, the links between lines and the transit to and
            from the base go around a “No overflight” zone, inside or outside the area. This is for
            the Area mode only: in the others, the route does not go around zones. Take off next to
            the base mark: the aircraft flies straight from where it takes off. A return in
            mid-flight (signal lost, low battery) is also straight, and may go over the zone.
          </p>
          <p>
            In centre-point mode, the <strong>N×M grid</strong> replicates the shape in columns ×
            rows.
          </p>
        </>
      ),
    },
    {
      id: 'voos',
      title: 'Flights and bases',
      children: [
        {
          id: 'divisao',
          title: 'Split into flights',
          body: (
            <>
              <p>
                <strong>Lines</strong> — cuts the serpentine by maximum area (long lines).
              </p>
              <p>
                <strong>Battery</strong> — blocks sized by the{' '}
                <strong>usable time per flight</strong> (including transit from a base at a block
                corner, and the “Max. side (VLOS)”). Pick the battery type and adjust the usable
                time for the day’s conditions; it already includes the reserve you land with,
                nothing more is deducted. Blocks are rectangular and follow the flight lines,
                clipped to the area, in the fewest flights of similar duration; when equal squares
                serve better, the squares are kept. A project saved by a version with another split
                opens with today’s, and card 1 asks you to review the blocks.
              </p>
              <p>
                <strong>Tiles</strong> — squares of manual size over the polygon, parallel to the
                flight lines or at the chosen orientation.
              </p>
              <p>
                <strong>Buffer</strong> (under “Flight lines, trigger and camera”, 0 to 30 %) — with
                the area split, it is read per block and never on the whole area: each block grows
                by half the percentage of its side on each side, and two neighbouring blocks fly
                that percentage of the side in common (on a 500 m block, 10 % is 25 m on each side
                and 50 m in common), for the adjustment between the lines of different flights. The
                block size by battery already counts it.
              </p>
              <p>
                <Kbd>Click a cell</Kbd> — disables/enables it · <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> —
                undoes the last edit of the area, the cells or the bases (add, drag, remove, radius,
                assign, propose), in order.
              </p>
            </>
          ),
        },
        {
          id: 'bases',
          title: 'Take-off bases',
          body: (
            <>
              <p>
                Set the <strong>base at the actual take-off location</strong> — WPML heights are
                relative to it; with several bases, each block takes off from its base’s zone.
              </p>
              <p>
                <strong>Bases</strong> — “Set base” adds A, B, C... (drag to move; remove it in its
                detail, in the table of card 5). “Propose bases” covers the blocks no base sees
                within VLOS range, without touching yours. With terrain it prefers{' '}
                <strong>flat or high</strong> sites with a clear radio link: the take-off zone must
                keep at least half its radius, each block needs a clear radio link (Fresnel zone,
                with the mission’s vegetation) over 95 % of its points, and among the sites that
                qualify the best radio, the best view, the highest and the flattest win; it also
                looks at the terrain high points around the blocks. It never picks a low site: a
                small relative height from a high base is left to the preflight warning. It runs in
                slices (“Proposing bases… N %”, with “Cancel”). Each base is a <strong>zone</strong>{' '}
                (100 m in Settings): its blocks’ heights refer to the zone’s lowest elevation, and
                taking off anywhere in it you fly between 0 and +X m above plan. Flights are
                numbered by base: A-1, A-2, B-3. To move a block to a base, select it (its marker on
                the map, or “Assign blocks to this base” in its detail, in the table of card 5) and
                click the block (its label or its cell); a second click leaves it there, Esc or
                another click on the marker deselects. With no base selected, a click enables or
                disables the cell. When the split is redone (angle, size, battery, edited area),
                each new block inherits the hand-picked base of the old block covering at least half
                of it, and is disabled if the disabled ones cover two thirds; what does not carry
                over is reported in cards 5 (Bases and safety) and 4 (Split into flights). If the
                area is replaced by another (less than half in common), nothing carries over.
              </p>
            </>
          ),
        },
        {
          id: 'zona',
          title: 'Take-off zone',
          body: (
            <p>
              Each base is marked as a point, but in the field you take off 20–100 m from it. So
              each base is a <strong>zone</strong> of radius r: 100 m by default (Settings), or its
              own radius from 0 to 500 m in the base’s detail, in the table of card 5. Planning
              takes the worst case: the heights of the base’s blocks refer to the{' '}
              <strong>lowest</strong> elevation of the zone (the centre and rings every 10 m in 16
              directions), and taking off anywhere in it you fly between 0 and +gain metres above
              the plan (gain = highest − lowest elevation). Near a cliff, the radius shrinks to the
              largest ring with at most 10 m of relief (the maximum in Settings) and the preflight
              warns. Visual range and transit are measured from the zone’s worst point: the block’s
              farthest vertex plus r. On the map, the selected base (a click on its marker) shows
              the zone filled and, if it was reduced, the requested radius dashed — the same scheme
              as in Settings.
            </p>
          ),
        },
        {
          id: 'atribuir',
          title: 'Assigning blocks to a base',
          body: (
            <p>
              <strong>Assign blocks to this base</strong> — by hand: press “Assign blocks to this
              base” in the base’s detail (it opens in its row, in the table of card 5), or click its
              marker on the map, and click on the map the blocks you want to move to it, one by one
              (their label or their area); clicking a block that is already its own leaves it there.
              “Done” or Esc ends. Nothing changes by itself: only the clicked blocks. A block beyond
              VLOS range from the base moves anyway, and the preflight warns. Ctrl+Z undoes one
              click at a time.
            </p>
          ),
        },
        {
          id: 'bacias',
          title: 'Viewsheds',
          body: (
            <p>
              <strong>Viewsheds</strong> — with bases, blocks and terrain, each block is seen from
              the <strong>best point of its base’s zone</strong> (at the eye height in Settings; the
              panel and the sheet say where to stand, “eyes 90 m E of the base”; with vegetation
              added, the base point) on a 25 m grid, at the height the aircraft flies there. Orange:
              behind the terrain; yellow hatch: in sight, but the terrain enters 60 % of the radio
              Fresnel zone (2.4 GHz, from the controller antenna) and the link may drop. The
              preflight warns per flight from 5 % of the block. A DTM and the global terrain have no
              trees, buildings or spoil heaps: add them in “Vegetation and obstacles” (per mission,
              beyond 30 m from the base) or import the team’s DSM and mark “This file is: DSM”. The
              layer is switched with “Show on the map”, in the “Viewsheds” box of card 5, or in the
              map’s layer control, and remembered on this device.
            </p>
          ),
        },
      ],
    },
    {
      id: 'relevo',
      title: 'Terrain, 3D view and profile',
      body: (
        <>
          <p>
            There is no mission without terrain: the global terrain (~30 m) downloads as soon as the
            area, axis, face or orbit is defined, and retries if it fails. With no terrain under the
            route, export is blocked. With “Follow terrain”, each waypoint gets the height that
            keeps the AGL constant.
          </p>
          <p>
            For maximum accuracy, import a <strong>DGT LiDAR DTM GeoTIFF</strong> (50 cm/2 m) — only
            the window covering your area is read, even from multi-GB files.
          </p>
          <p>
            The <strong>3D view</strong> shows the flight lines at their true height over the
            terrain (mouse orbit, vertical exaggeration).
          </p>
          <p>
            The <strong>elevation profile</strong> shows the terrain under the route and the flight
            altitude, for the whole route or one flight at a time; the{' '}
            <strong>minimum clearance</strong>, where the flight passes closest to the terrain, is
            highlighted: green from 30 m, amber from 15 to 30 m and red below 15 m.
          </p>
        </>
      ),
    },
    {
      id: 'mapa',
      title: 'Legend and metrics',
      body: (
        <>
          <p>
            The <strong>Legend</strong>, in the bottom corner of the map and in the top corner of
            the 3D view, says what each layer is, with the symbol the map draws (in the 3D view, in
            the scene’s colours, with the terrain elevation scale and the vertical exaggeration),
            and shows or hides each one with its switch (lines, photos, bases, GCPs…; on the map,
            also the viewsheds). With the area split into cells (mosaic or grid), where two
            neighbouring blocks fly the same line — the buffer and the line extensions — the line is
            striped in both their colours, with the same thickness and 45° cuts: that is the overlap
            between blocks; elsewhere, each block stays solid.
          </p>
          <p>
            The <strong>Metrics</strong>, in a card on the right of the map, appear once there is a
            plan: the longest flight against the battery’s usable time (with a bar) and the quality,
            flight and operation of the open tab. The arrow collapses the card into a button with
            the GSD and the flights; on a narrow map it starts collapsed, and the choice is kept on
            this device. When you import an area or open a project, the map frames it below the
            drawing bar and to the left of the open card. With the area split into flights and the
            bases set, below the metrics is the <strong>Operation of the day</strong> button (the
            flights and the total time), which opens the field-day panel in their place.
          </p>
        </>
      ),
    },
    {
      id: 'operacao',
      title: 'Operation of the day and tablet',
      body: (
        <>
          <p>
            The <strong>Operation of the day</strong> opens from the button below the metrics, with
            the area split into flights and the bases set, and sits on the right of the map; while
            it is open, the metrics and the parameters panel are tucked away and the map shows only
            the mission. ✕ or <Kbd>Esc</Kbd> closes it. At the top, the battery sets needed against
            those of the team (“Set in the settings”), the total time with transit (and the mission
            time) and the longest flight against the usable time. Then <strong>Next</strong>: the
            first flight not yet done, with its base, the time with transit, the share of the
            battery, the furthest distance from the base and the take-off zone (amber when it was
            reduced); <strong>Show on the map</strong> frames the block and the base, and{' '}
            <strong>Mark done</strong> marks it as done. The <strong>Order of the day</strong> has
            one row per flight, in flying order (A-1, B-2, …), with the base and its sets, the bar
            of the time in the block and of the transit (lighter) against the usable time, with a
            tick at 90 %, the percentage and the furthest distance from the base; the row’s box
            marks and unmarks the flight, and the base shows it on the map. On the map, the flight
            in focus gets the block outline, a ring on the base and its label, and each flight done
            a tick. “Adjust the usable time” opens section 4 of the panel, where the usable time per
            flight is set for the day’s wind and cold.
          </p>
          <p>
            A flight is done when it has an <strong>End time</strong> in the field checklist’s{' '}
            <strong>Flight log</strong>: <strong>Mark done</strong> writes the current time there
            and unmarking clears it; when the log does not have the plan’s rows yet, they are added
            first, as “Import plan blocks” does. The panel and the checklist use the same log, kept
            in this browser with the mission’s checklist: what is marked in one shows in the other.
          </p>
          <p>
            Changing the area changes the lines, and a flight done with other lines is to be flown
            again. Before that happens, the app says how many flights done would be lost and asks
            whether to go on; <Kbd>Esc</Kbd> cancels, and the area stays as it was. The height, the
            spacing and the split do not ask: setting the value back marks the flights as done
            again.
          </p>
          <p>
            On a narrow screen (a tablet, up to 1179 px wide) the header fits on one line, with 44
            px buttons: the app name only as the icon, and the settings, help and language in the{' '}
            <strong>⋮</strong> menu (on an upright tablet, the views too). The parameters panel is a
            sheet that collapses with the button next to the mode name; the <strong>Panel</strong>{' '}
            button at the bottom of the mode bar shows and hides it on any screen, and choosing a
            mode shows it. The metrics start collapsed into a button.
          </p>
        </>
      ),
    },
    {
      id: 'exportar',
      title: 'Export',
      children: [
        {
          id: 'kml',
          title: 'Area and block KML',
          body: (
            <>
              <p>
                <strong>Export area KML</strong> (at the end of card 7 and under the export button’s
                arrow) — the KML counterpart of the mission button, on the same rule: with the area
                in one flight, the area polygon; in several flights, the block KMLs in a ZIP, in one
                folder per base with bases (the same as “Blocks by base (KML, ZIP)”) and all loose
                without them (the same as “All blocks (KML, ZIP)”); the label says “(ZIP)” and the
                tooltip says which.
              </p>
              <p>
                <strong>Area KML</strong> — the outer ring of the polygon only, to draw the mission
                in Pilot 2: holes, secondary parts and disabled cells are left out (the button says
                so); it is what “Export area KML” writes with the area in one flight, and with the
                area in several flights it is apart, under the export button’s arrow, as “Area
                polygon (KML)”. GCPs have their own KML, and bases, zones and blocks the “Bases and
                blocks (KML)”.
              </p>
              <p>
                <strong>Block KMLs</strong> — one KML per block, the polygon only, for a Pilot 2
                mapping mission (the controller plans the route: check height, line angle and time):
                “All blocks (KML, ZIP)” (…_kml.zip, all loose) or “Blocks by base (KML, ZIP)”
                (…_kml-por-base.zip, one folder per base, with mapa/ holding the base, the zone and
                the blocks).
              </p>
            </>
          ),
        },
        {
          id: 'wpml',
          title: 'WPML (KMZ) and flights',
          body: (
            <>
              <p>
                <strong>WPML (KMZ)</strong> — executable mission with waypoints and automatic camera
                triggering; with blocks active it generates a ZIP with one KMZ per flight, each
                named after its flight (mission_area-tf_A-1.kmz, which is what Pilot 2 shows), in
                flight order.
              </p>
              <p>
                <strong>Export flights</strong> (card 7, Summary and export) — two matching pairs,
                KMZ and KML. KMZ: “All flights (KMZ, ZIP)” (…_voos.zip, all loose), “Flights by base
                (KMZ, ZIP)” (…_voos-por-base.zip, one folder per base: with several pilots, each
                takes the folders of their bases) or “One flight (KMZ)”; KML: each block’s polygon,
                all or by base (above). The header export button is a split button: its main part is
                the one at the end of card 7, the same button (with bases it downloads the ZIP by
                base, without bases the one with all flights, and the tooltip says which); the{' '}
                <strong>arrow</strong> next to it opens “Export area KML” (and, with the area in
                several flights, “Area polygon (KML)”), in every tab, and the other exports of the
                open tab, with the panel’s names, tooltips and actions — in the area, with the area
                split into flights, those of “Export flights” (except “One flight”, which needs the
                flight to be chosen); in the orbit, the KMZ per level; in the circular mode, the KMZ
                per block. The field checklist carries, under “Sheets by base”, an A4 sheet per
                base: coordinates with a QR code that opens the point in the phone’s maps, zone,
                reference elevation, flights with their files, batteries, the critical take-off
                items and the flight log to fill in by hand; it opens from the base’s card and
                prints one by one or all at once (“Print the N sheets”, one page per base; a base
                with many flights, which does not fit on a page even in smaller type, prints on
                several, numbered in the footer, with the flights table split between rows). The
                checklist’s flight log takes the times the planner marks, even with the checklist
                open in another browser tab; keep a single checklist open at a time: two open ones
                overwrite each other’s other entries. The report carries a sheet per base; “Bases
                and blocks (KML)” takes the bases, zones and blocks labelled with their flight to
                Google Earth or a phone. In the report, each base takes one line of the “Flights by
                base” table, with what every flight shares above it, and the full sheets open from
                the button below it; the report prints on A4, on white, without the top bar.
              </p>
            </>
          ),
        },
        {
          id: 'disparo',
          title: 'Manual and per-waypoint trigger',
          body: (
            <>
              <p>
                <strong>Manual trigger interval</strong> (card 3, “Flight lines, trigger and camera”
                drawer, “Trigger and camera” group) — in metres with “Distance” and “Waypoint”, in
                seconds with “Time”; the panel shows the resulting forward overlap and the file
                carries the typed value. <strong>Aircraft heading: fixed</strong> — every waypoint
                with the same heading, for obliques always facing the same way.
              </p>
              <p>
                <strong>Per-waypoint trigger</strong> — with “Trigger by: Waypoint”, each line is
                densified into waypoints at equal steps ≤ interval and every one carries a
                take-photo action (no distance trigger); the overshoot takes no photos. With “Follow
                terrain”, the photo points become part of the terrain-following route and each one
                takes the profile height at that spot. “Stop at waypoints” chooses between stopping
                only at line corners (default) or at every point.
              </p>
            </>
          ),
        },
        {
          id: 'projecto',
          title: 'Saving the project',
          body: (
            <>
              <p>
                The project auto-saves in the browser; use “Save/Open project” to archive it as a
                file. They are in card 1 and in the <strong>project menu</strong>, the mission name
                in the header, with “Rename”; next to the name, “saved”, or “not saved” when the
                browser refuses the automatic save. A file that does not open says why in card 1
                and, when opened from the project menu, also below the header.
              </p>
              <p>
                <strong>Reset everything</strong>, in the same two places, starts over: the name,
                the aircraft and sensor, the area, the GCPs, the bases, the parameters, the other
                modes, the terrain, the flight log and the checklist of the mission go back to the
                start. Settings, mission templates and the language stay. It asks first; “Undo”,
                below the header, or <Kbd>Ctrl+Z</Kbd> bring everything back, as long as nothing in
                the new project changes. At the first change, or when the notice is closed, the
                reset is final: <Kbd>Ctrl+Z</Kbd> never deletes work done after it. Switching modes
                does not count. “Clear area”, in card 2, only deletes the area.
              </p>
            </>
          ),
        },
      ],
    },
    {
      id: 'seguranca',
      title: 'Safety actions',
      body: (
        <p>
          <strong>Safety actions</strong> (card 5 of the area; in the other modes, in a box that
          opens, under “Take-off and safety” in the face and the orbit and “Return and safety” in
          the corridor and the circular mode; the same for all) —{' '}
          <strong>At the end of the mission</strong>: return to home (RTH, the default), hover at
          the last point, land in place or go back to the first waypoint.{' '}
          <strong>Signal loss</strong>: stop the mission and return home (the default), land or
          hover; or continue the mission to the end without control (then the end action). They go
          into the KMZ of every flight, are kept in the project and listed in the field checklist;
          check in Pilot 2 that the return height clears the terrain. The{' '}
          <strong>take-off safety height</strong> and the <strong>return (RTH) height</strong> can
          be typed; empty, they are automatic (30 m; above the highest point of each flight, at
          least 100 m).
        </p>
      ),
    },
    {
      id: 'preflight',
      title: 'Preflight',
      body: (
        <p>
          The <strong>preflight</strong> (the pill in the header) opens its list over the map:
          blockers first, then warnings and, collapsed, the notes (click “Notes” to open them). An
          item’s button fixes it, asks for a click on the map or opens the right card; if it changes
          a parameter, its name says so. Repeated warnings of the same kind (the zone reduced at
          several bases, flights far from their base) are gathered in a table, one row per base or
          flight. It closes with ✕ or <Kbd>Esc</Kbd>.
        </p>
      ),
    },
    {
      id: 'avisos',
      title: 'Warnings you must understand',
      body: (
        <>
          <p>
            <strong>“Standoff not verified against the terrain”</strong> (face mode) — without an
            imported local GeoTIFF, nothing validates the distance to the face: global tiles (~30 m)
            lack resolution at wall scale. “Import a GeoTIFF in Area and terrain”, in the warning
            itself, opens the Area tab. With a local DTM/DSM loaded, the app checks vertical and
            along-heading clearance and lists conflicting passes — raising the standoff clears it.
          </p>
          <p>
            <strong>“Split passes”</strong> (corridor) — where the centreline curves tighter than a
            pass's distance from it, the offset line would fold back on itself and the aircraft
            would fly a loop. The app splits the pass into runs instead of flying it folded, and
            reports how many split. Coverage there is narrower than the band drawn on the map, which
            always shows the <em>requested</em> width: ease the bend or reduce the half-width if you
            need continuous coverage.
          </p>
          <p>
            <strong>“GSD (frame centre)”</strong> — with an oblique gimbal the displayed GSD uses
            the slant range to the image centre (at −60° it is ~15 % worse than nadir); the upper
            frame edges are worse still. Line spacing stays nadir-based on purpose — the error is
            conservative (real overlap ≥ requested).
          </p>
          <p>
            <strong>LiDAR over terrain</strong> — where the ground rises the swath narrows. The
            preflight blocks when ground is left unscanned and warns below 20% side overlap at the
            worst point; the buttons follow the terrain or tighten the lines. This is not checked in
            the corridor.
          </p>
        </>
      ),
    },
    {
      id: 'configuracao',
      title: 'Settings',
      body: (
        <p>
          <strong>Settings</strong> (gear in the header), in four sections with an index (aircraft
          and batteries, take-off zone, pilot, file and data) — per aircraft, the VLOS range and the
          battery types with the usable time per set and how many sets the team has (to flag
          missions that need more flights); the eye (1.7 m) and controller (1.5 m) heights for the
          viewsheds; stored in the browser, exported and imported as a file.
        </p>
      ),
    },
    {
      id: 'mudou',
      title: 'What changed',
      body: (
        <>
          <p>
            The project records the application version; when reopened with a newer one, card 1
            lists what changed in the plan since then (the square or flight with the same label may
            no longer be the same one). The same list:
          </p>
          {whatChanged('en')}
        </>
      ),
    },
    {
      id: 'acerca',
      title: t('help.about'),
      children: [
        {
          id: 'aplicacao',
          title: 'The application',
          body: (
            <p>
              Drone mapping mission planner: photogrammetry and LiDAR grids, battery-based block
              splitting, terrain following, GCP planning and KML/WPML export optimised for DJI Pilot
              2 (Mavic 3E, Matrice 4T, M300 RTK + P1 and custom profiles).
            </p>
          ),
        },
        {
          id: 'dados',
          title: 'Data and services',
          body: (
            <ul>
              <li>Satellite imagery and labels © Esri · OpenStreetMap contributors.</li>
              <li>
                Administrative boundaries: CAOP © Direção-Geral do Território, Portugal (CC-BY 4.0).
              </li>
              <li>Global elevation: Terrarium terrain tiles (Mapzen/AWS Open Data).</li>
              <li>
                High-resolution DTM: LiDAR survey of mainland Portugal © DGT (CC-BY 4.0), via
                GeoTIFF import.
              </li>
            </ul>
          ),
        },
        {
          id: 'aviso',
          title: t('disc.title'),
          body: (
            <>
              <p>
                This tool supports planning but does not replace validation in DJI Pilot 2 nor
                compliance with applicable UAS rules (Open category: max. 120 m AGL and visual line
                of sight). The pilot is always responsible for the operation. Check restriction
                zones and required authorisations before flying.
              </p>
              {onShowDisclaimer && (
                <button type="button" onClick={onShowDisclaimer} className={DISCLAIMER_LINK}>
                  Read the full disclaimer
                </button>
              )}
            </>
          ),
        },
      ],
    },
  ]
}
