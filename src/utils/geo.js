/**
 * Utilitários geoespaciais do planeador de missões.
 *
 * Convenções:
 *  - "ring" = anel aberto de um polígono: [[lon, lat], ...] sem repetir o 1.º vértice.
 *  - Ângulos de linhas de voo e orientações são azimutes: graus a partir do
 *    Norte, no sentido horário (0° = linhas Norte-Sul, 90° = linhas Este-Oeste).
 *  - Todas as distâncias em metros; coordenadas em WGS84 (EPSG:4326).
 */

export { shortDistM } from './geo/distance.js'
export { ringToPolygon, validateRing, distanceToArea, bufferDistanceMeters } from './geo/polygon.js'
export {
  resolveSensor,
  computeFootprint,
  computeGSD,
  lineSpacing,
  lidarPointDensity,
  lidarDensityOverTerrain,
  lidarPasses,
  workingPrr,
  photoInterval,
} from './geo/sensor.js'
export {
  TURN_ACCEL_MS2,
  turnCostS,
  routeLengthM,
  routeStats,
  stopCostS,
  intermediateStops,
  lineStops,
  stripRouteStats,
  LINE_CALIBRATION_M,
  lineCalibrationsS,
  selfTransitM,
  flightBase,
  measuredLinesTimeS,
} from './geo/flightTime.js'
export {
  CONTROL_MIN_M,
  CONTROL_END_MARGIN_M,
  CONTROL_SEP_M,
  CONTROL_JOIN_M,
  CONTROL_SAME_COLUMN_M,
  joinControls,
  CONTROL_PAD_M,
  extraControlColumns,
  clipControlLine,
  controlHits,
} from './geo/controlLines.js'
export {
  rectangleFromAnchor,
  gridFromAnchor,
  anchorArea,
  cellTimeCoeffs,
  squareSideForBattery,
  squareFlightTimeS,
  tilePolygonWithSquares,
} from './geo/cells.js'
export { longestEdgeBearing, findOptimalDirection } from './geo/direction.js'
export {
  passPoints,
  concatPerWaypoint,
  TRIGGER_MODES,
  normalizeTriggerMode,
  normalizeWaypointStops,
  passThroughFor,
  triggerMaxLinkM,
  triggerRangesForLines,
  photosInRanges,
  legM,
  nadirLineLocalPerBlock,
} from './geo/waypoints.js'
export { MIN_STRIP_OVERLAP_M, computeAlignment } from './geo/sweep.js'
export { MIN_INSIDE_GAIN_M, cellLinksOutsideM } from './geo/insideLinks.js'
export { generateFlightLines } from './geo/flightLines.js'
export { composeCellPlans, generateFlightPlan, flightPlanWays } from './geo/flightPlan.js'
export { aggregatePlans, splitIntoBlocks } from './geo/splitBlocks.js'
