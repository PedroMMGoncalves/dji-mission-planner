/**
 * Os números que se conferem no comando ou se escrevem nos campos: com as casas que o KMZ leva,
 * e os mesmos no cartão, no preflight, na ficha e no relatório.
 */
import { describe, expect, test } from 'vitest'
import { lowFrontOverlap } from '../../src/components/panel/flightState.js'
import DICT from '../../src/i18n.jsx'
import { heightRange } from '../../src/i18n/format.js'
import { specLine } from '../../src/i18n/spec.js'
import { surveyLinesByFlight } from '../../src/mission/areaPipeline/surveyLines.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { singleRouteSheet } from '../../src/mission/fieldSheet.js'
import { lineTableCsv, magMaxSpacingM, magVerdict } from '../../src/mission/magnetometer.js'
import { loweredText, paceText } from '../../src/mission/photoPace.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { fileNumber } from '../../src/utils/units.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

const texto = (lang) => (key, vars) =>
  (DICT[key]?.[lang] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? `{${k}}`))

describe('altura e velocidade com as casas do ficheiro', () => {
  test('a tabela das linhas em CSV leva a velocidade do KMZ, e o rumo não passa de 359.9', () => {
    const linha = { line: 1, planLine: 1, type: 'line', flight: 1, startLon: -9, startLat: 38 }
    const [cab, uma] = lineTableCsv([
      {
        ...linha,
        endLon: -9,
        endLat: 38.01,
        bearingDeg: 359.98,
        flownM: 1110,
        usefulM: 1070,
        heightAglM: 33.3,
        speedMs: 7.25,
        heightReqM: 33.3,
      },
    ]).split('\n')
    const de = (col) => uma.split(',')[cab.split(',').indexOf(col)]
    expect([de('speed_ms'), de('height_req_m'), de('bearing_deg')]).toEqual(['7.25', '33.3', '0.0'])
  })

  test('33, 33.3 e 7.25, sem zeros inúteis, nos dois idiomas', () => {
    expect([33, 33.3, 7.25, 10, 0.1 + 0.2].map(fileNumber)).toEqual([33, 33.3, 7.25, 10, 0.3])
    const spec = { kind: 'lines', altitudeM: 33.3, speedMS: 7.25, spacingM: null }
    for (const lang of ['pt', 'en']) {
      expect(specLine(texto(lang), spec)).toMatch(/33\.3 m.*7\.25 m\/s/)
      expect(specLine(texto(lang), { ...spec, followM: 5 })).toMatch(/33\.3 m.*7\.25 m\/s/)
      const inteiros = specLine(texto(lang), { ...spec, altitudeM: 33, speedMS: 7 })
      expect(inteiros).toMatch(/33 m/)
      expect(inteiros).toMatch(/[^.\d]7 m\/s/)
      expect(heightRange(texto(lang), 33.3, 33.3)).toBe('33.3')
    }
    const aviso = { actualS: 1, minS: 2, maxSpeed: 4, speed: 7.25, stepM: 5, overlapPct: 50 }
    expect(paceText(aviso)).toMatchObject({ v: '7.25', vmax: '4' })
    expect(loweredText({ speed: 7.25, asked: 10, minS: 2 })).toMatchObject({ v: '7.25' })
  })
})

describe('magnetómetro: o máximo do cartão é o do preflight e do botão', () => {
  test('a 33.3 m, «Modelação»: 16.6 nos três, e escrito no campo serve', () => {
    const o = { altitudeM: 33.3, objective: 'modelling' }
    const v = magVerdict({ ...o, spacingM: 40 })
    expect(v.vars).toEqual({ h: 33.3, max: 16.6 })
    expect(magMaxSpacingM(o)).toBe(16.6)
  })
  test('em todas as alturas e objectivos, o valor do cartão tira o aviso', () => {
    for (const objective of ['map', 'derivatives', 'modelling'])
      for (let h = 50; h <= 1200; h += 7) {
        const altitudeM = h / 10
        const v = magVerdict({ altitudeM, spacingM: 5 * altitudeM, objective })
        expect(v.ok).toBe(false)
        if (magMaxSpacingM({ altitudeM, objective }) == null) continue
        const depois = magVerdict({ altitudeM, spacingM: v.vars.max, objective })
        expect(depois.ok, `${objective} a ${altitudeM} m`).toBe(true)
      }
  })
})

