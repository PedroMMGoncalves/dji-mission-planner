/**
 * O que o ecrã e o papel dizem da L3 contra o que os KMZ levam: o «Tempo na missão» é a soma
 * das durações dos ficheiros, e as calibrações do IMU a meio das linhas contam-se.
 */
import { describe, expect, test } from 'vitest'
import MissionReport from '../../src/components/MissionReport.jsx'
import { AIRCRAFT, PAYLOADS, lidarAcquisition } from '../../src/data/drones.js'
import { specLine } from '../../src/i18n/spec.js'
import { translate } from '../../src/i18n.jsx'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { missionTimeOf } from '../../src/mission/blocks.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { aggregatePlans } from '../../src/utils/geo.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { rect } from '../lib/limiares.mjs'
import { reportProps, specOf, textOf } from '../lib/relatorio.mjs'

const RELEVO = { elevationAt: (lon) => 100 + 8 * Math.sin(lon * 900), resolutionM: 10 }

/** Uma missão da L3 e os WPML dos seus voos. */
function missao({ w = 700, mode = 'none', imu = true, terreno = false, usefulMin = 30 }) {
  const tuning = { L3: { imuCalibration: imu } }
  const project = {
    drone: { aircraftId: 'M400', payloadId: 'L3' },
    payloadTuning: tuning,
    battery: { usefulMin },
    ring: rect(0, 0, w, 400),
    bases: [],
    params: { ...DEFAULT_PARAMS, altitude: 60, speed: 5, sideOverlap: 30, angle: 90 },
    split: { ...DEFAULT_SPLIT, mode },
    terrainFollow: { enabled: terreno, tolerance: 5 },
  }
  const m = planMissionFromProject(project, terreno ? { terrain: RELEVO } : {})
  const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.L3, null, {
    wpmlVersion: '1.0.6',
    acquisition: lidarAcquisition(PAYLOADS.L3, tuning.L3),
  })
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
  const xmls = (out.blocks ?? [null]).map((b) =>
    buildWaylinesWPML(b ? blockExportParams(out.params, b) : out.params),
  )
  return { x: { m, project, layout: null }, xmls }
}
const duracao = (xmls) => xmls.reduce((s, x) => s + Number(/<wpml:duration>([^<]+)</.exec(x)[1]), 0)
const calibracoes = (xmls) =>
  xmls.reduce((n, x) => n + (x.match(/>aircraftCalibration</g)?.length ?? 0), 0)

describe('tempo na missão', () => {
  for (const [nome, o] of [
    ['numa rota só', {}],
    ['dividida em voos', { mode: 'lines', usefulMin: 12 }],
    ['a seguir o terreno', { mode: 'lines', usefulMin: 12, terreno: true }],
    ['sem calibração do IMU', { imu: false }],
  ])
    test(`${nome}: é a duração dos KMZ`, () => {
      const { x, xmls } = missao(o)
      if (o.mode) expect(xmls.length).toBeGreaterThan(1)
      const { stats } = x.m.planOk
      expect(Math.abs(missionTimeOf(stats) - duracao(xmls))).toBeLessThan(1 + xmls.length)
      const total = aggregatePlans([stats], { batteryMin: 30 })
      expect(total.flightTimeS).toBeCloseTo(missionTimeOf(stats), 6)
    })
  test('sem calibrações, é o tempo da rota', () => {
    expect(missionTimeOf({ flightTimeS: 60 })).toBe(60)
    expect(missionTimeOf(null)).toBeNull()
  })
})

describe('calibrações do IMU a meio das linhas', () => {
  const pt = (k, v) => translate('pt', k, v)
  for (const terreno of [false, true])
    test(`contam-se as do ficheiro${terreno ? ', com seguimento de terreno' : ''}`, () => {
      const { x, xmls } = missao({ w: 2600, mode: 'lines', usefulMin: 25, terreno })
      const meio = calibracoes(xmls) - 2 * xmls.length
      expect(specOf(x).acquisition.imuMid).toBe(meio)
      if (terreno) return
      expect(meio).toBeGreaterThan(1)
      const frase = `mais ${meio} a meio das linhas longas`
      expect(specLine(pt, specOf(x))).toContain(frase)
      expect(textOf(MissionReport, reportProps(x))).toContain(frase)
    })
  test('sem linhas longas, ou sem calibração, não se fala delas', () => {
    for (const o of [{}, { w: 2600, imu: false }])
      expect(specLine(pt, specOf(missao(o).x))).not.toContain('a meio')
  })
})
