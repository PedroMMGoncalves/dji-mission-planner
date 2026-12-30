/**
 * LiDAR (#223, src/mission/limits/lidar.js): cada limiar com um caso logo
 * aquém e outro logo além.
 */
import { describe, expect, test } from 'vitest'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { groundGrid, lidarCoverage } from '../../src/mission/lidarCoverage.js'
import { densityProposal, planLidar } from '../../src/mission/lidarProposal.js'
import {
  calibrationS,
  pointCloudParams,
  pointCloudPhotos,
  pointCloudTurnM,
} from '../../src/mission/pointCloud.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { lineCalibrationsS, stopCostS, turnCostS } from '../../src/utils/geo/flightTime.js'
import { em, rect } from '../lib/limiares.mjs'

const linhas = (ys, { z = 100, x0 = -50, x1 = 1050 } = {}) =>
  ys.map((y, i) => {
    const h = Array.isArray(z) ? z[i] : z
    return [em(x0, y, h), em(x1, y, h)]
  })
/** Chão a 0 m e faixa de 90°: a 100 m de altura, 100 m para cada lado. */
const mede = (o) =>
  lidarCoverage({
    tracks: linhas(o.ys, o),
    areas: [{ ring: o.ring }],
    angleDeg: 90,
    spacingM: 100,
    tanHalf: 1,
    elevationAt: () => 0,
    resolutionM: 4,
    ...o.opts,
  })

describe('cobertura', () => {
  test('MIN_LIDAR_SIDE_OVERLAP_PCT: baixa com menos de 20 % entre faixas', () => {
    // faixas de 200 m: 20 % são linhas a 160 m
    const baixa = (d) => mede({ ys: [50, 50 + d], ring: rect(0, 0, 1000, 100 + d) }).low
    expect(baixa(159)).toBe(false)
    expect(baixa(161)).toBe(true)
  })
  test('GAP_MIN_WIDTH_M: uma falha de menos de 1 m não conta', () => {
    const falha = (m) => mede({ ys: [50, 250 + m], ring: rect(0, 0, 1000, 300) }).innerM2
    expect(falha(0.95)).toBe(0)
    expect(falha(1.05)).toBeGreaterThan(0)
  })
  test('GAP_MIN_AREA_M2: a partir de 100 m² entre linhas há uma falha', () => {
    const falha = (m) => mede({ ys: [50, 252], ring: rect(0, 0, m, 300) }).inner
    expect(falha(49)).toBe(false)
    expect(falha(51)).toBe(true)
  })
  test('EDGE_GAP_MAX_FRAC: na orla, até um milésimo da área', () => {
    const ys = Array.from({ length: 20 }, (_, i) => 50 + i * 100)
    // a última linha a 1950 m chega aos 2050
    const falha = (m) => mede({ ys, x0: -50, x1: 10_050, ring: rect(0, 0, 10_000, 2050 + m) }).gap
    expect(falha(2)).toBe(false)
    expect(falha(2.15)).toBe(true)
  })
  test('EDGE_LEFT_NOTE_FRAC: a orla que se tolera diz-se acima de 1 % da área', () => {
    const notas = (edgeM2) =>
      preflightArea({
        plan: { waypoints: [em(0, 0), em(9, 9)], stats: {} },
        lidarCoverage: { gap: false, low: false, areaM2: 10_000, innerM2: 0, edgeM2 },
      }).filter((i) => i.code === 'lidar-edge-left').length
    expect(notas(99)).toBe(0)
    expect(notas(101)).toBe(1)
  })
  test('EDGE_LEFT_WARN_FRAC e EDGE_LEFT_BLOCK_FRAC: 5 % avisa, 20 % bloqueia', () => {
    // uma linha com 200 m de faixa a varrer do limite: falta o resto da largura, bem menos do
    // que espaçamento²/2
    const orla = (largura) => {
      const c = mede({
        ys: [100],
        x1: 200,
        x0: -5,
        ring: rect(0, 0, 195, largura),
        opts: { spacingM: 190 },
      })
      return [c.edgeLow, c.gap]
    }
    expect(orla(200 / 0.955)).toEqual([false, false])
    expect(orla(200 / 0.945)).toEqual([true, false])
    expect(orla(200 / 0.81)).toEqual([true, false])
    expect(orla(200 / 0.79)).toEqual([false, true])
  })
  test('SAME_ROW_M: duas linhas a menos de 2 m são a mesma passagem', () => {
    // a segunda, muito mais baixa, é que fazia par com a vizinha
    const baixa = (d) =>
      mede({ ys: [50, 50 + d, 150], z: [100, 20, 100], ring: rect(0, 0, 1000, 200) }).low
    expect(baixa(1.9)).toBe(false)
    expect(baixa(2.1)).toBe(true)
  })
  test('END_SLACK_M: a linha pode acabar 1 m antes', () => {
    // cortes a cada 2 m, o último a 999
    const porVarrer = (x1) => mede({ ys: [50], x1, ring: rect(0, 0, 1000, 100) }).edgeM2
    expect(porVarrer(998.1)).toBe(0)
    expect(porVarrer(997.9)).toBeGreaterThan(0)
  })
  test('LIDAR_MAX_SAMPLES: numa área grande, o relevo lê-se em cerca de 30 000 pontos', () => {
    const ys = Array.from({ length: 40 }, (_, i) => 50 + i * 100)
    const { samples } = mede({ ys, x1: 10_050, ring: rect(0, 0, 10_000, 4000) })
    expect(samples).toBeGreaterThan(24_000)
    expect(samples).toBeLessThan(36_000)
  })
  /** Quantas cotas se lêem do original para responder a estes pontos. */
  const leituras = (ring, pontos) => {
    let n = 0
    const g = groundGrid({ elevationAt: () => (n++, 0), resolutionM: 2 }, ring)
    for (const p of pontos) g.elevationAt(p[0], p[1])
    return n
  }
  test('GROUND_PAD_M: a malha do relevo vai 200 m para lá da área', () => {
    // fora da malha lê-se sempre o original; dentro, cada nó uma só vez
    const duasVezes = (m) => leituras(rect(0, 0, 500, 500), [em(-m, 250), em(-m, 250)])
    expect(duasVezes(199)).toBe(4)
    expect(duasVezes(201)).toBe(2)
  })
  test('GRID_NODES: 40 000 nós, 200 por 200 numa área quadrada', () => {
    // uma linha de lado a lado lê duas filas de nós
    const pontos = Array.from({ length: 2000 }, (_, i) => em(-199 + i * 2.699, 2503))
    const n = leituras(rect(0, 0, 5000, 5000), pontos) / 2
    expect(n).toBeGreaterThanOrEqual(199)
    expect(n).toBeLessThanOrEqual(202)
  })
})

