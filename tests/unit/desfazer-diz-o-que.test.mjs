/** O Ctrl+Z diz o que desfez: uma base que sai sem uma palavra parecia um defeito. */
import { describe, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
import { editText } from '../../src/mission/undoText.js'

const R = (x) => [
  [x, 0],
  [x + 1, 0],
  [x + 1, 1],
  [x, 0],
]
const base = (label, x = 0, radiusM = null) => ({ id: `b${label}`, label, point: [x, 0], radiusM })
const state = ({ bases = [], blocks = null, ...o } = {}) => ({
  ring: R(0),
  holes: [],
  outsideZones: [],
  noFlyZones: [],
  zoneNumbers: null,
  cal: { magCalPlaced: false },
  extra: { bases: { bases, blockBaseState: blocks }, axis: null, foot: { side: 1 } },
  ...o,
})
const said = (before, after, lang = 'pt') => {
  const { code, vars } = editText(state(before), state(after))
  return translate(lang, `undo.what.${code}`, vars)
}

describe('o que um passo do Ctrl+Z mudou', () => {
  test('as bases, pelo nome', () => {
    expect(said({ bases: [base('A')] }, { bases: [base('A'), base('B', 5)] })).toBe('base B posta')
    expect(said({}, { bases: [base('A'), base('B')] })).toBe('bases A, B postas')
    expect(said({ bases: [base('A')] }, {})).toBe('base A retirada')
    expect(said({ bases: [base('A')] }, { bases: [base('A', 3)] }, 'en')).toBe('base A moved')
    expect(said({ bases: [base('A')] }, { bases: [base('A', 0, 40)] })).toMatch(/raio.*A/)
    expect(said({ bases: [base('A')] }, { bases: [base('A')], blocks: { 1: 'bA' } })).toMatch(
      /atribuição/,
    )
  })

  test('as zonas, pelo numero que tem no mapa', () => {
    const numbers = { inside: [1, 3], outside: [], last: 3 }
    const two = { holes: [R(2), R(3)], zoneNumbers: numbers }
    const one = { holes: [R(2)], zoneNumbers: { ...numbers, inside: [1] } }
    expect(said(one, two)).toBe('zona Z3 desenhada')
    expect(said(two, one)).toBe('zona Z3 apagada')
    expect(said(two, { ...two, holes: [R(2), R(4)] })).toBe('forma da zona Z3')
    expect(said(two, { ...two, noFlyZones: [1] })).toBe('tipo da zona Z3')
    expect(said({}, { outsideZones: [R(9)] })).toBe('zona Z1 desenhada')
  })

  test('a area, e o resto', () => {
    expect(said({ ring: null }, {})).toBe('área desenhada')
    expect(said({}, { ring: null })).toBe('área apagada')
    // mover a area leva as zonas: o que mudou foi ela
    expect(said({ holes: [R(2)] }, { ring: R(5), holes: [R(7)] })).toBe('área alterada')
    expect(said({}, { cal: { magCalPlaced: true } })).toMatch(/calibração/)
    const extra = { bases: { bases: [], blockBaseState: null }, foot: { side: 1 } }
    expect(said({}, { extra: { ...extra, axis: R(1) } })).toMatch(/eixo/)
    expect(said({}, { extra: { ...extra, axis: null, foot: { side: 2 } } })).toMatch(/face/)
    expect(said({ settings: {} }, {})).toMatch(/modelo/)
    expect(said({}, {})).toMatch(/células/)
  })

  test('o que veio de um ficheiro importou-se, e nao se desenhou', () => {
    const area = { imported: 'area' }
    expect(said({ ...area, ring: null }, {})).toBe('área importada')
    expect(said({ ...area, ring: null }, {}, 'en')).toBe('area imported')
    expect(said(area, { ring: R(5) })).toBe('área importada')
    expect(said({ imported: 'zones' }, { holes: [R(2)] })).toBe('zona Z1 importada')
    expect(said({ imported: 'zones' }, { outsideZones: [R(8), R(9)] })).toBe(
      'zonas Z1, Z2 importadas',
    )
    expect(said({ imported: 'parts' }, { holes: [R(2)] })).toMatch(/partes do ficheiro/)
  })

  test('um parametro que ficou no historico di-lo o passo', () => {
    const what = { code: 'field', vars: { label: 'cp.orientation.title' } }
    expect(editText(state({ what }), state())).toBe(what)
  })
})
