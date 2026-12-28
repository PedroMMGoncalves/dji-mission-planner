/**
 * Fachada, órbita, circular e corredor (#223, src/mission/limits/modes.js):
 * cada limiar com um caso logo aquém e outro logo além.
 */
import { describe, expect, test } from 'vitest'
import { corridorFlightsForBases, planCorridorFlights } from '../../src/mission/corridorFlights.js'
import { shotPitches } from '../../src/mission/gimbal.js'
import {
  circularGrid,
  generateCircularPlan,
  suggestCircleRadius,
} from '../../src/utils/circular.js'
import {
  generateCorridorPlan,
  offsetPolylineMiter,
  offsetRuns,
  passOffsets,
  polylineLength,
  resamplePolyline,
} from '../../src/utils/corridor.js'
import { checkFaceClearance, generateFacePlan } from '../../src/utils/faceMode.js'
import { generateOrbitPlan } from '../../src/utils/orbit.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

/** Uma câmara que a `d` metros vê uma imagem de d × d metros. */
const camara = {
  type: 'camera',
  focalLength: 10,
  sensorWidth: 10,
  sensorHeight: 10,
  imageWidth: 1000,
  imageHeight: 1000,
}
const lidar = { type: 'lidar', fov: 70 }

describe('fachada', () => {
  const face = (linha, o) =>
    generateFacePlan(linha, { sensor: camara, faceHeightM: 40, standoffM: 10, speed: 3, ...o })
  const recta = (m) => [em(0, 0), em(m, 0)]
  test('STANDOFF_MIN_FRAC: a linha afastada nunca a menos de 95 % do afastamento', () => {
    // dentro de um U, a linha de uma perna fica à largura menos 10 m da outra
    const u = (largura) =>
      face([em(0, 40), em(0, 0), em(largura, 0), em(largura, 40)], { side: 'left' })
    expect(u(19.55).error).toBeUndefined()
    expect(u(19.45)).toEqual({ error: 'standoff-corner' })
  })
  test('FACE_MIN_STEP_M: passo entre fotografias acima de 0,1 m', () => {
    expect(face(recta(50), { verticalOverlapPct: 98.9 }).error).toBeUndefined()
    expect(face(recta(50), { verticalOverlapPct: 99.1 })).toEqual({ error: 'overlap-too-high' })
  })
  test('MIN_SAMPLE_STEP_M: e nunca se voa abaixo de 0,6 m', () => {
    const passo = (horizontalOverlapPct) => face(recta(63), { horizontalOverlapPct }).stats.hStepM
    expect(passo(93)).toBeCloseTo(0.7, 3)
    expect(passo(95)).toBeGreaterThanOrEqual(0.6)
    expect(passo(95)).toBeLessThan(0.61)
  })
  test('FACE_FLOOR_M: a passagem mais baixa a 5 m', () => {
    const baixa = (standoffM) => face(recta(50), { standoffM }).stats.heights[0]
    expect(baixa(9.8)).toBe(5)
    expect(baixa(10.2)).toBeCloseTo(5.1, 9)
  })
  test('CORNER_MIN_SPACING_M: uma linha afastada de menos de 2,15 m não é face', () => {
    expect(face(recta(2.1))).toEqual({ error: 'standoff-corner' })
    expect(face(recta(2.2)).error).toBeUndefined()
  })
  test('FACE_MIN_TURN_DEG: nos cantos, uma fotografia a mais por cada 5°', () => {
    // a viragem reparte-se pelos dois passos à volta do canto
    const aMais = (graus) => {
      const r = (graus * Math.PI) / 180
      const linha = [em(-100, 0), em(0, 0), em(100 * Math.cos(r), -100 * Math.sin(r))]
      const { stats } = face(linha, { standoffM: 100, horizontalOverlapPct: 95, side: 'right' })
      return stats.pointsPerPass - stats.samplesPerPass
    }
    expect(aMais(11)).toBe(0) // 5° de cada lado
    expect(aMais(12)).toBeGreaterThan(0) // 6°
  })
  test('FACE_CLEARANCE_M: relevo à frente do drone a menos de 15 m', () => {
    // a verificação lê o relevo a um, dois e três quartos do afastamento
    const ok = (standoffM) => {
      const p = face(recta(50), { standoffM })
      const encosta = (lon, lat) => (paraM([lon, lat])[1] < standoffM / 2 + 1 ? 999 : 0)
      return checkFaceClearance(p, encosta).ok
    }
    expect(ok(29)).toBe(false) // 14,5 m
    expect(ok(31)).toBe(true) // 15,5 m
  })
  test('FACE_FOOT_RISE_M: o solo debaixo do drone até 0,5 m acima do pé da face', () => {
    const p = face(recta(50))
    const ok = (z) => checkFaceClearance(p, () => z, { footElevM: 0 }).ok
    expect(ok(0.49)).toBe(true)
    expect(ok(0.51)).toBe(false)
  })
  test('SHOT_UP_MARGIN_DEG: as várias inclinações param 5° antes do limite', () => {
    expect(shotPitches([29], { min: -90, max: 35 })).toEqual([29])
    expect(shotPitches([31], { min: -90, max: 35 })).toEqual([30])
  })
})

