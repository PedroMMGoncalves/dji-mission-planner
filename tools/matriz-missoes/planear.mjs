/**
 * Uma combinação de área ou de magnetómetro, planeada pelo caminho da
 * aplicação: projecto normalizado, plano, disposição das bases, preflight e
 * parâmetros de exportação. As verificações lêem o contexto que sai daqui e
 * não voltam a planear (excepto a da linha de referência, que compara dois
 * planos).
 */
import { AIRCRAFT, PAYLOADS, lidarAcquisition } from '../../src/data/drones.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { computeZones, layoutBlocks, withFlownSight } from '../../src/mission/baseLayout.js'
import { defaultAircraftEquipment } from '../../src/mission/equipment.js'
import {
  MAG_TURN_DAMPING_M,
  isLineSurvey,
  magCornerDampingM,
  timeModelFor,
} from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { pointCloudTurnM } from '../../src/mission/pointCloud.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { normalizeProject } from '../../src/mission/project.js'
import { flownRoutes } from '../../src/mission/reliefTimes.js'
import { blockExportParams } from '../../src/utils/exporters.js'
import { CUSTOM_DECLARED, wpmlOf } from '../../tests/lib/wpml-matriz.mjs'
import { OPCOES_AREA, eLidar } from './combinacoes.mjs'
import { FORMAS, RELEVO, basesDe, elevationAt, lonLat } from './formas.mjs'
import { criarVoo } from './verificacoes-voo.mjs'

/** Raio (m) da zona de descolagem à volta de cada base. */
export const RAIO_ZONA_M = 100
/** Desnível (m) que ela pode ter, no plano e nas verificações: decide-lhe o raio. */
const DESNIVEL_ZONA_M = 5

export const sensorProprio = (m) => ({
  ...CUSTOM_DECLARED,
  mode: m === 'lidar' ? 'lidar' : 'camera',
})
export const wpmlDe = (c) =>
  wpmlOf(c.a, c.p, {
    wpmlVersion: AIRCRAFT[c.a].wpmlReference ?? '1.0.2',
    acquisition: lidarAcquisition(PAYLOADS[c.p], null),
  })
/** Minutos úteis da bateria que a aplicação propõe para a aeronave. */
export const minutosUteis = (a) =>
  defaultAircraftEquipment(AIRCRAFT[a]).batteries[0]?.usefulMin ?? 25

function parametrosMag(c) {
  const [lon, lat] = lonLat([100, 75])
  const doSufixo = {
    ov1cantosVolta: { magCornerControl: true, magReciprocal: true },
    ov1semcontrolo: { magControlEvery: 0 },
    ov1cal: { magCalibration: true, magCalPlaced: true, magCalLon: lon, magCalLat: lat },
    ov1margem: { magMargin: true, magMarginM: 100 },
  }
  return {
    altitude: 50,
    manualSpacing: 50,
    speed: 10,
    angle: c.angle,
    magOverlapLines: c.opt.startsWith('ov0') ? 0 : 1,
    magReferenceLine: c.opt.endsWith('ref'),
    ...doSufixo[c.opt],
  }
}

const parametrosArea = (c) => ({
  altitude: 80,
  speed: 8,
  frontOverlap: 80,
  sideOverlap: eLidar(c.p, c.m) ? 50 : 70,
  angle: c.angle,
  ...OPCOES_AREA[c.opt],
})

/** O plano da combinação; `mudar` substitui parâmetros, `opcoes` as do motor. */
export function planear(c, mudar = {}, opcoes = {}) {
  const forma = FORMAS[c.shape]
  const projecto = normalizeProject({
    version: 2,
    missionName: 'm',
    drone: { aircraftId: c.a, payloadId: c.p },
    ...(c.p === 'CUSTOM' ? { custom: sensorProprio(c.m) } : {}),
    params: { ...(c.kind === 'mag' ? parametrosMag(c) : parametrosArea(c)), ...mudar },
    split: {
      mode: c.split,
      maxAreaHa: 20,
      tileSize: 250,
      mosaic: 4,
      ...(c.form ? { blockShape: c.form } : {}),
      ...(forma.noFly ? { noFlyZones: [0] } : {}),
    },
    battery: { batteryId: 'x', usefulMin: minutosUteis(c.a) },
    ring: forma.ring.map(lonLat),
    holes: (forma.holes ?? []).map((h) => h.map(lonLat)),
    bases: basesDe(c.shape, c.nb),
    terrainFollow: { enabled: Boolean(c.tf), tolerance: 5 },
  })
  if (!projecto) throw new Error('normalizeProject devolveu null')
  return planMissionFromProject(projecto, {
    vlosM: c.vlos,
    zoneRadiusM: RAIO_ZONA_M,
    zoneMaxReliefM: DESNIVEL_ZONA_M,
    terrain: c.tf ? RELEVO : null,
    ...opcoes,
  })
}

