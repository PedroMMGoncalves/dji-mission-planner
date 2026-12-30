/**
 * O cartão «Parâmetros de voo» com câmara ou LiDAR: o cabeçalho, a frase do resultado e o
 * estado do que está na gaveta, que só realça o que se mudou.
 */
import { describe, expect, test } from 'vitest'
import {
  coverageSummary,
  drawerGroups,
  drawerState,
  flightResult,
} from '../../src/components/panel/flightState.js'
import { sensorControls } from '../../src/data/sensorTypes.js'
import { translate } from '../../src/i18n.jsx'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { cameraPace } from '../../src/mission/photoPace.js'

const pt = (k, v) => translate('pt', k, v)
const comP = (change) => ({ ...DEFAULT_PARAMS, ...change })
const CAMERA = sensorControls({ type: 'camera' })
const L3 = sensorControls({ type: 'lidar', pointCloud: {} })
const MAPPER = sensorControls({ type: 'lidar' })

describe('o cabeçalho', () => {
  test('só as sobreposições que valem', () => {
    expect(coverageSummary(pt, comP({}), false)).toBe('80/70 %')
    expect(coverageSummary(pt, comP({ sideOverlap: 50 }), true)).toBe('50 % lateral')
    expect(coverageSummary(pt, comP({ intervalMode: 'manual' }), false)).toBe('70 % lateral')
    for (const lidar of [true, false])
      expect(coverageSummary(pt, comP({ spacingMode: 'manual', manualSpacing: 30 }), lidar)).toBe(
        '30 m entre linhas',
      )
  })
})

describe('a frase do resultado', () => {
  const pace = (o) =>
    cameraPace({ askedM: 10.94, speed: 10, payload: { minTriggerS: 0.7 }, alongM: 54.7, ...o })

  test('câmara: linhas e fotografias', () => {
    expect(flightResult(pt, { params: comP({}), spacingM: 24.61, acrossM: 82, pace: pace() })).toBe(
      '24.6 m entre linhas e uma foto a cada 10.9 m.',
    )
    expect(flightResult(pt, { params: comP({}), spacingM: null })).toBeNull()
  })

  test('a distância entre fotografias é a que a câmara consegue, e não a pedida', () => {
    const slow = pace({ askedM: 4, payload: { minTriggerS: 2 } })
    expect(slow.limited).toBe(true)
    expect(flightResult(pt, { params: comP({}), spacingM: 24, acrossM: 80, pace: slow })).toBe(
      '24 m entre linhas e uma foto a cada 20 m.',
    )
  })

  test('uma foto por waypoint: o passo do plano, e não o pedido; sem plano, o máximo', () => {
    const escrito = pace({ askedM: 200, alongM: 400 })
    const o = { spacingM: 24, acrossM: 80, pace: escrito }
    const params = comP({ triggerMode: 'waypoint', intervalMode: 'manual' })
    const steps = { minM: 166.52, maxM: 166.71 }
    expect(flightResult(pt, { ...o, params, steps })).toBe(
      '24 m entre linhas e uma foto a cada 166.7 m (58 % de sobreposição frontal).',
    )
    expect(flightResult(pt, { ...o, params, steps: { minM: 160, maxM: 200 } })).toBe(
      '24 m entre linhas e uma foto a cada 160–200 m (50–60 % de sobreposição frontal).',
    )
    expect(flightResult(pt, { ...o, params })).toBe(
      '24 m entre linhas e uma foto a cada 200 m, no máximo (50 % de sobreposição frontal).',
    )
    // por distância, o plano não tem pontos de fotografia: vale o intervalo
    expect(flightResult(pt, { ...o, params: { ...params, triggerMode: 'distance' }, steps })).toBe(
      '24 m entre linhas e uma foto a cada 200 m (50 % de sobreposição frontal).',
    )
  })

  test('valores escritos à mão: a sobreposição que dão', () => {
    const params = comP({ spacingMode: 'manual', manualSpacing: 30, intervalMode: 'manual' })
    expect(
      flightResult(pt, { params, spacingM: 30, acrossM: 81, pace: pace({ askedM: 20 }) }),
    ).toBe(
      '30 m entre linhas (63 % de sobreposição lateral) e uma foto a cada 20 m (63 % de sobreposição frontal).',
    )
    expect(flightResult(pt, { params, spacingM: 120, acrossM: 81 })).toBe(
      '120 m entre linhas (sem sobreposição lateral).',
    )
  })

  test('LiDAR: a densidade, com o intervalo do relevo; sem a taxa, só as linhas', () => {
    const o = { params: comP({}), spacingM: 67.1, acrossM: 134 }
    const density = { mean: 521.2, minimum: 260.6 }
    expect(flightResult(pt, { ...o, density })).toBe(
      '67.1 m entre linhas. Densidade média de 521 pts/m², mínima de 261.',
    )
    expect(
      flightResult(pt, { ...o, density: { ...density, range: [180, 300] }, varies: true }),
    ).toBe(
      'À altura pedida, 67.1 m entre linhas. Densidade média de 521 pts/m², mínima de 180–300.',
    )
    expect(flightResult(pt, o)).toBe('67.1 m entre linhas.')
    expect(flightResult(pt, { ...o, l3PhotoPct: 61.1 })).toBe(
      '67.1 m entre linhas. Fotografias da L3 com 61 % de sobreposição frontal.',
    )
  })

  test('LiDAR sem densidade mínima: só a média, sem explicação', () => {
    const o = { params: comP({}), spacingM: 56, acrossM: 112 }
    for (const minimumWhy of ['profile', 'overlap'])
      expect(flightResult(pt, { ...o, density: { mean: 425.4, minimum: null, minimumWhy } })).toBe(
        '56 m entre linhas. Densidade média de 425 pts/m².',
      )
  })
})