describe('órbita', () => {
  const orbita = (o) =>
    generateOrbitPlan(em(0, 0), { sensor: camara, radiusM: 100, levels: [30], speed: 5, ...o })
  test('ORBIT_POINTS: de 8 a 120 pontos por volta', () => {
    const n = (horizontalOverlapPct) => orbita({ horizontalOverlapPct }).stats.pointsPerOrbit
    expect(n(0)).toBe(8) // 7 pedidos
    expect(n(25)).toBe(9)
    expect(n(94.7)).toBe(119)
    expect(n(94.8)).toBe(120) // 121 pedidos
  })
  test('ORBIT_PITCH_DEG: o gimbal sobe até 20°', () => {
    const pitch = (poiHeightM) => orbita({ poiHeightM }).perWaypoint[0].gimbalPitch
    expect(pitch(30 + 34.4)).toBe(19)
    expect(pitch(30 + 38.4)).toBe(20) // 21° pedidos
  })
  test('NO_CAMERA_POINTS: sem câmara, 24 pontos por volta', () => {
    expect(orbita({ sensor: lidar }).stats.pointsPerOrbit).toBe(24)
    const { stats } = generateCircularPlan(rect(0, 0, 50, 50), {
      sensor: lidar,
      radiusM: 50,
      overlapPct: 0,
      altitude: 50,
    })
    expect(stats.pointsPerCircle).toBe(24)
  })
  test('STOP_TIME_S e SHOT_TIME_S: 2 s por paragem e 2 s por inclinação', () => {
    const { stats, waypoints } = orbita({ capture: 'multi', shots: [0, -30, -60] })
    const paradoS = stats.flightTimeS - stats.pathLengthM / 5
    expect(paradoS / waypoints.length).toBeCloseTo(2 + 3 * 2, 6)
  })
})

describe('circular', () => {
  test('MAX_CIRCLES: 400 círculos, e não mais', () => {
    const grelha = (w) =>
      circularGrid(rect(0, 0, w, 1995), { radiusM: 50, overlapPct: 0, angleDeg: 0 })
    expect(grelha(1995).error).toBeUndefined()
    expect(grelha(2005)).toMatchObject({ error: 'too-many-circles', count: 420 })
  })
  test('RADIUS_STEP_M: o raio proposto é o menor múltiplo de 5 que serve', () => {
    const opts = { sensor: camara, overlapPct: 0, altitude: 60, angleDeg: 0 }
    const { radiusM } = suggestCircleRadius(rect(0, 0, 2090, 1990), opts)
    // 50 m são 21 × 20 círculos; 55 m, 19 × 19
    expect(radiusM).toBe(55)
  })
  test('MIN_POINTS_PER_CIRCLE e MAX_POINTS_PER_CIRCLE: de 12 a 120 pontos', () => {
    // a 100 m e −45°, 3,974 / (1 − sobreposição) pontos
    const n = (frontOverlapPct) => {
      const { stats } = generateCircularPlan(rect(0, 0, 50, 50), {
        sensor: camara,
        radiusM: 100,
        overlapPct: 0,
        altitude: 100,
        gimbalPitch: -45,
        frontOverlapPct,
      })
      return stats.pointsPerCircle
    }
    expect(n(62)).toBe(12) // 11 pedidos
    expect(n(68.2)).toBe(13)
    expect(n(96.646)).toBe(119)
    expect(n(96.716)).toBe(120) // 121 pedidos
  })
})

