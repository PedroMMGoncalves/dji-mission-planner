/**
 * A figura de calibracao em cima de uma zona a nao sobrevoar, e o que o preflight diz das
 * zonas quando ainda nao ha relevo. O conselho tem de ser o que resolve: a orientacao das
 * linhas, a divisao e a distancia nao tiram a figura de onde ela esta.
 */
import { describe, expect, test } from 'vitest'
import { figureOf, noFlyInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { PREFLIGHT_ACTIONS } from '../../src/mission/preflightActions.js'
import { translate } from '../../src/i18n.jsx'
import { mission, P, rect } from '../lib/missao-com-zonas.mjs'

const ZONE = rect(1050, 300, 1150, 400)
const at = (x, y) => {
  const [lon, lat] = P([x, y])
  return { magCalibration: true, magCalPlaced: true, magCalLon: lon, magCalLat: lat }
}
const blockers = (items) =>
  items.filter((i) => i.level === 'block' && i.code.startsWith('nofly')).map((i) => i.code)

describe('figura de calibracao numa zona', () => {
  test('bloqueia e manda mudar o ponto', () => {
    const { items } = mission({ zones: [ZONE], params: at(1100, 350) })
    expect(blockers(items)).toEqual(['nofly-crossed-cal'])
    const it = items.find((i) => i.code === 'nofly-crossed-cal')
    expect(PREFLIGHT_ACTIONS['nofly-crossed-cal']).toMatchObject({ do: 'pick-calibration' })
    for (const lang of ['pt', 'en']) {
      const text = translate(lang, 'preflight.nofly-crossed-cal', it.params)
      expect(text).toMatch(lang === 'pt' ? /afaste o ponto/i : /move the calibration point/i)
      expect(text).not.toMatch(/orienta|divisão|direction|split|\{/)
    }
  })

  test('o remedio resolve: noutro ponto o bloqueio sai', () => {
    const { items } = mission({ zones: [ZONE], params: at(1500, 800) })
    expect(blockers(items)).toEqual([])
  })

  test('um troco do levantamento que cruze continua a ser contado a parte', () => {
    const { m } = mission({ zones: [ZONE], params: at(1100, 350) })
    const figure = m.planOk.lines.slice(0, m.planOk.calFigure ?? m.planOk.calLines)
    const through = [P([1000, 371]), P([1183, 371])]
    const r = noFlyInput(m.noFly, {
      isArea: true,
      waypoints: [...figure.flat(), ...through],
      breaks: [figure.length * 2],
      baseOf: () => null,
      sensor: m.sensor,
      overshootM: 0,
      flightOfIndex: (i) => (i < figure.length * 2 ? 'A-1' : 'A-2'),
      figure: figureOf(m.planOk),
    })
    expect(r.figure).toMatchObject({ crosses: true })
    expect(r).toMatchObject({ crossings: 1, flight: 'A-2' })
  })
})

describe('zonas sem relevo', () => {
  const noFly = {
    zones: 1,
    marginM: 10,
    stripM: 20,
    lostHa: 0,
    crossings: 2,
    curves: 0,
    at: P([500, 400]),
    flight: 'A-1',
    transit: 0,
    near: null,
    transits: ['path', 'flat', 'inside'].map((problem) => ({
      problem,
      flight: 'A-1',
      baseLabel: 'A',
    })),
  }
  const { m } = mission({})
  const ctx = {
    plan: m.planOk,
    blocks: m.blocks,
    terrainFollow: { enabled: true },
    noFly,
  }
  test('so se diz que falta o relevo, e o que ele nao muda', () => {
    const missing = { ...ctx, terrainRoute: { covered: false, status: 'idle' } }
    expect(blockers(preflightArea(missing))).toEqual(['nofly-transit-inside'])
    expect(preflightArea(missing).map((i) => i.code)).toContain('terrain-missing')
    const outside = { ...ctx, terrainCovers: false }
    expect(blockers(preflightArea(outside))).toEqual(['nofly-transit-inside'])
  })
  test('com relevo os bloqueios voltam', () => {
    const items = preflightArea({ ...ctx, terrainCovers: true, terrainResult: {} })
    expect(blockers(items)).toEqual(['nofly-crossed', 'nofly-transit-inside', 'nofly-transit-path'])
  })
})