describe('o estado no botão da gaveta', () => {
  const tf = { enabled: true, tolerance: 5 }
  /** O texto, com o que se mudou entre parênteses rectos. */
  const state = (change, uses = CAMERA, o = {}) =>
    drawerState(
      drawerGroups(pt, comP(change), { uses, spacingM: 25, terrainFollow: tf, ...o }),
      uses !== CAMERA,
    )
      .map((i) => (i.changed ? `[${i.text}]` : i.text))
      .join(' · ')

  test('sem alterações, nada realçado', () => {
    expect(state({})).toBe('uma passagem · câmara a −90°')
    expect(state({}, L3)).toBe('uma passagem · sem margem')
    expect(state({}, MAPPER)).toBe('uma passagem · sem margem')
  })

  test('dupla grelha oblíqua', () => {
    expect(state({ crosshatch: true, includeNadir: true, gimbalPitch: -60 })).toBe(
      '[dupla grelha] · [passagem nadir] · [câmara a −60°]',
    )
    // a passagem nadir só existe com a dupla grelha
    expect(state({ includeNadir: true })).toBe('uma passagem · câmara a −90°')
  })

  test('cada valor da gaveta aparece quando se muda', () => {
    const changed = {
      tieLine: true,
      spacingMode: 'manual',
      bufferPct: 10,
      overshoot: 20,
      triggerMode: 'waypoint',
      intervalMode: 'manual',
      waypointStops: 'all',
      headingMode: 'fixed',
    }
    for (const [k, v] of Object.entries(changed))
      expect(state({ [k]: v }, CAMERA, { stopsShown: true }), k).toMatch(/\[/)
    expect(state(changed, CAMERA, { stopsShown: true }).match(/\[/g)).toHaveLength(
      Object.keys(changed).length,
    )
    expect(state({}, CAMERA, { terrainFollow: { enabled: true, tolerance: 2 } })).toMatch(
      /\[tolerância 2 m\]/,
    )
  })

  test('o que o sensor impõe ou não usa não conta como alteração', () => {
    expect(state({ overshoot: 30 }, L3, { overshootMinM: 30 })).toBe('uma passagem · sem margem')
    expect(state({ gimbalPitch: -60, triggerMode: 'time', headingMode: 'fixed' }, L3)).toBe(
      'uma passagem · sem margem',
    )
    expect(state({ headingMode: 'fixed', headingDeg: 30 }, MAPPER)).toBe(
      'uma passagem · sem margem · [rumo fixo a 30°]',
    )
    expect(state({ waypointStops: 'all' })).toBe('uma passagem · câmara a −90°')
    expect(state({}, CAMERA, { terrainFollow: { enabled: false, tolerance: 2 } })).toBe(
      'uma passagem · câmara a −90°',
    )
  })
})