describe('propostas', () => {
  const contexto = {
    project: {
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      battery: { usefulMin: 30 },
      ring: rect(0, 0, 1500, 800),
      bases: [],
      params: {
        ...DEFAULT_PARAMS,
        altitude: 50,
        speed: 8,
        sideOverlap: 50,
        frontOverlap: 60,
        angle: 90,
      },
      split: { ...DEFAULT_SPLIT, mode: 'lines' },
    },
    terrain: { elevationAt: () => 100, resolutionM: 20 },
    terrainFollow: { enabled: false, tolerance: 5 },
    refElev: 100,
    posError: null,
  }
  const { plan } = planLidar(contexto)
  const faixaM = plan.footprint.across
  /** A maior densidade a que se chega: 90 % de sobreposição, à velocidade mínima. */
  const maior = planLidar(contexto, { sideOverlap: 90, speed: plan.aircraft.speedRange.min }).plan
    .densityMeanPerM2
  /** A densidade (pontos/m²) a uma velocidade e um espaçamento. */
  const densidade = (v, spacingM) => (plan.passes * plan.maxPrr) / (v * spacingM)

  test('MAX_PROPOSED_OVERLAP_PCT: não se propõe mais de 90 % de sobreposição', () => {
    expect(densityProposal(contexto, 0.98 * maior).error).not.toBe('unreachable')
    expect(densityProposal(contexto, 1.02 * maior).error).toBe('unreachable')
  })
  test('FASTER_RATE_FRAC: outra taxa só abaixo de 95 % do que a velocidade máxima daria', () => {
    // a máxima é a que dá as fotos pedidas: 0,4 × 0,82214 × 50 m em 2 s
    const limite = densidade(0.95 * 8.2, 0.8 * faixaM)
    expect(densityProposal(contexto, 0.98 * limite).faster).toBeNull()
    expect(densityProposal(contexto, 1.02 * limite).faster).not.toBeNull()
  })
})

describe('nuvem de pontos (L3)', () => {
  const fotos = (speed) => pointCloudPhotos({ altitudeM: 100, speed, frontOverlapPct: 80 })
  test('PC_PHOTO_FOOTPRINT: a foto cobre 0,82214 alturas no sentido do voo', () => {
    expect(fotos(5).intervalS * 5).toBeCloseTo(0.2 * 82.214, 9)
  })
  test('PC_MIN_SHOOT_S: nunca menos de 2,001 s entre fotos', () => {
    // 16,44 m em 2,001 s são 8,217 m/s
    expect(fotos(8.2).intervalS).toBeCloseTo(16.4428 / 8.2, 9)
    expect(fotos(8.23).intervalS).toBeCloseTo(2.00099945, 7)
  })
  test('PC_SHORT_TOL_PCT: abaixo da pedida só com mais de meio ponto a menos', () => {
    expect(fotos(8.41).short).toBe(false)
    expect(fotos(8.44).short).toBe(true)
  })
  test('PC_TURN_DAMPING_M: sem calibração do IMU, curvas coordenadas a 10 m', () => {
    expect(pointCloudTurnM({ pointCloud: { imuCalibration: false } })).toBe(10)
    expect(pointCloudTurnM({ pointCloud: { imuCalibration: true } })).toBeNull()
  })
  test('CALIBRATIONS_PER_FLIGHT: duas calibrações por voo', () => {
    const calibration = { times: 3, distanceM: 30 }
    const { pcCalibrationS } = pointCloudParams({}, { imuCalibration: true, calibration }, 6)
    expect(pcCalibrationS).toBeCloseTo(2 * calibrationS(calibration, 6), 9)
  })
  test('LINE_CALIBRATION_M: a meio de uma linha, uma ida e volta de 30 m', () => {
    const s = lineCalibrationsS([{ pointCloud: 'calibrate' }], 10)
    expect(s - stopCostS(1, 10) - 2 * turnCostS(10)).toBeCloseTo(6, 9)
  })
  test('PC_MAX_LINE_S: calibra-se a meio de uma linha de mais de 225 s', () => {
    const calibra = (m) => {
      const p = planMissionFromProject({
        drone: { aircraftId: 'M400', payloadId: 'L3' },
        battery: { usefulMin: 30 },
        ring: rect(0, 0, m, 100),
        bases: [],
        params: { ...DEFAULT_PARAMS, altitude: 50, speed: 8, angle: 90, pcImuCalibration: true },
        split: { ...DEFAULT_SPLIT, mode: 'none' },
      })
      return p.planOk.perWaypoint.some((w) => w?.pointCloud === 'calibrate')
    }
    // 1800 m a 8 m/s
    expect(calibra(1795)).toBe(false)
    expect(calibra(1805)).toBe(true)
  })
})
