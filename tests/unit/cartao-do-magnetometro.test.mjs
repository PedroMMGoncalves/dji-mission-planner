/**
 * O cartão «Parâmetros de voo» com o magnetómetro: a frase que avalia a altura e o
 * espaçamento, pelos critérios do preflight, e o resumo dos grupos fechados, que só diz
 * o que se mudou.
 */
import { describe, expect, test } from 'vitest'
import {
  controlLinesSummary,
  designSummary,
  orientationSummary,
} from '../../src/components/panel/magSummary.js'
import DICT, { translate } from '../../src/i18n.jsx'
import { DEFAULT_PARAMS, DEFAULT_TERRAIN_FOLLOW } from '../../src/mission/defaults.js'
import { magVerdict } from '../../src/mission/magnetometer.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { generateFlightLines } from '../../src/utils/geo.js'
import { rect } from '../lib/limiares.mjs'

const pt = (k, v) => translate('pt', k, v)
const say = (o) => {
  const v = magVerdict({
    altitudeM: 100,
    spacingM: 50,
    objective: 'map',
    minSourceM: 100,
    ...o,
  })
  return v && [v.ok, pt(v.key, v.vars)]
}

// uma missão com uma só linha: só interessam os avisos do desenho
const ctx = {
  plan: generateFlightLines(rect(0, 0, 400, 400), {
    spacingM: 50,
    angleDeg: 90,
    bufferPct: 0,
    photoIntervalM: 0,
    speed: 10,
  }),
  blocks: null,
  speed: 10,
  batteryMin: 200,
  reservePct: 0,
  terrainFollow: { enabled: true },
  terrainCovers: true,
  terrainResult: {},
}

describe('a frase de avaliação', () => {
  test('diz só os usos que a razão permite', () => {
    expect(say({})).toEqual([true, 'Espaçamento adequado para mapa, derivadas e modelação.'])
    expect(say({ spacingM: 100 })).toEqual([true, 'Espaçamento adequado para mapa e derivadas.'])
    expect(say({ spacingM: 200 })).toEqual([true, 'Espaçamento adequado para mapa.'])
  })

  test('o que não serve o objectivo diz o máximo para esta altura', () => {
    expect(say({ altitudeM: 20 })).toEqual([
      false,
      'Espaçamento excessivo: a 20 m de altura, o máximo recomendado é 40 m.',
    ])
    expect(say({ spacingM: 150, objective: 'derivatives' })).toEqual([
      false,
      'Espaçamento excessivo para derivadas: a 100 m de altura, o máximo recomendado é 100 m.',
    ])
    expect(say({ altitudeM: 25, objective: 'modelling', spacingM: 25 })).toEqual([
      false,
      'Espaçamento excessivo para modelação: a 25 m de altura, o máximo recomendado é 12.5 m.',
    ])
  })

  test('a fonte mais pequena que se perde, só com o espaçamento bom', () => {
    const [ok, text] = say({ minSourceM: 80 })
    expect(ok).toBe(false)
    expect(text).toBe(
      'A altura de voo é superior à dimensão da fonte mais pequena (80 m), que pode não ser detectada.',
    )
    expect(say({ spacingM: 250, minSourceM: 80 })[1]).toMatch(/^Espaçamento excessivo/)
    expect(say({ minSourceM: 100 })[0]).toBe(true)
  })

  test('amarela se, e só se, o preflight avisa do espaçamento ou da fonte', () => {
    const codes = ['mag-reid-over', 'mag-objective-derivatives', 'mag-objective-modelling']
    let amber = 0
    for (const objective of ['map', 'derivatives', 'modelling'])
      for (const altitudeM of [15, 25, 50, 100])
        for (const spacingM of [10, 25, 50, 100, 200])
          for (const minSourceM of [20, 50, 100]) {
            const o = { objective, altitudeM, spacingM, minSourceM }
            const warned = preflightArea({ ...ctx, magnetometer: { ...o, controlEvery: 5 } })
              .filter((i) => i.level === 'warn')
              .some((i) => [...codes, 'mag-source-lost'].includes(i.code))
            expect(magVerdict(o).ok, JSON.stringify(o)).toBe(!warned)
            if (warned) amber += 1
          }
    expect(amber).toBeGreaterThan(20)
    expect(magVerdict({ altitudeM: 0, spacingM: 50 })).toBeNull()
  })
})

describe('o resumo dos grupos fechados', () => {
  const lines = (change = {}, tolerance = DEFAULT_TERRAIN_FOLLOW.tolerance, enabled = true) =>
    controlLinesSummary(pt, { ...DEFAULT_PARAMS, ...change }, { enabled, tolerance })

  test('sem alterações, nada', () => {
    expect(lines()).toBe('')
    expect(designSummary(pt, DEFAULT_PARAMS)).toBe('')
    expect(orientationSummary(pt, DEFAULT_PARAMS)).toBe('')
  })

  test('só os valores alterados', () => {
    expect(lines({ magMargin: true })).toBe('margem 100 m')
    expect(lines({ magControlEvery: 0, magCutS: 3 }, 2)).toBe(
      'sem linhas de controlo · corte 3 s · tolerância 2 m',
    )
    expect(designSummary(pt, { ...DEFAULT_PARAMS, magMinSourceM: 80 })).toBe('fonte 80 m')
    expect(orientationSummary(pt, { ...DEFAULT_PARAMS, magStrikeOn: true, magStrikeDeg: 40 })).toBe(
      'estruturas a 40°',
    )
  })

  test('o que está desligado não conta', () => {
    expect(lines({ magMarginM: 200 })).toBe('')
    expect(lines({}, 2, false)).toBe('')
    expect(lines({ magCalibration: false, magCalSideM: 200 })).toBe('')
    expect(orientationSummary(pt, { ...DEFAULT_PARAMS, magStrikeDeg: 40 })).toBe('')
  })

  test('cada parâmetro da gaveta aparece quando se muda', () => {
    const changed = {
      magControlEvery: 8,
      magCornerControl: true,
      magOverlapLines: 2,
      magReciprocal: true,
      magMargin: true,
      magCutS: 3,
      magCalSideM: 200,
      magCalHeightM: 80,
      magLineChangeS: 30,
      magOverheadMin: 5,
      magGroundMin: 4,
    }
    for (const [k, v] of Object.entries(changed)) expect(lines({ [k]: v }), k).not.toBe('')
    expect(lines(changed, 2).split(' · ')).toHaveLength(Object.keys(changed).length)
  })
})

test('«Menos linhas» e «Seguir o terreno» chamam-se assim com qualquer sensor', () => {
  expect(DICT['cp.orientation.optimal'].pt).toBe('Menos linhas')
  expect(DICT['cp.terrain.follow'].pt).toBe('Seguir o terreno')
  const old = Object.keys(DICT).filter((k) =>
    /Seguir terreno|Follow terrain|Óptima/.test(`${DICT[k].pt} ${DICT[k].en}`),
  )
  expect(old).toEqual([])
})
