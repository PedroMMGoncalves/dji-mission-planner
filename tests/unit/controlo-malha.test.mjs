/**
 * A malha das linhas de controlo do magnetómetro (#180): a cada 5
 * espaçamentos por omissão, até às pontas da área, e com os troços
 * acrescentados para as linhas curtas nas posições da malha.
 */
import { describe, expect, test } from 'vitest'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { controlCrossings, lineTable } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { extraControlColumns } from '../../src/utils/geo.js'

const LAT = 39
const KX = 111320 * Math.cos((LAT * Math.PI) / 180)
const ll = ([x, y]) => [-8 + x / KX, LAT + y / 110950]
const xOf = (p) => (p[0] + 8) * KX

const survey = (area, { params = {}, mode = 'lines', min = 30 } = {}) =>
  planMissionFromProject({
    drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
    battery: { usefulMin: min },
    ring: area.map(ll),
    bases: [],
    params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90, ...params },
    split: { mode },
  })
const ties = (r) =>
  r.planOk.lines.slice(r.planOk.tieStartLine).map((s) => ({
    x: (xOf(s[0]) + xOf(s[1])) / 2,
    len: Math.abs(s[0][1] - s[1][1]) * 110950,
  }))
const rect = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
]

describe('malha das linhas de controlo (#180)', () => {
  test('por omissão, a cada 5 espaçamentos', () => {
    expect(DEFAULT_PARAMS.magControlEvery).toBe(5)
    const x = ties(survey(rect(1500, 800)))
      .map((t) => t.x)
      .sort((a, b) => a - b)
    expect(x).toHaveLength(6)
    for (let i = 1; i < x.length; i++) expect(x[i] - x[i - 1]).toBeCloseTo(250, 0)
  })

  test('em qualquer largura, a primeira e a última ficam perto das pontas, e nunca em cima', () => {
    for (let w = 600; w <= 2400; w += 37) {
      const x = ties(survey(rect(w, 600))).map((t) => t.x)
      for (const edge of [Math.min(...x), w - Math.max(...x)]) {
        expect(edge).toBeLessThanOrEqual(0.55 * 250 + 1)
        expect(edge).toBeGreaterThan(10)
      }
    }
  })

  test('por omissão, sem troços nos cantos: todas à mesma distância, e o preflight conta as linhas', () => {
    expect(DEFAULT_PARAMS.magCornerControl).toBe(false)
    const area = [
      [0, 700],
      [900, 0],
      [2100, 500],
      [1300, 1500],
    ]
    for (const mode of ['lines', 'blocks']) {
      const plain = survey(area, { mode })
      const x = [...new Set(ties(plain).map((t) => Math.round(t.x)))].sort((a, b) => a - b)
      expect(x.length).toBeGreaterThan(4)
      for (let i = 1; i < x.length; i++) expect(x[i] - x[i - 1]).toBeCloseTo(250, -1)
      const corners = survey(area, { mode, params: { magCornerControl: true } })
      expect(ties(corners).length).toBeGreaterThan(ties(plain).length)
      const under = (r) =>
        controlCrossings(lineTable(r.planOk, { blocks: r.blocks, overshootM: r.params.overshoot }))
          .under
      // as linhas curtas dos cantos ficam sem os dois cruzamentos, e sabe-se quantas
      expect(under(plain)).toBeGreaterThan(under(corners))
      for (const b of plain.blocks) expect(b.timeS).toBeLessThanOrEqual(plain.usableS)
    }
  })

  test('os troços dos cantos ficam na malha, e as linhas têm os dois cruzamentos', () => {
    const areas = [
      [
        [0, 700],
        [900, 0],
        [2100, 500],
        [1300, 1500],
      ],
      [
        [0, 0],
        [1800, 200],
        [700, 1600],
      ],
      [
        [0, 400],
        [600, 0],
        [1900, 0],
        [2300, 900],
        [1500, 1400],
        [300, 1200],
      ],
    ]
    let off = 0
    let all = 0
    for (const area of areas)
      for (const mode of ['lines', 'blocks']) {
        const r = survey(area, { mode, params: { magCornerControl: true } })
        const list = ties(r)
        const main = list.reduce((a, b) => (b.len > a.len ? b : a))
        const step = 250 / 4
        for (const t of list) {
          all += 1
          const q = (t.x - main.x) / step
          if (Math.abs(q - Math.round(q)) * step > 3) off += 1
        }
        const table = lineTable(r.planOk, { blocks: r.blocks, overshootM: r.params.overshoot })
        const c = controlCrossings(table)
        // só as pontas: mais curtas do que o processamento aceita, ou no limite de
        // uma faixa, sem vizinha que as acompanhe
        expect(c.under).toBeLessThanOrEqual(3)
        for (const b of r.blocks) expect(b.timeS).toBeLessThanOrEqual(r.usableS)
      }
    expect(off / all).toBeLessThan(0.1)
  })

  test('a divisão em blocos não põe troços fora da malha: a linha da ponta voa-se inteira', () => {
    // um octógono (uma área de campo), um losango, um triângulo e um hexágono
    const areas = [
      [
        [1170, 1900],
        [1360, 1900],
        [1980, 680],
        [1930, 540],
        [620, 0],
        [550, 20],
        [0, 1090],
        [0, 1170],
        [810, 1690],
      ],
      [
        [0, 700],
        [900, 0],
        [2100, 500],
        [1300, 1500],
      ],
      [
        [0, 0],
        [1800, 200],
        [700, 1600],
      ],
      [
        [0, 400],
        [600, 0],
        [1900, 0],
        [2300, 900],
        [1500, 1400],
        [300, 1200],
      ],
    ]
    // os troços que não estão numa coluna da malha de 250 m
    const offGrid = (r) => {
      const list = ties(r)
      const main = list.reduce((p, q) => (q.len > p.len ? q : p))
      return list.filter((t) => {
        const q = (t.x - main.x) / 250
        return Math.abs(q - Math.round(q)) * 250 > 3
      }).length
    }
    const under = (r) =>
      controlCrossings(lineTable(r.planOk, { blocks: r.blocks, overshootM: r.params.overshoot }))
        .under
    for (const area of areas)
      for (const min of [20, 30]) {
        const params = { magCornerControl: true }
        const whole = survey(area, { min, params })
        const cut = survey(area, { mode: 'blocks', min, params })
        // (sem os troços dos cantos, nenhum fora da malha)
        expect(offGrid(survey(area, { mode: 'blocks', min }))).toBe(0)
        expect(cut.planOk.strips.length).toBeGreaterThan(1)
        // nem um troço a mais do que a área inteira já tinha, nos cantos
        expect(offGrid(cut)).toBeLessThanOrEqual(offGrid(whole))
        expect(under(cut)).toBeLessThanOrEqual(Math.max(3, under(whole)))
        // as linhas da ponta passam do comprimento do bloco, dentro do alcance visual
        const longest = Math.max(
          ...cut.planOk.lines
            .slice(cut.planOk.calLines ?? 0, cut.planOk.tieStartLine)
            .map((s) => Math.abs(xOf(s[1]) - xOf(s[0]))),
        )
        expect(longest).toBeGreaterThan(cut.blockLengthM)
        expect(longest).toBeLessThanOrEqual(1.1 * 1.5 * 1000 + 2 * cut.params.overshoot + 1)
        for (const b of cut.blocks) {
          expect(b.timeS).toBeLessThanOrEqual(cut.usableS)
          // e nenhuma faixa da ponta fica com um voo de duas ou três linhas
          expect(b.timeS).toBeGreaterThan(6 * 60)
        }
      }
  })

  test('fora da malha só quando nela a linha não teria os cruzamentos', () => {
    // duas linhas de 120 m: nenhuma posição de uma malha de 1000 m lhes serve
    const rows = [
      [0, [[100, 220]]],
      [50, [[100, 220]]],
    ]
    const o = { minLen: 100, endMargin: 10, minSep: 30 }
    const x = (grid) => extraControlColumns(rows, [], { ...o, grid }).map((c) => c.x)
    expect(x({ x0: 0, step: 1000 })).toEqual([130, 190])
    // com a malha a passar por elas, ficam nela
    expect(x({ x0: 0, step: 250 }).every((v) => v % 62.5 === 0)).toBe(true)
    expect(x({ x0: 0, step: 250 })).toHaveLength(2)
  })
})
