/**
 * A figura de calibração que passa por uma zona a não sobrevoar: o bloqueio dizia para
 * mudar a orientação das linhas, a divisão ou a distância, e nenhuma o resolvia. Cada
 * remédio que a mensagem dá é aqui aplicado, e resolve.
 */
import { describe, expect, test } from 'vitest'
import DICT from '../../src/i18n/dict.preflight.js'
import { mission, P, rect } from '../lib/missao-com-zonas.mjs'

const circulo = (x, y, r) =>
  Array.from({ length: 24 }, (_, k) => [
    x + r * Math.cos((2 * Math.PI * k) / 24),
    y + r * Math.sin((2 * Math.PI * k) / 24),
  ])
const voa = ({ at = [40, -60], lado = 150, angle = 90, margem = 10 } = {}) => {
  const [magCalLon, magCalLat] = P(at)
  const r = mission({
    area: rect(0, 0, 500, 400),
    bases: [[-220, -60]],
    outside: [circulo(-100, -60, 30)],
    params: {
      angle,
      altitude: 15,
      magCalibration: true,
      magCalPlaced: true,
      magCalLon,
      magCalLat,
      magCalSideM: lado,
      magCalHeightM: 30,
    },
    split: { noFlyMarginM: margem },
  })
  return r.items.filter((i) => i.code.startsWith('nofly') && i.level !== 'info')
}
const codes = (items) => items.map((i) => `${i.level}:${i.code}`).filter((c) => !/zone$/.test(c))

describe('a figura de calibração por cima de uma zona', () => {
  test('o bloqueio é o da figura, e só o dela', () => {
    expect(codes(voa())).toEqual(['block:nofly-crossed-cal'])
  })
  test('os remédios antigos não o resolvem, e a mensagem não os dá', () => {
    for (const o of [{ angle: 0 }, { margem: 1 }, { margem: 30 }])
      expect(codes(voa(o))).toContain('block:nofly-crossed-cal')
    expect(DICT['preflight.nofly-crossed-cal'].pt).not.toMatch(/orienta|divisão|distância/)
  })
  test('os que ela dá resolvem: mudar o ponto, ou reduzir o lado dos quadrados', () => {
    expect(DICT['preflight.nofly-crossed-cal'].pt).toMatch(/ponto.*lado/)
    expect(codes(voa({ at: [120, -60] }))).toEqual([])
    expect(codes(voa({ lado: 60 }))).toEqual([])
  })
  test('perto de mais sem a cruzar: aviso, com os mesmos remédios', () => {
    // o lado de poente da figura passa a uns 5 m da zona
    const items = voa({ at: [85, -60] })
    expect(codes(items)).toEqual(['warn:nofly-near-cal'])
    expect(items[0].params.m).toBeLessThan(10)
  })
  test('uma linha que cruza uma zona continua com a mensagem das linhas', () => {
    expect(DICT['preflight.nofly-crossed'].pt).toMatch(/orientação das linhas/)
  })
})
