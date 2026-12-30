/**
 * As fotografias RGB da L3 que se mostram (Métricas, relatório e operação do dia) são as que
 * o KMZ dispara: contam-se no próprio ficheiro, grupo a grupo (startTimeLapse, com o seu
 * intervalo), e comparam-se. Mostrava-se «—».
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS, lidarAcquisition } from '../../src/data/drones.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { photoCounting } from '../../src/mission/areaPipeline/options.js'
import { withPhotoCounts } from '../../src/mission/blocks.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { PC_LINE_CALIBRATION, calibrationS, pointCloudTurnM } from '../../src/mission/pointCloud.js'
import { qualityStatsFor } from '../../src/mission/qualityStats.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { shortDistM } from '../../src/utils/geo.js'

const lat0 = 38.7
const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
const em = (x, y) => [-9.14 + x / mLon, lat0 + y / 110574]
const tags = (xml, t) =>
  [...xml.matchAll(new RegExp(`<wpml:${t}>([^<]*)</wpml:${t}>`, 'g'))].map((m) => m[1])

/** As fotos de um ficheiro, só com o que lá está escrito. */
function noFicheiro(xml) {
  const pts = [...xml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) => [+m[1], +m[2]])
  const h = tags(xml, 'executeHeight').map(Number)
  const v = Number(tags(xml, 'autoFlightSpeed')[0])
  const grupos = [...xml.matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g)].map(
    (m) => ({
      from: Number(tags(m[1], 'actionGroupStartIndex')[0]),
      to: Number(tags(m[1], 'actionGroupEndIndex')[0]),
      funcs: tags(m[1], 'actionActuatorFunc'),
      every: Number(tags(m[1], 'minShootInterval')[0]),
    }),
  )
  const meio = grupos.filter((g) => g.funcs.join() === 'aircraftCalibration').map((g) => g.from)
  let n = 0
  for (const g of grupos.filter((x) => x.funcs.includes('startTimeLapse'))) {
    let s = 0
    for (let i = g.from; i < g.to; i++)
      s += Math.hypot(shortDistM(pts[i], pts[i + 1]), h[i + 1] - h[i]) / v
    s += meio.filter((i) => i > g.from && i < g.to).length * calibrationS(PC_LINE_CALIBRATION, v)
    n += Math.floor(s / g.every) + 1
  }
  return { n, grupos: grupos.filter((x) => x.funcs.includes('startTimeLapse')).length }
}

function missao({
  w = 600,
  h = 400,
  acquisition = null,
  battery = null,
  terrain = null,
  params,
} = {}) {
  const r = planMissionFromProject({
    drone: { aircraftId: 'M400', payloadId: 'L3' },
    ring: [em(0, 0), em(w, 0), em(w, h), em(0, h)],
    params: { ...DEFAULT_PARAMS, altitude: 80, speed: 6, frontOverlap: 70, ...params },
    ...(acquisition ? { payloadTuning: { L3: acquisition } } : {}),
    ...(battery ? { battery: { usefulMin: battery }, split: { mode: 'lines' } } : {}),
    ...(terrain ? { terrain, terrainFollow: { enabled: true, tolerance: 5 } } : {}),
  })
  const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.L3, null, {
    wpmlVersion: '1.0.6',
    acquisition: lidarAcquisition(PAYLOADS.L3, acquisition),
  })
  const out = buildAreaExport({
    missionName: 'l3',
    plan: r.plan,
    terrainResult: r.terrainResult,
    blocks: r.blocks,
    spacingM: r.spacingM,
    sensorType: 'lidar',
    altitude: r.params.altitude,
    speed: r.speed,
    wpml,
    waypointStops: r.params.waypointStops,
    coordinatedTurnM: pointCloudTurnM(r.sensor),
    frontOverlapPct: r.params.frontOverlap,
    gimbalPitch: r.params.gimbalPitch,
  })
  const files = out.blocks ? out.blocks.map((b) => blockExportParams(out.params, b)) : [out.params]
  return { r, ficheiros: files.map((f) => noFicheiro(buildWaylinesWPML(f))) }
}

describe('as fotos da L3 são as do KMZ', () => {
  const relevo = { elevationAt: (lon) => 100 + 25 * Math.sin((lon + 9.14) * mLon * 0.01) }
  for (const [nome, o] of [
    ['um voo', {}],
    ['com o relevo', { terrain: relevo }],
    ['linhas longas, com calibrações a meio', { w: 2600, h: 200 }],
    ['sem a calibração do IMU, de uma vez', { acquisition: { imuCalibration: false } }],
    ['em vários voos', { w: 900, h: 900, battery: 12 }],
  ])
    test(nome, () => {
      const { r, ficheiros } = missao(o)
      const soma = ficheiros.reduce((n, f) => n + f.n, 0)
      expect(soma).toBeGreaterThan(20)
      // (uma foto por grupo: as coordenadas do ficheiro estão arredondadas)
      const folga = ficheiros.reduce((n, f) => n + f.grupos, 0) * 0.1 + 1
      expect(Math.abs(r.plan.stats.photoCount - soma)).toBeLessThanOrEqual(folga)
      if (!r.blocks) return
      expect(ficheiros.length).toBeGreaterThan(1)
      const contagem = photoCounting(null, r)
      const voos = withPhotoCounts(r.blocks, r.terrainResult, contagem)
      voos.forEach((b, i) => expect(Math.abs(b.photos - ficheiros[i].n)).toBeLessThanOrEqual(1))
    })

  test('o intervalo nas Métricas é o do ficheiro, em segundos; o Mapper+ não tem fotos', () => {
    const { r } = missao()
    const photoCount = photoCounting(null, r)
    const q = qualityStatsFor('area', { area: { photoCount, speed: r.speed }, sensor: r.sensor })
    expect(q).toMatchObject({ triggerMode: 'time', intervalS: photoCount.everyS })
    expect(q.interval).toBeCloseTo(photoCount.everyS * r.speed, 9)
    expect(photoCounting(null, { ...r, sensor: { type: 'lidar' } })).toBeNull()
  })
})