function correrPreflight(ctx) {
  const { c, r, plan, blocos, relevo, disposicao, overheadS } = ctx
  try {
    const avisos = preflightArea({
      plan,
      blocks: blocos,
      photoMode: r.photoMode,
      waypointStops: r.params.waypointStops,
      terrainFollow: { enabled: Boolean(c.tf) },
      terrainCovers: true,
      terrainResult: relevo,
      baseLayout: disposicao,
      basePoint: null,
      vlosM: c.vlos,
      zoneRadiusM: RAIO_ZONA_M,
      speed: r.speed,
      batteryMin: r.batteryMin,
      reservePct: 0,
      flightOverheadS: overheadS,
    })
    return { avisos, excepcao: null }
  } catch (e) {
    return { avisos: [], excepcao: e }
  }
}

/**
 * O contexto que as verificações lêem:
 *   c, r            a combinação e o resultado do motor
 *   plan, blocos    o plano inteiro e a divisão (null se não há)
 *   lista           os voos, com ou sem divisão
 *   voos            os mesmos, com a rota que se exporta (com relevo, a
 *                   subida): { b, rotulo, waypoints, ritmo, refElev }
 *   semRota         rótulos dos voos sem rota
 *   relevo          o resultado do seguimento de terreno; comRelevo se é bom
 *   preflight       { avisos, excepcao }
 *   linhasCal       as linhas do voo de calibração
 */
export function contextoDaArea(c, r) {
  const plan = r.planOk
  const blocos = r.blocks
  const relevo = r.terrainResult
  const comRelevo = Boolean(relevo && !relevo.error)
  const elevacao = c.tf ? elevationAt : null
  const bases = basesDe(c.shape, c.nb)
  const zones = computeZones(bases, {
    elevationAt: elevacao,
    radiusM: RAIO_ZONA_M,
    maxReliefM: DESNIVEL_ZONA_M,
  })
  const disposicao = blocos
    ? withFlownSight(
        layoutBlocks({
          blocks: blocos,
          bases,
          zones,
          vlosM: c.vlos,
          speed: r.speed,
          elevationAt: elevacao,
        }),
        flownRoutes(blocos, relevo),
        c.vlos,
      )
    : null
  const { overheadS, lineChangeS } = timeModelFor(r.params, r.sensor.type)
  const lista = blocos ?? [
    { id: 1, lines: plan.lines, waypoints: plan.waypoints, timeS: plan.stats.flightTimeS },
  ]
  const voos = []
  const semRota = []
  lista.forEach((b, i) => {
    const voado = !comRelevo ? b : blocos ? relevo.blocks3[i] : relevo
    const rotulo = `voo ${b.id}/${lista.length}`
    if (!(voado.waypoints?.length >= 2)) return semRota.push(rotulo)
    const voo = criarVoo(voado.waypoints, rotulo, c.a, r.speed)
    // os pontos do trânsito à volta de uma zona, e de onde se descola (#279)
    const transito = r.transits?.[i] ?? null
    voos.push({ ...voo, b, refElev: voado.refElev, transit: voado.transit ?? null, transito })
  })
  const ctx = {
    c,
    r,
    plan,
    blocos,
    lista,
    voos,
    semRota,
    relevo,
    comRelevo,
    disposicao,
    overheadS,
    lineChangeS,
    linhasCal: new Set(plan.lines.slice(0, plan.calLines ?? 0)),
  }
  return { ...ctx, preflight: correrPreflight(ctx) }
}

/** Os parâmetros de exportação, um por voo, e quantos voos a exportação leva. */
export function exportacaoDaArea({ c, r, plan, blocos, relevo, disposicao, lineChangeS }) {
  const p = r.params
  const linhas = isLineSurvey(r.sensor.type)
  const ex = buildAreaExport({
    missionName: 'm',
    plan,
    terrainResult: relevo,
    blocks: blocos,
    spacingM: r.spacingM,
    photoMode: r.photoMode,
    sensorType: r.sensor.type,
    altitude: p.altitude,
    speed: r.speed,
    wpml: wpmlDe(c),
    photoIntervalM: r.intervalM,
    photoStepM: r.options.export.photoStepM,
    triggerMode: p.triggerMode,
    gimbalPitch: p.gimbalPitch,
    crosshatch: p.crosshatch,
    includeNadir: p.includeNadir,
    tieLine: p.tieLine,
    waypointStops: p.waypointStops,
    layout: disposicao,
    fixedHeadingDeg: p.headingMode === 'fixed' ? p.headingDeg : null,
    coordinatedTurnM: linhas ? MAG_TURN_DAMPING_M : pointCloudTurnM(r.sensor),
    coordinatedCornerM: linhas ? magCornerDampingM(p.overshoot) : null,
    frontOverlapPct: p.frontOverlap,
    lineChangeS,
  })
  return {
    voosExportados: ex.blocks?.length ?? null,
    params: ex.blocks ? ex.blocks.map((b) => blockExportParams(ex.params, b)) : [ex.params],
  }
}
