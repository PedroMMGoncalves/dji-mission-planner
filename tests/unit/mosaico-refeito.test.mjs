// Mosaico refeito (angulo das faixas, lado, orientacao, tempo util, edicao
// da area): as atribuicoes manuais e as celulas desactivadas passam para as
// celulas novas por sobreposicao (src/mission/cellCarryOver.js); com a area
// substituida por outra, nada passa, e o que se perdeu e contado.
import { describe, expect, test } from 'vitest'
import * as turf from '@turf/turf'
import {
  CARRY_MIN_FRACTION,
  OFF_MIN_FRACTION,
  OFF_WHOLE_TOL,
  SAME_AREA_MIN_FRACTION,
  areaShift,
  carryDisabled,
  carryOverCells,
  matchCells,
  sameArea,
} from '../../src/mission/cellCarryOver.js'
import { gapText } from '../../src/mission/splitChoices.js'
import { buildSquareMosaic } from '../../src/mission/squareMosaic.js'
import { ringToPolygon } from '../../src/utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'
import { expectFast } from '../lib/perf.mjs'

const lon0 = -8.0
const lat0 = 37.95
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT]
const square = (x, y, s) => [em(x, y), em(x + s, y), em(x + s, y + s), em(x, y + s)]
const grid = (n, s, ox = 0, oy = 0, first = 1) => {
  const out = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      out.push({ id: first + j * n + i, ring: square(ox + i * s, oy + j * s, s) })
  return out
}
const area = [em(0, 0), em(1000, 0), em(1000, 1000), em(0, 1000)]

describe('mesma área?', () => {
  test('constantes: metade da célula, metade da menor área', () => {
    expect(CARRY_MIN_FRACTION).toBe(0.5)
    expect(SAME_AREA_MIN_FRACTION).toBe(0.5)
  })

  test('vértice arrastado ou área aumentada: a mesma área', () => {
    const bigger = [em(0, 0), em(3000, 0), em(3000, 1000), em(0, 1000)]
    expect(sameArea(area, bigger).same).toBe(true)
    expect(sameArea(bigger, area).same).toBe(true)
    const dragged = [em(0, 0), em(1300, -200), em(1000, 1000), em(0, 1000)]
    expect(sameArea(area, dragged).same).toBe(true)
  })

  test('área desenhada noutro sítio, ou com pouca sobreposição: outra área', () => {
    const away = area.map(([x, y]) => [x + 0.2, y + 0.1]).slice(0, 3) // triângulo longe
    expect(sameArea(area, away).same).toBe(false)
    // 30 % da menor em comum (outra forma: não é a mesma área movida)
    const other = [em(700, 0), em(1900, 0), em(1900, 1000), em(700, 1000)]
    const r = sameArea(area, other)
    expect(r.fraction).toBeCloseTo(0.3, 2)
    expect(r.same).toBe(false)
    // 60 % em comum: a mesma área, editada
    const edited = [em(400, 0), em(1600, 0), em(1600, 1000), em(400, 1000)]
    expect(sameArea(area, edited).same).toBe(true)
  })

  test('área movida inteira (a pega de mover): a mesma, com o deslocamento', () => {
    const d = [5000 / mLon, -3000 / M_PER_DEG_LAT]
    const moved = area.map(([x, y]) => [x + d[0], y + d[1]])
    const shift = areaShift(area, moved)
    expect(shift[0]).toBeCloseTo(d[0], 12)
    expect(shift[1]).toBeCloseTo(d[1], 12)
    const r = sameArea(area, moved)
    expect(r.same).toBe(true)
    expect(r.shift[0]).toBeCloseTo(d[0], 12)
    // um vértice fora do deslocamento comum (> 1 m) já não é translação
    const bent = moved.map((p, i) => (i === 2 ? [p[0] + 5 / mLon, p[1]] : p))
    expect(areaShift(area, bent)).toBeNull()
  })

  test('anéis inválidos: outra área', () => {
    expect(sameArea(null, area).same).toBe(false)
    expect(sameArea(area, [em(0, 0)]).same).toBe(false)
  })
})

