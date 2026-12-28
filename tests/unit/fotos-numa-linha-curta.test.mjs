/**
 * Uma foto por waypoint, e uma linha curta entre duas zonas a não sobrevoar: as fotografias
 * não podem passar das pontas, e ficam mais juntas do que a câmara acompanha. O preflight
 * avisa, com o tempo que se mede no ficheiro.
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS } from '../../src/data/drones.js'
import { translate } from '../../src/i18n.jsx'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { normalizeProject } from '../../src/mission/project.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { paraM, rect } from '../lib/limiares.mjs'

const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.P1, null, { wpmlVersion: '1.0.6' })
const planear = (folgaM, { split = {}, ...params } = {}) =>
  planMissionFromProject(
    normalizeProject({
      version: 2,
      missionName: 'm',
      drone: { aircraftId: 'M400', payloadId: 'P1' },
      ring: rect(0, 0, 400, 200),
      params: {
        ...{ angle: 90, overshoot: 0, altitude: 60, speed: 15, frontOverlap: 80, sideOverlap: 60 },
        ...{ triggerMode: 'waypoint', waypointStops: 'corners', ...params },
      },
      // duas zonas, com um corredor de `folgaM` entre as margens
      split: {
        mode: 'none',
        outsideZones: folgaM
          ? [rect(100, -50, 90, 170), rect(200 + folgaM + 10, -50, 90, 170)]
          : [],
        noFlyMarginM: 10,
        ...split,
      },
      battery: { batteryId: 'x', usefulMin: 30 },
    }),
    { vlosM: 3000 },
  )
const aviso = (m) =>
  preflightFor('area', {
    plan: m.planOk,
    blocks: m.blocks,
    speed: m.speed,
    triggerWarn: m.pace.warn,
    speedLowered: m.pace.lowered,
    minPhotoStepM: m.pace.minStepM,
  }).filter((i) => i.code === 'shutter-short-line')

/** O menor tempo (s) entre fotografias seguidas, sem as que têm uma paragem nas duas. */
function menorTempo(m) {
  const out = buildAreaExport(
    areaExportInput({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: m.terrainResult,
      blocks: m.blocks,
      layout: null,
      options: m.options.export,
      wpml,
      intervalS: null,
      safety: null,
    }),
  )
  const params = out.blocks ? out.blocks.map((b) => blockExportParams(out.params, b)) : [out.params]
  let min = Infinity
  for (const xml of params.map((p) => buildWaylinesWPML(p))) {
    const v = Number(/<wpml:autoFlightSpeed>([^<]*)</.exec(xml)[1])
    const fotos = [...xml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)]
      .map(([, p]) => p)
      .filter((p) => /takePhoto/.test(p))
      .map((p) => paraM(/<coordinates>\s*([-\d.]+),([-\d.]+)/.exec(p).slice(1).map(Number)))
    fotos.slice(1).forEach((p, i) => {
      min = Math.min(min, Math.hypot(p[0] - fotos[i][0], p[1] - fotos[i][1]) / v)
    })
  }
  return min
}

describe('linha curta entre duas zonas', () => {
  test('avisa com o tempo que está no ficheiro', () => {
    const m = planear(16)
    const real = menorTempo(m)
    expect(real).toBeLessThan(PAYLOADS.P1.minTriggerS - 0.05)
    const [w, ...mais] = aviso(m)
    expect(mais).toEqual([])
    expect(w).toMatchObject({ level: 'warn', params: { min: '0.7', s: real.toFixed(2) } })
    expect(w.params.n).toBeGreaterThan(1)
    for (const lang of ['pt', 'en']) {
      const texto = translate(lang, 'preflight.shutter-short-line', w.params)
      expect(texto).toContain(real.toFixed(2))
      expect(texto).not.toMatch(/\{/)
    }
  })

  test('com a área em células também', () => {
    expect(aviso(planear(16, { split: { mode: 'tiles', tileSize: 200 } }))).toHaveLength(1)
  })

  test('sem zonas, com lugar para as fotografias, ou a parar em cada foto: nada a dizer', () => {
    for (const m of [planear(0), planear(20), planear(16, { waypointStops: 'all' })])
      expect(aviso(m)).toEqual([])
    expect(menorTempo(planear(20))).toBeGreaterThan(PAYLOADS.P1.minTriggerS - 0.005)
  })
})
