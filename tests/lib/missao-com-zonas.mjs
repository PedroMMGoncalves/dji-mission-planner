/**
 * Missoes de area com zonas a nao sobrevoar fora do contorno (#279), do projecto ao KMZ:
 * a base de cada voo, a exportacao e o preflight, como no painel. A distancia a uma zona
 * mede-se com contas proprias, a 1 m, da descolagem a aterragem.
 */
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import {
  figureOf,
  flightLabelsOf,
  noFlyInput,
} from '../../src/mission/areaPipeline/preflightInput.js'
import { computeZones, layoutBlocks, withFlownSight } from '../../src/mission/baseLayout.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { normalizeProject } from '../../src/mission/project.js'
import { flownRoutes } from '../../src/mission/reliefTimes.js'

const [LON0, LAT0] = [-8, 38]
export const KY = (2 * Math.PI * 6371008.8) / 360
const KX = KY * Math.cos((LAT0 * Math.PI) / 180)
export const P = ([x, y]) => [LON0 + x / KX, LAT0 + y / KY]
export const rect = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]
export const LOCAL = { lon0: LON0, lat0: LAT0, kx: KX }
export const metres = (p, o) => [(p[0] - o.lon0) * o.kx, (p[1] - o.lat0) * KY]

/* ---- a medida deste ficheiro: distancia com sinal a uma zona, em metros ---- */
export function distance([x, y], ring) {
  let inside = false
  let d = Infinity
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
    d = Math.min(d, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy))
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * dx) / dy) inside = !inside
  })
  return inside ? -d : d
}
/** A menor distancia (m) de um caminho as zonas, amostrado a 1 m; negativa la dentro. */
export function closest(path, holes, o = LOCAL) {
  const rings = holes.map((h) => h.map((p) => metres(p, o)))
  const pts = path.map((p) => metres(p, o))
  let min = Infinity
  pts.slice(1).forEach((b, i) => {
    const a = pts[i]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
    for (let k = 0; k <= n; k++) {
      const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      for (const r of rings) min = Math.min(min, distance(p, r))
    }
  })
  return min
}

/* ------------------------------ as missoes ------------------------------ */
export const RELIEF = {
  elevationAt: (lon, lat) =>
    100 + 8 * Math.sin((lon - LON0) * 300) + 6 * Math.cos((lat - LAT0) * 400),
  resolutionM: 10,
  bbox: [-9, 37, -7, 39],
}
export const MARGIN = 10
export const AREA = rect(0, 0, 900, 900)
export const BASE = [450, -300]

export function mission({
  zones = [],
  bases = [BASE],
  area = AREA,
  mode = 'lines',
  mag = true,
  drone = null,
  tf = true,
  params = {},
  split = {},
  safety = null,
  outside = [],
  cells = null,
  vlosM = 1000,
  zoneRadiusM = 20,
  batteryMin = 25,
} = {}) {
  const project = normalizeProject({
    version: 2,
    missionName: 'm',
    drone: drone ?? { aircraftId: 'M300RTK', payloadId: mag ? 'R3' : 'P1' },
    ring: area.map(P),
    holes: zones.map((z) => z.map(P)),
    ...(cells ? { cells: cells.map((c) => c.map(P)) } : {}),
    bases: bases.map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: P(p), radiusM: null })),
    params: { altitude: 40, speed: 10, angle: 90, manualSpacing: 60, ...params },
    split: {
      mode,
      tileSize: 450,
      noFlyZones: zones.map((_, i) => i),
      noFlyMarginM: MARGIN,
      outsideZones: outside.map((z) => z.map(P)),
      ...split,
    },
    battery: { batteryId: 'x', usefulMin: batteryMin },
    terrainFollow: { enabled: tf, tolerance: 5 },
    ...(safety ? { safety } : {}),
  })
  const m = planMissionFromProject(project, { vlosM, zoneRadiusM, terrain: tf ? RELIEF : null })
  return finish(m, project, { vlosM, zoneRadiusM, elevationAt: tf ? RELIEF.elevationAt : null })
}

/** O que o painel faz com o plano: a base de cada voo, a exportacao e o preflight. */
export function finish(m, project, { vlosM, zoneRadiusM, elevationAt, maxReliefM = 30 }) {
  // (zonas a tapar a area toda: nao ha plano, nem exportacao)
  if (!m.planOk) return { m, flights: [], items: [] }
  const { bases } = project
  const zones = computeZones(bases, { elevationAt, radiusM: zoneRadiusM, maxReliefM })
  const layout = withFlownSight(
    layoutBlocks({
      blocks: m.blocks,
      bases,
      zones,
      vlosM,
      defaultRadiusM: zoneRadiusM,
      speed: m.speed,
      elevationAt,
      manual: project.blockBase ?? {},
    }),
    flownRoutes(m.blocks, m.terrainResult),
    vlosM,
  )
  const out = buildAreaExport(
    areaExportInput({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: m.terrainResult,
      blocks: m.blocks,
      layout,
      options: m.options.export,
      wpml: null,
      intervalS: null,
      safety: project.safety,
    }),
  )
  const files = out.blocks ?? [{ ...out.params, id: m.blocks?.[0]?.id ?? null }]
  const flights = files.map((f) => {
    const info = layout?.byBlock[f.id]
    const base = info?.takeoff ?? bases.find((b) => b.id === info?.baseId)?.point ?? bases[0]?.point
    return { ...f, base, whole: base ? [base, ...f.waypoints, base] : f.waypoints }
  })
  const whole = files.flatMap((f) => f.waypoints)
  const breaks = files
    .slice(1)
    .map((_, i) => files.slice(0, i + 1).flatMap((f) => f.waypoints).length)
  const noFly = noFlyInput(m.noFly, {
    isArea: true,
    waypoints: whole,
    breaks,
    baseOf: () => null,
    sensor: m.sensor,
    overshootM: m.params.overshoot,
    flightOfIndex: null,
    figure: figureOf(m.planOk),
    transits: m.transits,
    labels: flightLabelsOf(layout),
  })
  const items = preflightArea({
    plan: m.planOk,
    blocks: m.blocks,
    terrainFollow: { enabled: Boolean(elevationAt) },
    terrainCovers: true,
    terrainResult: m.terrainResult,
    baseLayout: layout?.hasBases ? layout : null,
    layout,
    vlosM,
    zoneRadiusM,
    speed: m.speed,
    batteryMin: m.batteryMin,
    reservePct: 0,
    noFly,
    rthHeightM: 100,
  })
  return { m, layout, flights, items, project }
}