describe('aviso de sobreposição frontal baixa', () => {
  const baixa = (overlapPct) =>
    lowFrontOverlap(
      { stepM: 20, askedM: 20, overlapPct, limited: false },
      { params: { triggerMode: 'distance' } },
    )
  test('compara o número que o cartão mostra: 59.6 lê-se 60 e não avisa', () => {
    expect([59.4, 59.6, 60, 50].map(baixa)).toEqual([true, false, false, true])
    expect(lowFrontOverlap(null, { params: {} })).toBe(false)
  })
})

describe('ficha de campo: o rumo das linhas do levantamento', () => {
  const missao = (split, params = {}) =>
    planMissionFromProject({
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      battery: { usefulMin: 30 },
      ring: rect(0, 0, 2000, 1500),
      holes: [],
      bases: [{ id: 'a', label: 'A', point: em(450, -50), radiusM: null }],
      params: {
        ...DEFAULT_PARAMS,
        altitude: 40,
        manualSpacing: 50,
        angle: 0,
        speed: 10,
        magCalibration: false,
        ...params,
      },
      split: { ...DEFAULT_SPLIT, ...split },
    })
  const rumo = (lines, waypoints) =>
    singleRouteSheet({
      label: 'A',
      point: em(0, 0),
      flightS: 600,
      equipment: null,
      way: { lines, waypoints },
    }).flights[0].lineDeg
  const nortSul = (l) => {
    const [a, b] = [paraM(l[0]), paraM(l[l.length - 1])]
    return Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0])
  }

  test('«Bateria», 2000 × 1500 m com linhas a norte: 0° nos voos todos', () => {
    const p = missao({ mode: 'battery' })
    const linhas = surveyLinesByFlight(p.planOk, p.blocks)
    expect(p.blocks.length).toBeGreaterThan(5)
    // há voos cuja linha mais comprida é de controlo
    const metros = (l) => {
      const [a, b] = [paraM(l[0]), paraM(l[l.length - 1])]
      return Math.hypot(b[0] - a[0], b[1] - a[1])
    }
    const maior = (b) => b.lines.reduce((m, l) => (metros(l) > metros(m) ? l : m))
    expect(p.blocks.some((b) => !nortSul(maior(b)))).toBe(true)
    for (const b of p.blocks) {
      expect(linhas.get(b.id).every(nortSul), String(b.id)).toBe(true)
      expect(rumo(linhas.get(b.id), b.waypoints), String(b.id)).toBe(0)
    }
  })
  test('voo único, e as divisões que cortam o plano por ordem', () => {
    const uma = missao({ mode: 'none' })
    expect(surveyLinesByFlight(uma.planOk, null).get(null).every(nortSul)).toBe(true)
    const area = missao({ mode: 'area' })
    const linhas = surveyLinesByFlight(area.planOk, area.blocks)
    // um voo só de controlo diz o rumo das que tem
    for (const b of area.blocks) expect(linhas.get(b.id).length, String(b.id)).toBeGreaterThan(0)
    expect(surveyLinesByFlight(null, null).get(null)).toEqual([])
  })
})

test('a altura e a velocidade do preflight são as do ficheiro', () => {
  const [item] = preflightArea({
    plan: { waypoints: [em(0, 0), em(9, 9)], stats: {} },
    lidarRange: { altitudeM: 7.25, minRangeM: 10 },
  }).filter((i) => i.code === 'lidar-too-low')
  expect(item.params.alt).toBe(7.25)
})
