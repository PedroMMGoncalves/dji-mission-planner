/**
 * Um FOV de trabalho mais estreito do que o do LiDAR: o sensor continua a varrer o ângulo
 * todo, e só conta a parte dos impulsos que cai na faixa de trabalho.
 */
import { describe, expect, test } from 'vitest'
import { PAYLOADS, withAcquisition } from '../../src/data/drones.js'
import { specLine } from '../../src/i18n/spec.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { densityProposal } from '../../src/mission/lidarProposal.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { qualityStatsFor } from '../../src/mission/qualityStats.js'
import { computeFootprint, resolveSensor, workingPrr } from '../../src/utils/geo.js'
import { rect } from '../lib/limiares.mjs'
import { reportProps, specOf, textOf } from '../lib/relatorio.mjs'
import MissionReport from '../../src/components/MissionReport.jsx'

const tan = (deg) => Math.tan((deg * Math.PI) / 360)
const projecto = ({ fov = null, payloadId = 'L3', aircraftId = 'M400', params = {} } = {}) => ({
  drone: { aircraftId, payloadId },
  payloadTuning: fov ? { [payloadId]: { effectiveFov: fov } } : {},
  battery: { usefulMin: 30 },
  ring: rect(0, 0, 900, 600),
  bases: [],
  params: {
    ...DEFAULT_PARAMS,
    altitude: 50,
    speed: 8,
    sideOverlap: 50,
    frontOverlap: 60,
    angle: 90,
    ...params,
  },
  split: { ...DEFAULT_SPLIT, mode: 'none' },
})
const plano = (o) => planMissionFromProject(projecto(o))

describe('densidade com o FOV de trabalho', () => {
  for (const [nome, o] of [
    ['L3', {}],
    ['Mapper+', { payloadId: 'MAPPER_PLUS' }],
  ])
    test(`${nome}: estreitar o ângulo não aumenta a densidade`, () => {
      const cheio = plano(o)
      const nominal = PAYLOADS[o.payloadId ?? 'L3'].fov
      const meio = plano({ ...o, fov: nominal / 2 })
      expect(meio.spacingM).toBeLessThan(cheio.spacingM)
      // uma passagem deixa no chão os mesmos pontos por metro quadrado
      expect(meio.densityPerM2).toBeCloseTo(cheio.densityPerM2, 6)
      // e à mesma sobreposição passam tantas faixas como antes, a menos do que muda na orla
      const ganho = meio.densityMeanPerM2 / cheio.densityMeanPerM2
      expect(Math.abs(ganho - 1)).toBeLessThan(0.02)
    })
  test('à mesma distância entre linhas, a média perde os pontos de fora da faixa', () => {
    const params = { spacingMode: 'manual', manualSpacing: 20 }
    const cheio = plano({ params })
    const estreito = plano({ params, fov: 60 })
    // a orla tira menos à faixa mais estreita
    const parte = estreito.densityMeanPerM2 / cheio.densityMeanPerM2 / (tan(60) / tan(80))
    expect(parte).toBeGreaterThan(1)
    expect(parte).toBeLessThan(1.03)
  })
  test('a parte dos impulsos nunca passa de 1, e sem taxa não há densidade', () => {
    const l3 = withAcquisition(PAYLOADS.L3, {})
    expect(workingPrr(l3)).toBe(350_000)
    expect(workingPrr({ ...l3, effectiveFov: 100 })).toBe(350_000)
    expect(workingPrr({ ...l3, effectiveFov: 40 })).toBeCloseTo((350_000 * tan(40)) / tan(80), 6)
    expect(workingPrr({ type: 'lidar', fov: 70 })).toBeNull()
    expect(workingPrr(null)).toBeNull()
  })
  test('no corredor também', () => {
    const q = (fov) => {
      const payload = withAcquisition(PAYLOADS.L3, fov ? { effectiveFov: fov } : {})
      const sensor = resolveSensor(payload, {})
      const corridorFlight = { altitude: 50, frontOverlap: 60, sideOverlap: 50 }
      return qualityStatsFor('corridor', {
        area: {},
        sensor,
        payload,
        corridorFlight,
        corridorSpeed: 8,
      })
    }
    expect(q(40).footprint.across).toBeCloseTo(
      computeFootprint({ type: 'lidar', fov: 40 }, 50).across,
      9,
    )
    expect(q(40).pointDensity.mean).toBeCloseTo(q(null).pointDensity.mean, 6)
  })
})

describe('densidade pretendida', () => {
  const proposta = (fov, wanted) =>
    densityProposal(
      {
        project: projecto({ fov }),
        terrain: null,
        terrainFollow: { enabled: false, tolerance: 5 },
        posError: null,
      },
      wanted,
    )
  test('a proposta dá mesmo a densidade que promete', () => {
    const p = proposta(40, 600)
    expect(p.error).toBeUndefined()
    const obtida = plano({ fov: 40, params: p.patch }).densityMeanPerM2
    expect(obtida).toBeGreaterThanOrEqual(600 * 0.999)
    expect(p.density).toBeCloseTo(obtida, 6)
  })
  test('o máximo que se diz também conta só a faixa de trabalho', () => {
    // à mesma sobreposição, a faixa mais estreita só ganha o que a orla não lhe tira
    const cheio = proposta(null, 1e6)
    const estreito = proposta(40, 1e6)
    expect(cheio.error).toBe('unreachable')
    expect(estreito.maxDensity / cheio.maxDensity).toBeGreaterThan(0.99)
    expect(estreito.maxDensity / cheio.maxDensity).toBeLessThan(1.05)
  })
})

describe('o ângulo de trabalho no papel', () => {
  const t = (k, v) => (v ? `${k} ${JSON.stringify(v)}` : k)
  const missao = (fov) => {
    const project = { ...projecto({ fov }), terrainFollow: { enabled: false } }
    return { m: planMissionFromProject(project), project, layout: null }
  }
  test('vai na ficha e no relatório quando não é o do sensor', () => {
    const x = missao(60)
    expect(specOf(x).fov).toEqual({ workDeg: 60, fullDeg: 80 })
    expect(specLine(t, specOf(x))).toContain('spec.fov ')
    expect(textOf(MissionReport, reportProps(x))).toContain('60° de 80°')
  })
  test('e não se diz quando é', () => {
    const x = missao(null)
    expect(specOf(x).fov).toBeNull()
    expect(specLine(t, specOf(x))).not.toContain('spec.fov')
  })
})
