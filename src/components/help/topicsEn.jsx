// Ajuda: os tópicos em inglês.
import { DISCLAIMER_LINK, Kbd, whatChanged } from './shared.jsx'
import { MIN_WAYPOINT_DIST_M } from '../../mission/limits/terrain.js'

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
            Pick the <strong>aircraft and sensor</strong> and set the flight height (or the GSD),
            speed and overlaps.
          </li>
          <li>
            Define the <strong>area</strong>: draw it with the bar over the map (polygon; rectangle,
            from two points on one side plus the depth, or from the centre; or square, from the
            centre), or import KML/GeoJSON/Shapefile (card 2). The “First steps”, over the map, say
            what is missing until the export.
          </li>
          <li>
            If there are obstacles or places to avoid, mark the <strong>exclusion zones</strong>{' '}
            (“Zone”, in the bar over the map, or “Draw zone”, in card 2).
          </li>
          <li>
            Check the <strong>terrain</strong> (card 2: the global terrain downloads on its own, or
            import a DTM; no terrain, no export) and, if you wish, set the <strong>base</strong>{' '}
            (“Set base”, in card 5 or in the bar over the map, where it reads “Base”), split into{' '}
            <strong>blocks</strong> and plan <strong>GCPs</strong>.
          </li>
          <li>
            Read the <strong>preflight</strong>, in the header: blockers prevent the export,
            warnings say what can go wrong.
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
        <>
          <p>
            In “Area” and “Geophysics” the panel is a column of seven cards numbered in work order.
            Some have more options in a drawer next to the panel, over the map, opened from the
            button at the end of the card.
          </p>
          <ul>
            <li>
              <strong>1 Mission</strong> — name, project, aircraft, sensor, RTK, survey type. Drawer
              “More aircraft options”, with the “Custom” aircraft: the custom sensor and the WPML
              enums.
            </li>
            <li>
              <strong>2 Area and terrain</strong> — import, rotate and clear the area, the exclusion
              zones, the coordinates, the reference layers and the terrain. With a rectangle or a
              square, also the shape size. Drawer “Vertical datum and more options”: the block grid
              of the rectangle or square, the slope suggestion and the terrain source.
            </li>
            <li>
              <strong>3 Flight parameters</strong> — height, speed, overlaps (with a LiDAR, the side
              overlap and the wanted density), line direction, buffer, line overshoot and terrain
              following, which is on in a new mission, with a sentence giving the distance between
              lines and between photos, or the density. Drawer “Passes, camera and trigger”: Smart
              Oblique, crosshatch, tie line, gimbal, align with a side, manual spacing, vertical
              tolerance, trigger and heading; with a LiDAR it only has what that sensor uses. Its
              button highlights what was changed. In “Geophysics”, the card shows the objective, the
              height, the spacing, the speed, the line direction and the calibration flight. When
              closed, the groups “Calculate height and spacing” and “Align with structures or a
              side” and the drawer “Control lines, margin and times” show the changed values.
            </li>
            <li>
              <strong>4 Split into flights</strong> — how the mission is cut into batteries. Drawer
              “Cells and block orientation”, with “Tiles” or “Battery”: it also has “Undo” and
              “Redo”.
            </li>
            <li>
              <strong>5 Bases and safety</strong> — the table of bases (base, flights, zone,
              elevation), the viewsheds and the safety actions. A base’s row opens its detail: zone
              radius, flights, view, “Assign blocks to this base” (or, with no blocks yet, “Show the
              zone on the map”) and remove.
            </li>
            <li>
              <strong>6 Extras</strong> — “Ground control points (GCP)” and “Inspection points”,
              each under its own button.
            </li>
            <li>
              <strong>7 Summary and export</strong> — the mission’s figures and the files.
            </li>
          </ul>
          <h3>Opening and closing</h3>
          <p>
            The cards open and close on their title, one at a time; closed, each shows the
            essentials on one line (e.g. “451.96 ha · global terrain (~30 m)”). At first card 2 is
            open and, when the area arrives, card 3, unless you have already opened another; the one
            you leave open (or none) is remembered on this device. A closed card opens by itself
            when it has something to show — a project that does not open or was saved by an earlier
            version (1); an error, a warning or the coordinate question when importing the area, or
            drawing it (2); placing a base or picking it on the map (5); placing inspection points
            (6) —, without changing what is remembered. Only one drawer is open at a time; ✕ or{' '}
            <Kbd>Esc</Kbd> closes it.
          </p>
          <p>
            The other modes use the same look, also with one section open at a time. In all of them,
            the “?” next to a field or a heading opens its explanation underneath; warnings, states
            and this mission’s values are always in view.
          </p>
        </>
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
              polygon; includes the 3D crosshatch with “Extra nadir pass (orthomosaic)”, “Smart
              Oblique” with the P1 and the M4T (five directions in a single grid; Pilot 2 lays out
              the lines) and <strong>inspection points</strong> as an extra layer: place them on the
              map (“Place inspection points”, under the “Inspection points” button of card 6 or in
              the bar over the map, where it reads “Inspection”), edit label/heading/pitch/photo,
              reorder by drag or “Suggest order”, and export as a mission of its own.
            </p>
          ),
        },
        {
          id: 'tipo-geofisica',
          title: 'Geophysics',
          body: (
            <>
              <p>
                <strong>Geophysics</strong> — the survey with the MagDrone R3 magnetometer, on the
                Matrice 300 RTK or the Matrice 400. It uses the cards of “Area” and picks the sensor
                and the “Battery” split by itself. “Follow the terrain” is mandatory: without it,
                the export is blocked.
              </p>
              <ul>
                <li>
                  <strong>Objective</strong> (card 3) — a sentence says whether the height and the
                  spacing are suitable. In “Calculate height and spacing”, give the “Smallest
                  source”: the app proposes both values, and only the “Apply height and spacing”
                  button applies them.
                </li>
                <li>
                  <strong>Control lines</strong> — perpendicular to the survey lines, to level the
                  data. They are in the “Control lines, margin and times” drawer.
                </li>
                <li>
                  <strong>Calibration flight</strong> — a figure of eight on the headings of the
                  lines and the control lines. Mark the centre with “Mark on the map”, at a point
                  where the magnetic field varies little; with no point, the mission is exported
                  without it.
                </li>
              </ul>
              <p>
                With bases marked, the calibration is a <strong>separate flight</strong>, the first
                in the list: it takes off from the base nearest to the figure and returns to it. Do
                take off from that base, because the heights count from the ground there. If the
                figure cannot be seen whole from the base, the preflight warns and offers{' '}
                <strong>Take off from the calibration point</strong>: you take the aircraft to that
                point and take off there. With no bases, the figure goes at the start of the first
                flight; with “Tiles” or an imported grid it stays out of the mission, and card 3
                says so and exports it separately. On the map the figure is drawn in magenta, with
                the name of its flight; dashed, if it stays out of the mission. The point can also
                be typed as coordinates, under “More options” in card 3. For the other field days,
                “Export only the calibration flight (KMZ)” gives it on its own.
              </p>
            </>
          ),
        },
        {
          id: 'tipo-face',
          title: 'Face',
          body: (
            <p>
              <strong>Face</strong> — in the “Foot of the face” section, click “Draw” and mark the
              foot of the face on the map (the drawing direction defines left/right, and the “Flight
              side” is chosen there), or import it from a file and confirm the flight side; end with
              “Finish” or a double click. In “Face parameters” set height, standoff, overlaps and
              minimum clearance: the blue box below gives the passes, the vertical step and the GSD
              on the face, and the preview shows the offset flight line and the headings. No pass
              drops below the 5 m safety floor — at short standoffs the image is narrow and the
              panel warns about the part left uncovered at the foot of the face. Exports with a
              fixed heading and one photo per waypoint. On a face with corners, the extra photos sit
              on an arc around the edge (outside) or spread before and after the vertex (inside). It
              can wait at each photo (hover action) and take several pitches at each point
              (“Capture”), extend the ends by half an image (“Face parameters”) and take off from a
              base (“Take-off and safety”): heights then become relative to it. In every mode, the
              aircraft and sensor are chosen in the panel’s section 1, “Aircraft and sensor”.
            </p>
          ),
        },
        {
          id: 'tipo-orbita',
          title: 'Orbit',
          body: (
            <p>
              <strong>Orbit</strong> — in the “Point of interest (POI)” section, “Mark POI” and
              click the target; in “Orbit geometry” set radius (or “Target GSD at range”), levels
              and step, and the rings appear seen from the side, with the points per turn and the
              gimbal per level. Capture as photo (rings, one photo per waypoint), video (a
              continuous recording spiral, with the gimbal turning without steps) or{' '}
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
              area mission, and it is imported here or there), camera tilted and aimed at each
              circle centre, one photo per point (circlegrammetry). In “Circles”, radius and circle
              overlap set the circle count; the blue box suggests the largest overlap that does not
              add a circle (“Use …”) and the “?” next to the fields explains the sum. With too many
              circles (maximum 400), the card gives the smallest radius that fits, with a button
              that applies it. Height and forward overlap: the area’s, or its own (“Flight
              parameters”). “Flights and batteries” groups the circles into blocks, one per battery,
              and “Export to Pilot 2” downloads one KMZ per block, in a ZIP. “Export the route in a
              single KMZ” is kept apart: it does not fit one battery, and the mission is resumed on
              the remote controller after the swap.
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
              mark the <em>centreline</em> on the map (end with “Finish” or a double click), or
              import it from KML, KMZ, GeoJSON or SHP (.zip): with several lines, the longest one is
              used. Set the <strong>half-width</strong> (distance covered on each side of the
              centreline — the total width is twice that) and the number of parallel passes follows
              from it, the flight height and the side overlap: the blue box below says it. In
              “Flight parameters” choose distance or per-waypoint triggering. It is{' '}
              <strong>nadir only</strong>; height and overlaps are the area’s, or its own. In
              “Flights and bases”, “Split into flights: By battery” cuts the centreline into
              stretches that fit the battery, counting the way out and back to the base if any is
              marked; the table gives each flight with its base, the time on the stretch and with
              transit; each flight takes off from the nearest base and goes into its own KMZ (ZIP).
              With terrain loaded, “Follow the terrain” (“Terrain” section) puts each pass over its
              own ground; the area and the corridor share one DTM.
            </p>
          ),
        },
      ],
    },
    {
      id: 'desenho',
      title: 'Drawing the area and the zones',
      children: [
        {
          id: 'desenhar',
          title: 'Drawing the area',
          body: (
            <>
              <p>
                The shapes are in the bar over the map: <strong>Polygon</strong>,{' '}
                <strong>Rectangle</strong> and <strong>Square</strong>. An area can also be
                imported, in card 2.
              </p>
              <h3>Polygon</h3>
              <ul>
                <li>
                  <Kbd>Click</Kbd> — places a vertex.
                </li>
                <li>
                  <Kbd>Click the first vertex</Kbd> (with 3 or more), <Kbd>Double click</Kbd> (left
                  or right) or “Finish” — closes the polygon.
                </li>
                <li>
                  <Kbd>Backspace</Kbd> or <Kbd>Ctrl+Z</Kbd> — removes the last vertex.
                </li>
                <li>
                  <Kbd>Esc</Kbd> — cancels the drawing.
                </li>
              </ul>
              <p>
                With an area already on the map, it stays in the project, dimmed, until you finish
                the new one: anything saved or exported meanwhile is the previous one. Cancelling
                leaves it as it was; finishing replaces it, and one <Kbd>Ctrl+Z</Kbd> brings the
                previous one back.
              </p>
              <p>
                An area needs at least 25 m² and a width of 1 m. With the vertices almost in line it
                is not finished, and the drawing stays for you to fix.
              </p>
              <h3>Rectangle by one side</h3>
              <ol>
                <li>
                  Click two points for the first side, the baseline: along a road or a structure,
                  for example.
                </li>
                <li>
                  Pull it to the side you want and click: that is the depth. It can also be typed,
                  with <Kbd>Enter</Kbd> at the end; “Other side”, in the measures bar, swaps the
                  side.
                </li>
              </ol>
              <p>
                <Kbd>Backspace</Kbd> goes one step back. Each side is at least 10 m.
              </p>
              <h3>By the centre</h3>
              <p>
                With the “Rectangle” tool open, <strong>By the centre</strong>, in card 2, places it
                around a point: click the centre and set the size in the card. The choice lasts
                until you close the page. The square is always placed by its centre.
              </p>
              <p>
                While the area is a rectangle or a square, card 2 has the length, the width (or the
                side), the orientation and the quick sizes. The drawer has the{' '}
                <strong>block grid</strong>, which repeats the shape in columns × rows.
              </p>
            </>
          ),
        },
        {
          id: 'medidas',
          title: 'Exact measures while drawing',
          body: (
            <>
              <p>
                While you draw, the distance and azimuth of the current side are shown next to the
                cursor. The measures bar, at the bottom of the map, gives the perimeter and the
                area. With bases marked, you also see how far the aircraft stays in sight of each
                one, and the distance to the nearest.
              </p>
              <ul>
                <li>
                  <strong>Typing the distance</strong> — with a vertex placed, type the metres and
                  point the direction with the mouse; <Kbd>Enter</Kbd> places the vertex.
                </li>
                <li>
                  <strong>Typing the azimuth</strong> — <Kbd>Tab</Kbd> switches between the distance
                  and the azimuth. Both fields are also in the bar, with “Place vertex”, for working
                  without a mouse.
                </li>
                <li>
                  <strong>45° angles</strong> — with <Kbd>Shift</Kbd> held, or with the button in
                  the bar, the side snaps to multiples of 45° from the previous one: that gives
                  right angles and parallel sides. The first side counts from north.
                </li>
                <li>
                  <strong>By coordinates…</strong> — types the next vertex, or the first one, in
                  PT-TM06 or WGS84 degrees. It stays open, for a list, and the map shows each
                  vertex.
                </li>
                <li>
                  <Kbd>Backspace</Kbd> first deletes what you typed; then, the last vertex.{' '}
                  <Kbd>Enter</Kbd> with nothing typed finishes the drawing.
                </li>
              </ul>
              <p>
                The same measures serve the exclusion zones, the corridor centreline and the foot of
                the face. For a circle, the number typed is the radius. The arrow in the bar
                collapses it to the distance and the azimuth; what you type still counts.
              </p>
              <h3>Distances and coordinates</h3>
              <p>
                Distances, arrow steps, rectangle measures and areas are worked out on a sphere,
                like those of the flight plan. PT-TM06 coordinates come from a projected ellipsoid.
                So in mainland Portugal, 1000 m typed to the north are 998 to 999 m in the
                coordinates, and to the east 1002 to 1003 m. The azimuth counts from true north,
                which is up to 1.3° away from the PT-TM06 grid north. For an exact measure, type the
                coordinates.
              </p>
            </>
          ),
        },
        {
          id: 'prender',
          title: 'Snapping, reference layers and ruler',
          body: (
            <>
              <h3>Snap to vertices</h3>
              <p>
                Near an existing vertex or side, the cursor snaps to it (amber ring), both while
                drawing and while dragging a vertex. <Kbd>Alt</Kbd> releases it while held; “Snap to
                vertices”, in the measures bar, turns it off for drawing. Typed values and 45°
                angles take precedence.
              </p>
              <h3>Reference layers</h3>
              <p>
                In card 2, they show a file on the map only to look at and to snap to: a cadastre,
                tracks, the lines of an earlier flight (KML, KMZ, GeoJSON or shapefile .zip). There
                can be several, and they are hidden in the legend or in the card; hidden ones do not
                snap. They are not part of the area, the zones, the plan or the exports, and are not
                saved in the project: after reloading the page, load them again.
              </p>
              <h3>Importing an area</h3>
              <p>
                A shapefile with a <code>.prj</code> is converted on its own, also from Datum
                Lisboa, Datum 73 and ED50; the card says the system and the error that remains (up
                to 6, 3 and 5 m). Without a <code>.prj</code>, or with a system the app does not
                know, it asks which one it is. From a ZIP, every KML, GeoJSON and shapefile is read;
                the card says what was not. If the area falls outside Portugal, far from what is on
                the map, or with latitude and longitude swapped, it asks before accepting it, and
                also what to do with the bases and zones that would be left far away. From a mission
                KMZ come the outline, the name, the height and the speed; not the aircraft nor the
                sensor.
              </p>
              <h3>Ruler</h3>
              <p>
                In the bar over the map: two clicks give the distance and the azimuth, without
                changing the project. <Kbd>Esc</Kbd> clears the measurement and, with none, leaves
                the ruler.
              </p>
            </>
          ),
        },
        {
          id: 'editar',
          title: 'Editing, moving and rotating the area',
          body: (
            <>
              <h3>Vertices</h3>
              <ul>
                <li>
                  <Kbd>Drag a vertex</Kbd> — moves it; <Kbd>drag a midpoint</Kbd> — inserts a new
                  vertex; <Kbd>right-click a vertex</Kbd> — removes it; with a finger, tap it and
                  then “Remove vertex”, in the box (at least 3 always stay). With another tool
                  active (base, points, ruler), a right-click removes nothing.
                </li>
                <li>
                  <Kbd>Click a vertex</Kbd> — selects it (amber). The <Kbd>arrow keys</Kbd> move it
                  1 m, 10 m with <Kbd>Shift</Kbd>; <Kbd>Delete</Kbd> removes it; <Kbd>Esc</Kbd>{' '}
                  deselects it.
                </li>
                <li>
                  The <strong>vertex box</strong>, at the bottom of the map, has its coordinates, in
                  PT-TM06 or WGS84 degrees, and the length and azimuth of the side leading to it.
                  Type and press <Kbd>Enter</Kbd> or <strong>Apply</strong>: only this vertex moves.{' '}
                  <Kbd>Enter</Kbd> on a selected vertex goes to the fields.
                </li>
                <li>
                  <strong>Copy coordinates</strong> (in the box and in card 2) — the list of
                  vertices, to paste into a spreadsheet.
                </li>
                <li>
                  A <strong>red</strong> outline, with a circle at each crossing, means the sides
                  cross: fix it before exporting. A vertex cannot be less than 0.5 m from the one
                  next to it, dragged or typed.
                </li>
              </ul>
              <h3>The whole area</h3>
              <ul>
                <li>
                  <Kbd>Drag the centre handle</Kbd> — moves the area with the zones inside it;{' '}
                  <Kbd>drag the rotate handle</Kbd>, above it — rotates it. If a card or a base
                  covered them, they move to one side. With the focus on either, the{' '}
                  <Kbd>arrow keys</Kbd> move it 1 m or rotate it 1° (10 with <Kbd>Shift</Kbd>).
                </li>
                <li>
                  <strong>Rotate</strong> (card 2) — takes the angle typed, positive clockwise.
                  Beyond half a turn it becomes the same angle the other way: 270 is −90.
                </li>
                <li>
                  The bases, the calibration point and the zones outside the area stay where they
                  are, and the line direction does not change.
                </li>
                <li>
                  <strong>Align with a side</strong> (drawer of card 3, or a{' '}
                  <Kbd>click on a side</Kbd> on the map) — makes the flight lines parallel or
                  perpendicular to that side.
                </li>
              </ul>
              <h3>Undo and redo</h3>
              <p>
                <Kbd>Ctrl+Z</Kbd> undoes the last edit of the area, the zones, the cells or the
                bases; <Kbd>Ctrl+Y</Kbd> or <Kbd>Ctrl+Shift+Z</Kbd> redoes it, as long as you do not
                edit anything else. “Undo” and “Redo” are also in the drawer of card 4. Flight
                parameters are only included when the change put flights marked as done back to be
                flown; so the map says what each <Kbd>Ctrl+Z</Kbd> undid (“Undone: base B set”).
              </p>
              <p>
                If there are <strong>flights marked as done</strong> and the change puts them back
                to be flown, the app says how many and asks before going on: in the area and the
                zones, but also in a parameter (the altitude, the spacing, the sensor), the split, a
                base, or when applying a template. Flights done in the face, orbit, corridor and
                circular modes count too: they use the same aircraft and the same sensor. The same
                goes for a new terrain or for <Kbd>Ctrl+Z</Kbd>. Whatever changed without you asking
                (the settings, with another mission open) is reported in a notice at the top.
              </p>
            </>
          ),
        },
        {
          id: 'zonas',
          title: 'Exclusion zones',
          body: (
            <>
              <p>
                Once there is an area, <strong>Draw zone</strong> (card 2) or <strong>Zone</strong>{' '}
                (bar over the map) opens a hole in it, or marks an obstacle outside it. Each zone
                has a number on the map (Z1, Z2, …), which stays with it when you draw, import or
                delete others and is not used again in the same project. In the card, it has its
                type:
              </p>
              <ul>
                <li>
                  <strong>No survey</strong> — the lines are split, but the aircraft may fly over
                  it.
                </li>
                <li>
                  <strong>No overflight</strong> — the route stays out of it, at the “Distance to
                  the zone” (10 m by default). Use it for an obstacle.
                </li>
              </ul>
              <p>
                If a “No overflight” zone splits the area, only the largest part has lines. The
                other one is hatched on the map, with “not planned” and its hectares, and the card
                says so too. To survey it, make another mission.
              </p>
              <h3>Drawing</h3>
              <ul>
                <li>
                  <strong>Polygon</strong> — the same gestures as the area. Starts as “No survey”.
                </li>
                <li>
                  <strong>Circle</strong> — click the centre and then at the radius distance, or
                  type the radius. Starts as “No overflight”.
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
              <h3>Outside the area</h3>
              <p>
                A house between the base and the block, or a power line across the area, is drawn
                where it is. Outside the area, or across its outline, the zone is kept whole and is
                always “No overflight”; the card says how far away it is, and its outline on the map
                is dashed. Draw the power line as far as it goes: the route may go around the end of
                the zone.
              </p>
              <p>
                These zones do not move or rotate with the area, and stay when you draw another one.
                “Clear area” deletes them. A “No overflight” zone that no longer fits in the area
                becomes one of these. One across the outline, marked “No survey”, keeps only the
                inside part; marked “No overflight” again, its full shape comes back.
              </p>
              <h3>Importing</h3>
              <p>
                <strong>Import zones</strong> (card 2) adds the polygons of a file to the existing
                area. They come in as “No survey”; to keep the route from flying over them, turn on{' '}
                <strong>Mark as no overflight</strong> before adding them: only then do those
                outside the area go in too, and those that stick out go in whole. The notice on the
                map counts the clipped, outside and refused ones. Lines and points give no zone:
                draw a strip.
              </p>
              <h3>What the route does</h3>
              <p>
                With <strong>Follow the terrain</strong> on, the links between lines and the way to
                and from the base go around a “No overflight” zone, inside or outside the area. In
                the Face, Orbit, Corridor and Circular modes the route does not go around zones: if
                it crosses one, the export is blocked; if the way to or from the base crosses one,
                or passes closer than the requested distance, there is a warning. A return in
                mid-flight goes straight and may pass over the zone.
              </p>
            </>
          ),
        },
      ],
    },
    {
      id: 'teclas',
      title: 'Keys and gestures',
      body: (
        <>
          <h3>Reaching the map without a mouse</h3>
          <ul>
            <li>
              <Kbd>Tab</Kbd> when the page opens, then <Kbd>Enter</Kbd> on “Skip to the map” — goes
              to the drawing bar; the <Kbd>arrow keys</Kbd> move between tools.
            </li>
          </ul>
          <h3>While drawing</h3>
          <ul>
            <li>
              <Kbd>0–9</Kbd> — the distance of the side in metres (for a circle, the radius; for a
              rectangle with its first side placed, the depth).
            </li>
            <li>
              <Kbd>Tab</Kbd> — switches between the distance and the azimuth.
            </li>
            <li>
              <Kbd>Enter</Kbd> — places the vertex; with nothing typed, finishes.
            </li>
            <li>
              <Kbd>Shift</Kbd> — snaps to 45° angles; <Kbd>Alt</Kbd> — releases the cursor from
              vertices and sides.
            </li>
            <li>
              <Kbd>Backspace</Kbd> — deletes what you typed; then, the last vertex.{' '}
              <Kbd>Ctrl+Z</Kbd> also removes the last vertex.
            </li>
            <li>
              <Kbd>Esc</Kbd> — cancels the drawing.
            </li>
          </ul>
          <h3>With a vertex selected</h3>
          <ul>
            <li>
              <Kbd>Arrow keys</Kbd> — move it 1 m; with <Kbd>Shift</Kbd>, 10 m.
            </li>
            <li>
              <Kbd>Delete</Kbd> or <Kbd>right-click</Kbd> — removes it. With a finger, “Remove
              vertex”, in the box: a long press only selects it.
            </li>
            <li>
              <Kbd>Enter</Kbd> — goes to its coordinates; <Kbd>Esc</Kbd> — deselects it.
            </li>
          </ul>
          <h3>With the focus on an area handle</h3>
          <ul>
            <li>
              <Kbd>Arrow keys</Kbd> — move the area 1 m or rotate it 1°; with <Kbd>Shift</Kbd>, 10.
            </li>
          </ul>
          <h3>At any time</h3>
          <ul>
            <li>
              <Kbd>Ctrl+Z</Kbd> — undoes the last edit; <Kbd>Ctrl+Y</Kbd> or <Kbd>Ctrl+Shift+Z</Kbd>{' '}
              — redoes it. In a field you are typing in, they belong to the field.
            </li>
            <li>
              <Kbd>Click a cell</Kbd> (“Battery” or “Tiles” split; in “Geophysics”, only “Tiles”) —
              turns it off or on again.
            </li>
            <li>
              <Kbd>Esc</Kbd> — leaves the toolbar tool or deselects what is selected on the map, or
              closes the open drawer or window. Clicking the tool's button also leaves it.
            </li>
          </ul>
          <p>
            With a window, the checklist or a drawer on top, the keys belong to it: whatever is half
            done on the map stays as it was. With a drawer or the preflight list, <Kbd>Ctrl+Z</Kbd>{' '}
            still undoes edits, which are also made there.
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
                When the mission does not fit in one battery, choose in card 4 how to cut it:{' '}
                <strong>Battery</strong>, <strong>Single flight</strong> (no split) or{' '}
                <strong>Other</strong>, which opens the list of the other splits and, with one of
                them in use, says which. The card shows the flights and the minutes; “Flight list”
                and “Compare splits” open below, and the “?” explains how the split cuts.
              </p>
              <p>
                A plan with hundreds of flights may freeze the page while it is calculated. Before
                that, a notice below the header says how many flights, lines and kilometres it would
                give: increase the spacing, reduce the area, or <strong>Calculate anyway</strong>.
              </p>
              <p>
                <strong>Strips</strong> (under “Other”) — cuts the serpentine by maximum area (long
                strips).
              </p>
              <p>
                <strong>Whole lines</strong> (under “Other”) — cuts the route at the end of a line,
                with the fewest flights that fit the usable time. The lines stay whole: it suits a
                narrow area. It does not look at the VLOS range; if a flight exceeds it, the card
                and the preflight warn.
              </p>
              <p>
                <strong>Custom blocks</strong> (under “Other”) — only in “Geophysics”: cuts the area
                into strips across the lines and each strip into flights, by the usable time and the
                VLOS range, with the shape and length you set. “Battery” does the same there, with
                both automatic.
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
                <strong>Tiles</strong> (under “Other”) — squares of manual size over the polygon,
                parallel to the flight lines or at the chosen orientation.
              </p>
              <p>
                <strong>Batteries</strong> — the “?” of the result has the minimum number of
                batteries for the area, the hectares per battery and what is left unused.{' '}
                <strong>Compare splits</strong> plans the area with each one and says how many
                batteries it takes (“Custom blocks” only appears when it differs from “Battery”);{' '}
                <strong>Use</strong> picks it and <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> undoes. The days need
                the sets the team has and those recharged per day, in Settings.
              </p>
              <p>
                <strong>Buffer</strong> (card 3, 0 to 30 %) — with the area split, it is read per
                block and never on the whole area: each block grows by half the percentage of its
                side on each side, and two neighbouring blocks fly that percentage of the side in
                common (on a 500 m block, 10 % is 25 m on each side and 50 m in common), for the
                adjustment between the lines of different flights. The block size by battery already
                counts it.
              </p>
              <p>
                <Kbd>Click a cell</Kbd> — turns it off or on · <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> — undoes
                the last edit of the area, the cells or the bases (add, drag, remove, radius,
                assign, propose), in order; <Kbd>Ctrl</Kbd>+<Kbd>Y</Kbd> redoes it.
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
                detail, in the table of card 5).
              </p>
              <p>
                <strong>Propose bases</strong> covers the blocks no base sees within VLOS range,
                without touching yours. With terrain it prefers <strong>flat or high</strong> sites
                with a clear radio link: the take-off zone must keep at least half its radius, each
                block needs a clear radio link (Fresnel zone, with the mission’s vegetation) over 95
                % of its points, and among the sites that qualify the best radio, the best view, the
                highest and the flattest win; it also looks at the terrain high points around the
                blocks. If flights are still badly seen, it also accepts sites with 10 m of flat
                ground around them: there, take off next to the mark. A flight larger than the VLOS
                range cannot be seen from any base: no base is proposed for it, and the warning
                leads to the split. It never picks a low site: a small relative height from a high
                base is left to the preflight warning. It runs in slices (“Proposing bases… N %”,
                with “Cancel”).
              </p>
              <p>
                Each base is a <strong>zone</strong> (100 m in Settings): its blocks’ heights refer
                to the zone’s lowest elevation, and taking off anywhere in it you fly between 0 and
                +X m above plan. Flights are numbered by base: A-1, A-2, B-3.
              </p>
              <p>
                To move a block to a base, select it (its marker on the map, or “Assign blocks to
                this base” in its detail, in the table of card 5) and click the block (its label or
                its cell); a second click leaves it there, Esc or another click on the marker
                deselects. With no base selected, a click turns the cell on or off. Flights with an
                assigned base do not change when you drag a base:{' '}
                <strong>Assign flights to the nearest base</strong> makes them automatic again.
              </p>
              <p>
                When the split is redone (angle, size, battery, edited area), each new block
                inherits the hand-picked base of the old block covering at least half of it, and is
                disabled if the disabled ones cover two thirds; what does not carry over is reported
                in cards 5 (Bases and safety) and 4 (Split into flights). If the area is replaced by
                another (less than half in common), nothing carries over.
              </p>
            </>
          ),
        },
        {
          id: 'transito',
          title: 'To and from the base',
          body: (
            <>
              <p>
                The preflight and the time of each flight count the way from the base to the first
                point of the route and from the last one back to the base. Mark the base where you
                will really take off.
              </p>
              <p>
                If that way, in a straight line, passes over a <strong>“No overflight”</strong> zone
                or too close to it, the app goes around it: it adds points at the start and the end
                of the route in the KMZ. The detour is shown on the map as a dashed line, and counts
                for the time, the battery and the VLOS range.
              </p>
              <h3>When the export is blocked</h3>
              <ul>
                <li>
                  The base is inside a zone, or closer to it than requested (“Propose bases” does
                  not look at the zones): move the base or reduce the “Distance to the zone”.
                </li>
                <li>
                  There is no way that keeps the distance to the zones: move the base or reduce that
                  distance.
                </li>
                <li>“Follow the terrain” is off: it is what gives the detour its heights.</li>
              </ul>
              <h3>What the app does not control</h3>
              <ul>
                <li>
                  <strong>A return in mid-flight</strong> (signal lost, low battery or the return
                  button) is decided by the aircraft: it goes straight, at the return height, and
                  may pass over the zone. The same goes for resuming the mission midway.
                </li>
                <li>
                  <strong>Taking off away from the mark.</strong> The aircraft goes straight from
                  where it takes off. With zones nearby, the preflight says how far from the mark
                  you can take off.
                </li>
                <li>
                  <strong>Flights with no base marked.</strong> The app does not know which way the
                  aircraft goes, and warns.
                </li>
              </ul>
              <p>
                In the Face, Orbit, Corridor and Circular modes there is no detour on this way: the
                preflight warns. None of this has been flown yet.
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
              warns. The VLOS range and transit are measured from the zone’s worst point: the
              block’s farthest vertex plus r. On the map, the selected base (a click on its marker)
              shows the zone filled and, if it was reduced, the requested radius dashed — the same
              scheme as in Settings.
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
            route, export is blocked. With “Follow the terrain”, each waypoint gets the height that
            keeps the AGL constant.
          </p>
          <p>
            For maximum accuracy, import a <strong>DGT LiDAR DTM GeoTIFF</strong> (50 cm/2 m) — only
            the window covering your area is read, even from multi-GB files. If its elevations do
            not match the global terrain, because they are in feet or centimetres, the app asks
            before using it.
          </p>
          <p>
            The <strong>3D view</strong> shows the flight lines at their true height over the
            terrain (mouse orbit, vertical exaggeration), and the exclusion zones: the “No
            overflight” ones with a wall up to the flight height.
          </p>
          <p>
            The <strong>elevation profile</strong> shows how high above the terrain you fly, with
            the band of the requested height, or the flight altitude over the terrain; for the whole
            route, one flight at a time or line by line. The mouse wheel or two fingers zoom in, and
            “Go to the lowest point” takes you to its line. The <strong>minimum clearance</strong>,
            where the flight passes closest to the terrain, is highlighted: green from 30 m, amber
            from 15 to 30 m and red below 15 m. With the magnetometer following the terrain, which
            flies lower than that, red only for what goes below the requested height minus the
            tolerance.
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
            and shows or hides each one with its switch (lines, flown flights, photos, bases, GCPs…;
            on the map, also the viewsheds). “Already flown (other plan)” appears when there are
            flights done that the plan no longer has: the outline of what was flown, hatched in
            green, and on each new flight the part of it already flown. The scale, in metres, is in
            the bottom right corner. With the area split into cells (mosaic or grid), where two
            neighbouring blocks fly the same line — the buffer and the line extensions — the line is
            striped in both their colours, with the same thickness and 45° cuts: that is the overlap
            between blocks; elsewhere, each block stays solid.
          </p>
          <p>
            The <strong>Metrics</strong>, in a card on the right of the map, appear once there is a
            plan: the longest flight against the battery’s usable time (with a bar) and the quality,
            flight and operation of the open tab. With a buffer they give the drawn area and the
            area with buffer, which is what the lines cover. The arrow collapses the card into a
            button with the GSD and the flights; on a narrow map it starts collapsed, and the choice
            is kept on this device. When you import an area or open a project, the map frames it
            below the drawing bar and to the left of the open card. With the area split into flights
            and the bases set, below the metrics is the <strong>Operation of the day</strong> button
            (the flights and the total time), which opens the field-day panel in their place.
          </p>
        </>
      ),
    },
    {
      id: 'espaco-aereo',
      title: 'Airspace',
      body: (
        <>
          <p>
            The shield in the header opens the national map (Portugal) of areas with flight
            restrictions: those from <strong>ANAC</strong> (aviation, nature, military and NOTAM
            reservations) and the <strong>harbour offices</strong>, at sea and on rivers. Tap the
            map, or search for a zone, a harbour office or a municipality, to see what applies at
            that point, what to request, from whom and up to what height. Red zones are prohibited;
            orange ones are prohibited unless authorised, like many of the ICNF protected areas;
            yellow ones need an authorisation or have conditions. The name of each zone in the list
            highlights it on the map.
          </p>
          <p>
            Under <strong>Your flight</strong>, choose the day and the height: only that day’s zones
            remain, and those with a height limit say whether the flight fits. The preflight does
            not follow this day: it always uses every zone in force or still to start, and the
            mission’s height.
          </p>
          <p>
            The zones also show on the mission map (turn them off in the <strong>Legend</strong>),
            and the preflight warns about those the mission touches. They do not block the export:
            you may already have the authorisation.
          </p>
          <p>
            The zones are a copy of the ANAC file, with its time at the bottom of the panel. To
            bring them up to date, download the file before flying and open it with{' '}
            <strong>Open file</strong>: it is kept in this browser, offline too. The harbour office
            areas are approximate, and the rules are those of the notices read on the date shown. No
            zone showing does not mean that you can fly: check ANAC and the NOTAM before flying.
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
            those of the team (“Set in the settings”), the total time, saying what it counts
            (transit, minutes on the ground), the mission time and the longest flight against the
            usable time. Then <strong>Next</strong>: the first flight not yet done, with its base,
            the time with transit, the share of the battery, the furthest distance from the base and
            the take-off zone (amber when it was reduced); <strong>Show on the map</strong> frames
            the block and the base, and <strong>Mark done</strong> marks it as done. The{' '}
            <strong>Order of the day</strong> has one row per flight, in flying order (A-1, B-2, …),
            with the base and its sets, the bar of the time in the block and of the transit
            (lighter) against the usable time, with a tick at 90 %, the percentage and the furthest
            distance from the base; the row’s box marks and unmarks the flight, and the base shows
            it on the map. On the map, the flight in focus gets the block outline, a ring on the
            base and its label, and each flight done a tick next to its number and muted lines; the
            ticks stay on the map with the panel closed. “Adjust the usable time” opens section 4 of
            the panel, where the usable time per flight is set for the day’s wind and cold.
          </p>
          <p>
            A flight is done when it has an <strong>End time</strong> in the field checklist’s{' '}
            <strong>Flight log</strong>: <strong>Mark done</strong> writes the current time there
            and unmarking clears it; when the log does not have the plan’s rows yet, they are added
            first, as “Import plan blocks” does. The panel and the checklist use the same log, kept
            in this browser with the mission’s checklist: what is marked in one shows in the other.
          </p>
          <p>
            If the plan changes after some flights are done, their rows stay in the log with{' '}
            <strong>earlier plan</strong> below the number: they are history, and do not count for
            the flight that has the same label today. Rows still to fly in which nobody wrote are
            removed, and each flight of the current plan appears once. A flight done whose label
            changed shows the current one (“now A-2”).
          </p>
          <p>
            With the split in blocks, by lines or by maximum area, a new zone, a larger outline, a
            moved base or another battery keep the <strong>flights done as flown</strong>, with the
            same label, and only the rest of the area is divided again. Each new flight stays on one
            side of the ground already flown, without crossing it, and with the magnetometer carries
            its own control lines; where none fits, the preflight names the flight. The split card
            says how many there are, and <strong>Divide everything again</strong> redoes the whole
            area.
          </p>
          <p>
            Otherwise, changing the area, a flight parameter or the split changes the flights, and a
            flight done with other lines is to be flown again. Before that happens, the app says how
            many flights done would be lost, and which, and asks whether to go on; <Kbd>Esc</Kbd>{' '}
            cancels, and everything stays as it was, with the old value in the field. Changing the
            mission name asks too: each name has its own checklist and log, which you can take to
            the new name. If you go on, <Kbd>Ctrl+Z</Kbd> brings back what was there and the flights
            count as done again. Otherwise the map keeps showing the ground already flown, and the
            panel warns when the next flight lies over it.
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
                flight order. With several bases marked and a single route, the name carries it too:
                take off from that base, as the heights and the route in the file only hold from
                there.
              </p>
              <p>
                <strong>Export flights</strong> (card 7, Summary and export) — two matching pairs,
                KMZ and KML. KMZ: “All flights (KMZ, ZIP)” (…_voos.zip, all loose), “Flights by base
                (KMZ, ZIP)” (…_voos-por-base.zip, one folder per base: with several pilots, each
                takes the folders of their bases) or “One flight (KMZ)”; KML: each block’s polygon,
                all or by base (above).
              </p>
              <p>
                The header export button is a split button: its main part is the one at the end of
                card 7, the same button (with bases it downloads the ZIP by base, without bases the
                one with all flights, and the tooltip says which); the <strong>arrow</strong> next
                to it opens “Export area KML” (and, with the area in several flights, “Area polygon
                (KML)”), in every tab, and the other exports of the open tab, with the panel’s
                names, tooltips and actions — in the area, with the area split into flights, those
                of “Export flights” (except “One flight”, which needs the flight to be chosen); in
                the orbit, the KMZ per level; in the circular mode with several flights, the route
                in a single KMZ.
              </p>
              <p>
                The <strong>field checklist</strong> carries, under “Sheets by base”, an A4 sheet
                per base: coordinates with a QR code that opens the point in the phone’s maps, zone,
                reference elevation, flights with their files, batteries, the critical take-off
                items and the flight log to fill in by hand; it opens from the base’s card and
                prints one by one or all at once (“Print the N sheets”, one page per base; a base
                with many flights, which does not fit on a page even in smaller type, prints on
                several, numbered in the footer, with the flights table split between rows).
              </p>
              <p>
                The checklist’s flight log takes the times the planner marks, even with the
                checklist open in another browser tab; with two checklists open, each one brings in
                what the other saved.
              </p>
              <p>
                The <strong>report</strong> and the sheets are those of the open tab. The report
                carries the parameters of the sensor in use, the exclusion zones, the flights
                already done and a sheet per base; “Bases and blocks (KML)” takes the bases, zones
                and blocks labelled with their flight to Google Earth or a phone. In the report,
                each base takes one line of the “Flights by base” table, with what every flight
                shares above it, and the full sheets open from the button below it; the report
                prints on A4, on white, without the top bar.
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
                <strong>Manual trigger interval</strong> (card 3, “Passes, camera and trigger”
                drawer, “Trigger, stops and heading” group) — in metres with “Distance” and
                “Waypoint”, in seconds with “Time”; it is typed in the card, in place of the forward
                overlap, and the panel shows the resulting forward overlap and the file carries the
                typed value. <strong>Aircraft heading: fixed</strong> — every waypoint with the same
                heading, for obliques always facing the same way.
              </p>
              <p>
                <strong>Camera limit</strong> — every camera has a minimum interval between photos
                (0.7 s on the P1). If your request does not fit in it, the app flies slower and says
                so under the speed. The speed you typed is kept, and applies again once the height
                or overlap allow it. If even the minimum speed is not enough, or the camera is
                “Custom”, you see the overlap and photos it can deliver, marked “camera limit”, with
                a warning. With a stop at every point there is no such limit.
              </p>
              <p>
                <strong>P1 lens</strong> — the P1 takes 24, 35 and 50 mm lenses. Choose the one
                fitted under “Lens mounted”, in the mission card: the GSD, footprint, lines and
                photo interval follow it. The KMZ does not tell Pilot 2 the lens, so check it before
                flying; its name goes on the checklist and the field sheet.
              </p>

              <p>
                <strong>Per-waypoint trigger</strong> — with “Trigger by: Waypoint”, each line is
                densified into waypoints at equal steps ≤ interval and every one carries a
                take-photo action (no distance trigger); the overshoot takes no photos. With “Follow
                the terrain”, the photo points become part of the terrain-following route and each
                one takes the profile height at that spot. “Stop at waypoints” chooses between
                stopping only at line corners (default) or at every point.
              </p>
              <p>
                <strong>Only what the sensor uses is shown</strong> — with the Zenmuse L3 the file
                carries the gimbal at −90°, photos by time and the route heading, as Pilot 2 writes
                them, and extends every line by at least 30 m with IMU calibration on. The size and
                forward overlap of the photos are set in card 1, with the other L3 parameters. A
                LiDAR that records under its own control carries no trigger and no gimbal angle.
                From a camera to a LiDAR, the overlaps change to those of that sensor type, and come
                back with it.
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
                The project auto-saves in this browser. That is not a file: to archive it, take it
                to another computer or open another one without losing it, use “Save project”. This
                and “Open project” are in card 1 and in the <strong>project menu</strong>, the
                mission name in the header, with “Rename”; next to the name, “saving…” for a moment
                after each change, “browser only” while there are changes, or flights marked as
                flown, that are not in any file, “saved to file” when they all are, or “not saved”
                when the browser refuses the automatic save. A file that does not open says why in
                card 1 and, when opened from the project menu, also below the header.
              </p>
              <p>
                <strong>Open project</strong> replaces what is open. If there are changes, or
                flights marked as flown, that are not in any file, it asks first: “Save first”,
                “Open without saving” or “Cancel”. Right afterwards, “Undo”, below the header, or{' '}
                <Kbd>Ctrl+Z</Kbd> bring the previous one back, as long as you change nothing in the
                one you opened.
              </p>
              <p>
                The browser keeps a single project. With the app in two tabs, a change in one stops
                saving in the other, and a notice below the header asks which stays:{' '}
                <strong>Load the latest version</strong> or <strong>Keep this one</strong>.
              </p>
              <p>
                The file carries the plan, the <strong>field checklist</strong> and the{' '}
                <strong>log of the flights done</strong> for the mission; imported terrain is not in
                it (the file name is, so that it can be imported again). On opening, the file’s
                checklist joins the one this browser has for the same mission: flights done on two
                computers are all kept. If the two disagree about the same flight, item or note, the
                app asks which to keep before opening. A file from an earlier version, without a
                checklist, leaves the one here alone.
              </p>
              <p>
                If the browser has no space or refuses to save, a notice below the header stays
                until it saves again: use <strong>Save to a file</strong> before closing the page.
              </p>
              <p>
                A value outside the limits of its field opens at the nearest limit or with the
                default, and an unknown field is dropped; the note in card 1 lists each one. A file
                with coordinates that do not exist, or with an outline of more than 5000 vertices,
                does not open, and the message says why.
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
          The <strong>preflight</strong> (the pill in the header) opens its list over the map. The
          top says whether you can export and how many blockers and warnings there are, one per
          subject: several flights with the same warning count once, with the worst case in the
          sentence and the table under “See flights” (or “See bases”). The notes come collapsed
          (click “Notes” to open them). An item’s button fixes it, asks for a click on the map or
          opens the right card; if it changes a parameter, its name says so. What the application
          changed (the spacing, the WPML version) is stated on a line, with “Undo” or “Restore”. It
          closes with ✕ or <Kbd>Esc</Kbd>.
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
            <strong>Waypoints closer than {MIN_WAYPOINT_DIST_M} m</strong> — DJI asks for more than
            2 m between them, because the aircraft skips a point closer than that, and the
            application keeps a margin. The preflight blocks the export, in every mode. It happens
            when photos are asked for very close together, as on a face at 5 m with a high overlap:
            lower the overlap, or increase the standoff or the radius. Two consecutive inspection
            points that close are not exported either.
          </p>
          <p>
            <strong>LiDAR over terrain</strong> — where the ground rises the swath narrows. The
            preflight blocks when ground is left unscanned and warns below 20% side overlap at the
            worst point; the buttons follow the terrain or tighten the lines. At the area boundary
            it warns from 5% of the area left unscanned and blocks from 20%, and the button proposes
            a margin, another line direction or a smaller spacing. This is not checked in the
            corridor.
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
          battery types with the usable time per set, how many sets the team has and how many it
          recharges per day (to say when the mission needs more flights and more days); the eye (1.7
          m) and controller (1.5 m) heights for the viewsheds; stored in the browser, exported and
          imported as a file.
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
              Drone mapping mission planner: photogrammetry and LiDAR grids, magnetic surveys,
              battery-based block splitting, terrain following, GCP planning and KML/WPML export
              optimised for DJI Pilot 2 (Mavic 3E, Matrice 4T, Matrice 300 RTK, Matrice 400 and
              custom profiles).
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
                Flight zones: ANAC. Harbour offices: Autoridade Marítima Nacional notices, coastline
                © DGT, DGRM maritime limits and rivers © OpenStreetMap contributors.
              </li>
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