describe('células novas herdam da antiga que cobre metade delas', () => {
  test('lado mais pequeno: cada quadrado novo herda do antigo onde está', () => {
    const old = grid(2, 500) // ids 1..4
    const neu = grid(4, 250) // ids 1..16
    const res = carryOverCells({
      oldRing: area,
      newRing: area,
      oldCells: old,
      newCells: neu,
      disabled: [2],
      manual: { 1: 'b1', 4: 'b2' },
    })
    expect(res.sameArea).toBe(true)
    expect(res.lost).toBe(0)
    // a célula antiga 1 (0..500, 0..500) cobre as novas 1, 2, 5, 6
    expect(
      Object.entries(res.manual)
        .filter(([, v]) => v === 'b1')
        .map(([k]) => Number(k)),
    ).toEqual([1, 2, 5, 6])
    expect(
      Object.entries(res.manual)
        .filter(([, v]) => v === 'b2')
        .map(([k]) => Number(k)),
    ).toEqual([11, 12, 15, 16])
    expect([...res.disabled].sort((a, b) => a - b)).toEqual([3, 4, 7, 8])
  })

  test('lado maior: nenhuma antiga cobre metade de uma nova; perdidas e contadas', () => {
    const old = grid(4, 250)
    const neu = grid(2, 500)
    const res = carryOverCells({
      oldRing: area,
      newRing: area,
      oldCells: old,
      newCells: neu,
      disabled: [1],
      manual: { 1: 'b1', 2: 'b1', 16: 'b2' },
    })
    expect(res.manual).toEqual({})
    expect(res.disabled.size).toBe(0)
    expect(res.lost).toBe(3)
  })

  test('grelha deslocada um pouco: herda a que cobre mais de metade', () => {
    const old = grid(2, 500)
    const neu = grid(2, 500, 120, -80)
    const res = carryOverCells({
      oldRing: area,
      newRing: area,
      oldCells: old,
      newCells: neu,
      manual: { 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4' },
    })
    expect(res.manual).toEqual({ 1: 'b1', 2: 'b2', 3: 'b3', 4: 'b4' })
    expect(res.lost).toBe(0)
  })

  test('mosaico real rodado (ângulo das faixas): só herda quem fica meio dentro', () => {
    const ring = [em(0, 0), em(1500, 0), em(1500, 1100), em(0, 1100)]
    const a = buildSquareMosaic(ring, { sideM: 250, orientationDeg: 0 })
    const b = buildSquareMosaic(ring, { sideM: 250, orientationDeg: 20 })
    const oldCells = a.cells.map((c, i) => ({ id: i + 1, ring: c.ring }))
    const newCells = b.cells.map((c, i) => ({ id: i + 1, ring: c.ring }))
    const manual = Object.fromEntries(oldCells.map((c) => [String(c.id), `b${(c.id % 3) + 1}`]))
    const res = carryOverCells({ oldRing: ring, newRing: ring, oldCells, newCells, manual })
    expect(Object.keys(res.manual).length).toBeGreaterThan(0)
    expect(res.lost).toBeGreaterThan(0)
    // verificação independente com o turf: cada herança tem uma antiga que
    // cobre pelo menos metade, com a base dessa antiga
    const poly = (r) => ringToPolygon(r)
    for (const cell of newCells) {
      const A = turf.area(poly(cell.ring))
      const cover = oldCells.map((o) => {
        const x = turf.intersect(turf.featureCollection([poly(cell.ring), poly(o.ring)]))
        return { o, f: x ? turf.area(x) / A : 0 }
      })
      const best = cover.reduce((m, c) => (c.f > m.f ? c : m))
      if (best.f >= 0.51) expect(res.manual[String(cell.id)]).toBe(manual[String(best.o.id)])
      if (best.f <= 0.49) expect(res.manual[String(cell.id)]).toBeUndefined()
    }
    // perdidas = antigas que nenhuma nova herdou
    const heirs = matchCells(oldCells, newCells)
    const inherited = new Set(heirs.values())
    expect(res.lost).toBe(oldCells.filter((o) => !inherited.has(String(o.id))).length)
  })

  test('área substituída por outra (pouca sobreposição): nada passa, tudo contado', () => {
    const old = grid(2, 500)
    const other = [em(800, 0), em(1800, 0), em(1800, 1100), em(800, 1100)]
    const neu = grid(2, 500, 800, 0)
    const res = carryOverCells({
      oldRing: area,
      newRing: other,
      oldCells: old,
      newCells: neu,
      disabled: [2],
      manual: { 2: 'b1', 4: 'b2' },
    })
    // a célula antiga 2 (500..1000) cobre metade da nova 1 (800..1300)? não
    // interessa: a área é outra (20 % em comum) e nada passa
    expect(res.sameArea).toBe(false)
    expect(res.manual).toEqual({})
    expect(res.disabled.size).toBe(0)
    expect(res.lost).toBe(2)
  })

  test('área movida inteira: tudo passa pelo mesmo índice', () => {
    const d = [4000 / mLon, 2500 / M_PER_DEG_LAT]
    const mv = (r) => r.map(([x, y]) => [x + d[0], y + d[1]])
    const old = grid(2, 500)
    const neu = old.map((c) => ({ id: c.id, ring: mv(c.ring) }))
    const res = carryOverCells({
      oldRing: area,
      newRing: mv(area),
      oldCells: old,
      newCells: neu,
      disabled: [3],
      manual: { 1: 'b1', 3: 'b2' },
    })
    expect(res.manual).toEqual({ 1: 'b1', 3: 'b2' })
    expect([...res.disabled]).toEqual([3])
    expect(res.lost).toBe(0)
  })

  test('atribuições a células que não existiam no mosaico antigo não contam', () => {
    const res = carryOverCells({
      oldRing: area,
      newRing: area,
      oldCells: grid(2, 500),
      newCells: grid(2, 500),
      manual: { 99: 'b1' },
    })
    expect(res.lost).toBe(0)
    expect(res.manual).toEqual({})
  })

  test('sem células antigas: nada a herdar, nada contado', () => {
    const res = carryOverCells({
      oldRing: null,
      newRing: area,
      oldCells: null,
      newCells: grid(2, 500),
      manual: { 1: 'b1' },
    })
    expect(res.manual).toEqual({})
    expect(res.lost).toBe(0) // não havia células antigas a que a atribuição se referisse
  })

  test('~150 células todas atribuídas em tempo útil', () => {
    const ring = [em(0, 0), em(4500, 0), em(4500, 3000), em(0, 3000)]
    const a = buildSquareMosaic(ring, { sideM: 300, orientationDeg: 0 })
    const b = buildSquareMosaic(ring, { sideM: 290, orientationDeg: 5 })
    const oldCells = a.cells.map((c, i) => ({ id: i + 1, ring: c.ring }))
    const newCells = b.cells.map((c, i) => ({ id: i + 1, ring: c.ring }))
    expect(oldCells.length).toBeGreaterThan(140)
    const manual = Object.fromEntries(oldCells.map((c) => [String(c.id), 'b1']))
    const t0 = performance.now()
    const res = carryOverCells({ oldRing: ring, newRing: ring, oldCells, newCells, manual })
    expectFast(performance.now() - t0, 500, 'carryOverCells 150 celulas')
    expect(Object.keys(res.manual).length).toBeGreaterThan(newCells.length / 2)
  })
})

describe('células desactivadas: somadas, e dito o que não passou (#193)', () => {
  const hectares = (m2) => m2 / 1e4
  const passar = (oldCells, newCells, disabled, newRing = area) =>
    carryDisabled({ oldRing: area, newRing, oldCells, newCells, disabled })

  test('blocos maiores: quatro desactivadas debaixo de um novo desactivam-no', () => {
    // 250 -> 500: as novas 1..4 cobrem quatro antigas cada
    const r = passar(grid(4, 250), grid(2, 500), [1, 2, 5, 6])
    expect([...r.disabled]).toEqual([1])
    expect(r.whole).toBe(true)
    expect(hectares(r.backM2)).toBeCloseTo(0, 3)
    expect(hectares(r.takenM2)).toBeCloseTo(0, 3)
    expect([
      ...passar(
        grid(4, 250),
        grid(2, 500),
        grid(4, 250).map((c) => c.id),
      ).disabled,
    ]).toEqual([1, 2, 3, 4])
    // o mesmo por carryOverCells, que é quem o plano usa
    const c = carryOverCells({
      oldRing: area,
      newRing: area,
      oldCells: grid(4, 250),
      newCells: grid(2, 500),
      disabled: [1, 2, 5, 6],
      manual: { 1: 'b1' },
    })
    expect([...c.disabled]).toEqual([1])
    expect(c.lost).toBe(1)
  })

  test('dois terços somados: uma ou muitas antigas, o mesmo critério', () => {
    expect(OFF_MIN_FRACTION).toBeCloseTo(2 / 3, 12)
    // três das quatro (75 %): desactiva-se, e os 25 % que se voavam dizem-se
    const tres = passar(grid(4, 250), grid(2, 500), [1, 2, 5])
    expect([...tres.disabled]).toEqual([1])
    expect(hectares(tres.takenM2)).toBeCloseTo(6.25, 1)
    expect(hectares(tres.backM2)).toBeCloseTo(0, 3)
    expect(tres.whole).toBe(false)
    // duas das quatro (50 %): voa-se, e os 12,5 ha que voltam dizem-se
    const duas = passar(grid(4, 250), grid(2, 500), [1, 2])
    expect(duas.disabled.size).toBe(0)
    expect(hectares(duas.backM2)).toBeCloseTo(12.5, 1)
    expect(duas.takenM2).toBe(0)
    expect(duas.whole).toBe(false)
    // a mesma cobertura por uma só antiga dá o mesmo
    const metade = [{ id: 9, ring: [em(0, 0), em(500, 0), em(500, 250), em(0, 250)] }]
    expect(passar(metade, grid(2, 500), [9]).disabled.size).toBe(0)
    const quase = [{ id: 9, ring: [em(0, 0), em(500, 0), em(500, 375), em(0, 375)] }]
    expect([...passar(quase, grid(2, 500), [9]).disabled]).toEqual([1])
  })

  test('dois terços certos desligam; uma unha abaixo, não', () => {
    // uma nova de 500 x 600 m por cima de três antigas empilhadas, que somadas
    // chegam a h; e 70 iguais ao lado, desligadas e que não mudam
    const bloco = (id, x, y, h) => ({
      id,
      ring: [em(x, y), em(x + 500, y), em(x + 500, y + h), em(x, y + h)],
    })
    const iguais = Array.from({ length: 70 }, (_, i) => bloco(10 + i, 500 * (i + 1), 0, 600))
    const contorno = [em(0, 0), em(35500, 0), em(35500, 600), em(0, 600)]
    const com = (h) => {
      const oldCells = [bloco(1, 0, 0, 200), bloco(2, 0, 200, 100), bloco(3, 0, 300, h - 300)]
      const args = {
        oldRing: contorno,
        newRing: contorno,
        oldCells: [...oldCells, ...iguais],
        newCells: [bloco(1, 0, 0, 600), ...iguais],
        disabled: [1, 2, 3, ...iguais.map((c) => c.id)],
      }
      // o que o plano usa diz o mesmo que a conta das áreas
      expect(carryOverCells(args).disabled).toEqual(carryDisabled(args).disabled)
      return carryDisabled(args)
    }
    for (const h of [400, 400.1]) {
      const r = com(h)
      expect(r.disabled.has(1)).toBe(true)
      expect(hectares(r.takenM2)).toBeCloseTo((600 - h) / 20, 3)
      expect(r.backM2).toBe(0)
      // (cabia em 1 % do total desligado, e calava-se)
      expect(r.whole).toBe(false)
    }
    const abaixo = com(399.9)
    expect(abaixo.disabled.has(1)).toBe(false)
    expect(abaixo.disabled.size).toBe(70)
    expect(hectares(abaixo.backM2)).toBeCloseTo(19.995, 3)
    expect(abaixo.whole).toBe(false)
  })

  test('o que conta como inteiro é 1 % de uma célula, e não do total', () => {
    expect(OFF_WHOLE_TOL).toBe(0.01)
    // três faixas de 1000 x 250 m desligadas e a de cima ligada; a terceira
    // cresce dy. 1 % de uma são 2,5 m; do total desligado, seriam 7,5 m
    const faixa = (id, y0, y1) => ({
      id,
      ring: [em(0, y0), em(1000, y0), em(1000, y1), em(0, y1)],
    })
    const faixas = (dy) => [
      faixa(1, 0, 250),
      faixa(2, 250, 500),
      faixa(3, 500, 750 + dy),
      faixa(4, 750 + dy, 1000),
    ]
    const inteira = (dy) => passar(faixas(0), faixas(dy), [1, 2, 3]).whole
    expect([2.45, 2.55, 7.4].map(inteira)).toEqual([true, false, false])
    // (a encolher, a mais pequena é a nova)
    expect([-2.45, -2.55, -7.4].map(inteira)).toEqual([true, false, false])
  })

  test('179 de 180 desligadas e outro lado: as que voltam a ser voadas dizem-se', () => {
    const ring = [em(0, 0), em(3000, 0), em(3000, 2400), em(0, 2400)]
    const cells = (sideM) =>
      buildSquareMosaic(ring, { sideM, orientationDeg: 0 }).cells.map((c, i) => ({
        id: i,
        ring: c.ring,
      }))
    const oldCells = cells(200)
    expect(oldCells).toHaveLength(180)
    const casos = []
    for (let ligada = 0; ligada < 180; ligada += 5) {
      const newCells = cells(260)
      const r = carryDisabled({
        oldRing: ring,
        newRing: ring,
        oldCells,
        newCells,
        disabled: oldCells.filter((c) => c.id !== ligada).map((c) => c.id),
      })
      casos.push([newCells.length - r.disabled.size, r.backM2])
      if (r.backM2 > 500 || r.takenM2 > 500) expect(r.whole).toBe(false)
    }
    // tudo cabia em 1 % do total desligado (7,2 ha), a regra de antes: calava-se
    const religadas = casos.filter(([n]) => n > 0).map(([, m2]) => m2 / 1e4)
    expect(religadas.length).toBeGreaterThan(10)
    expect(Math.max(...religadas)).toBeGreaterThan(4)
    expect(Math.max(...religadas)).toBeLessThan((179 * 4) / 100)
  })

  test('gapText: uma célula pequena inteira nunca se cala', () => {
    expect(gapText({ backM2: 44500, takenM2: 0 })).toEqual({
      back: '4.5',
      taken: '0.0',
      kind: 'back',
    })
    expect(gapText({ backM2: 400, takenM2: 20000 })).toEqual({
      back: '0.04',
      taken: '2.0',
      kind: 'both',
    })
    expect(gapText({ backM2: 3, takenM2: 20000 }).kind).toBe('taken')
    expect(gapText({ backM2: 0, takenM2: 12 })).toEqual({
      back: '0.0',
      taken: '0.01',
      kind: 'taken',
    })
  })

  test('blocos mais pequenos, ou a área movida: passa inteira', () => {
    const r = passar(grid(2, 500), grid(4, 250), [2])
    expect([...r.disabled]).toEqual([3, 4, 7, 8])
    expect(r.whole).toBe(true)
    const d = [4000 / mLon, 2500 / M_PER_DEG_LAT]
    const mv = (ring) => ring.map(([x, y]) => [x + d[0], y + d[1]])
    const movidas = grid(2, 500).map((c) => ({ id: c.id, ring: mv(c.ring) }))
    const m = passar(grid(2, 500), movidas, [3], mv(area))
    expect([...m.disabled]).toEqual([3])
    expect(m.whole).toBe(true)
  })

  test('área substituída: nada passa, e o que as duas têm em comum volta a ser voado', () => {
    const outra = [em(700, 0), em(1900, 0), em(1900, 1100), em(700, 1100)]
    const r = passar(grid(2, 500), [{ id: 1, ring: outra }], [2], outra)
    expect(r.disabled.size).toBe(0)
    // a antiga 2 é 500..1000 por 0..500: em comum, 300 x 500 m
    expect(hectares(r.backM2)).toBeCloseTo(15, 1)
    expect(r.whole).toBe(false)
  })

  test('sem desactivadas, sem células ou com células sem área: nada a dizer', () => {
    const nada = { disabled: new Set(), backM2: 0, takenM2: 0, whole: true }
    expect(passar(grid(2, 500), grid(2, 500), [])).toEqual(nada)
    expect(passar(grid(2, 500), grid(2, 500), null)).toEqual(nada)
    expect(passar(null, grid(2, 500), [1])).toEqual(nada)
    expect(passar(grid(2, 500), null, [1])).toEqual(nada)
    expect(passar([{ id: 1, ring: [em(0, 0), em(1, 1)] }], grid(2, 500), [1])).toEqual(nada)
    const linha = [{ id: 'x', ring: [em(0, 0), em(100, 0), em(200, 0)] }, null]
    expect(passar(grid(2, 500), linha, [1])).toEqual(nada)
  })

  test('mosaico real maior: menos área mudada do que uma a uma', () => {
    const ring = [em(0, 0), em(2000, 0), em(2000, 1500), em(0, 1500)]
    const cells = (sideM, orientationDeg) =>
      buildSquareMosaic(ring, { sideM, orientationDeg }).cells.map((c, i) => ({
        id: i + 1,
        ring: c.ring,
      }))
    const soma = { agora: [0, 0], antes: [0, 0] }
    const poly = (r) => ringToPolygon(r)
    for (const [lado, ang] of [
      [330, 0],
      [400, 15],
      [500, 30],
    ]) {
      const oldCells = cells(200, 0)
      const off = oldCells.filter((c) => c.ring[0][0] < em(800, 0)[0]).map((c) => c.id)
      const newCells = cells(lado, ang)
      const args = { oldRing: ring, newRing: ring, oldCells, newCells, disabled: off }
      const { disabled } = carryDisabled(args)
      const um = matchCells(
        oldCells.filter((c) => off.includes(c.id)),
        newCells,
      )
      for (const c of newCells) {
        const A = turf.area(poly(c.ring))
        let f = 0
        for (const o of oldCells.filter((x) => off.includes(x.id))) {
          const x = turf.intersect(turf.featureCollection([poly(c.ring), poly(o.ring)]))
          f += x ? turf.area(x) / A : 0
        }
        const conta = (k, desligada) => {
          if (desligada) soma[k][1] += (1 - f) * A
          else soma[k][0] += f * A
        }
        // nunca se desliga uma célula com mais de um terço que se voava
        if (disabled.has(c.id)) expect(f).toBeGreaterThan(0.66)
        conta('agora', disabled.has(c.id))
        conta('antes', um.has(String(c.id)))
      }
    }
    expect(soma.agora[0]).toBeLessThan(soma.antes[0])
    expect(soma.agora[0] + soma.agora[1]).toBeLessThan(soma.antes[0] + soma.antes[1])
  })
})