describe('corredor', () => {
  const eixo = (m) => [em(0, 0), em(m, 0)]
  const corredor = (m, o) =>
    generateCorridorPlan(eixo(m), {
      sensor: camara,
      altitude: 10,
      bufferM: 4,
      sideOverlapPct: 0,
      speed: 10,
      ...o,
    })
  test('CORRIDOR_MIN_SPACING_M: passagens a mais de 0,5 m', () => {
    expect(corredor(100, { sideOverlapPct: 94.9 }).error).toBeUndefined()
    expect(corredor(100, { sideOverlapPct: 95.1 })).toEqual({ error: 'overlap-too-high' })
  })
  test('MAX_PASSES: 200 passagens, e não mais', () => {
    expect(corredor(50, { bufferM: 999.5 }).stats.passCount).toBe(200)
    expect(corredor(50, { bufferM: 1000.5 })).toEqual({ error: 'too-many-passes' })
  })
  test('MAX_OFFSET_ALLOC: acima de 100 000 passagens só se conta', () => {
    expect(passOffsets(49_999.5, 1, 0)).toHaveLength(100_000)
    expect(passOffsets(50_000, 1, 0)).toEqual({ count: 100_001 })
  })
  test('CORRIDOR_MAX_SAMPLES: 20 000 pontos por polilinha', () => {
    const cortada = (m) =>
      Boolean(
        resamplePolyline(
          [
            [0, 0],
            [m, 0],
          ],
          1,
        ).truncated,
      )
    expect(cortada(19_998)).toBe(false)
    expect(cortada(19_999)).toBe(true)
  })
  test('CORRIDOR_STEP_M: o eixo amostra-se entre 0,5 e 10 m', () => {
    // com 20 000 pontos, dá para menos de 200 km e de 10 km
    const erro = (m, sideOverlapPct, altitude) => corredor(m, { sideOverlapPct, altitude }).error
    expect(erro(199_000, 0, 100)).toBeUndefined()
    expect(erro(201_000, 0, 100)).toBe('corridor-too-long')
    expect(erro(9_950, 90, 10)).toBeUndefined()
    expect(erro(10_050, 90, 10)).toBe('corridor-too-long')
  })
  test('MIN_RUN_M: um troço de menos de 5 m não é uma passagem', () => {
    const n = (m) =>
      offsetRuns(
        [
          [0, 0],
          [m, 0],
        ],
        3,
        0.5,
      ).length
    expect(n(4.9)).toBe(0)
    expect(n(5.1)).toBe(1)
  })
  test('ARC_STEP_RAD: o arco de uma junta anda de 5 em 5 graus', () => {
    const pontos = (graus) => {
      const r = (graus * Math.PI) / 180
      const eixoM = [
        [-50, 0],
        [0, 0],
        [50 * Math.cos(r), 50 * Math.sin(r)],
      ]
      return Math.max(offsetPolylineMiter(eixoM, 10).length, offsetPolylineMiter(eixoM, -10).length)
    }
    expect(pontos(5.1)).toBe(pontos(4.9) + 1)
  })
  test('CORRIDOR_BAND_M e CORRIDOR_BAND_FRAC: banda de 0,25 m, ou 1 % do desvio', () => {
    // dentro de um U, cada perna fica à largura menos o desvio da outra
    const voado = (largura, desvio) => {
      const u = [
        [0, 1000],
        [0, 0],
        [largura, 0],
        [largura, 1000],
      ]
      return offsetRuns(u, desvio, 1).reduce((s, r) => s + polylineLength(r), 0)
    }
    expect(voado(19.76, 10)).toBeGreaterThan(1500)
    expect(voado(19.74, 10)).toBeLessThan(500)
    expect(voado(199.05, 100)).toBeGreaterThan(1500)
    expect(voado(198.95, 100)).toBeLessThan(500)
  })

  const opts = { sensor: camara, altitude: 10, bufferM: 4, sideOverlapPct: 0, speed: 10 }
  const tempo = (m) => corredor(m).stats.flightTimeS
  test('CORRIDOR_SPLIT_MARGIN: cada voo ocupa até 95 % do tempo útil', () => {
    const voos = (usableS) => planCorridorFlights(eixo(3000), opts, { usableS }).flights.length
    expect(voos((1.001 * tempo(3000)) / 0.95)).toBe(1)
    expect(voos((0.999 * tempo(3000)) / 0.95)).toBe(2)
  })
  test('MAX_CORRIDOR_FLIGHTS: 60 voos, e não mais', () => {
    // 6 km em 60 voos de 100 m
    const divide = (k) =>
      planCorridorFlights(eixo(6000), opts, { usableS: (k * tempo(100)) / 0.95 })
    expect(divide(1.001).flights).toHaveLength(60)
    expect(divide(0.999).error).toBe('too-many-flights')
  })
  test('CORRIDOR_BASE_HALVINGS: com base, um troço corta-se até um quarto, e não mais', () => {
    const voos = [{ label: 'C-1', axis: eixo(3000), plan: corredor(3000) }]
    const divide = (k) =>
      corridorFlightsForBases(eixo(3000), voos, opts, {
        usableS: (tempo(3000 / 4) * k + 1000) / 0.95,
        transitOf: () => 1000,
      })
    expect(divide(1.001)).toHaveLength(4)
    expect(divide(0.999)).toBe(voos)
  })
})
