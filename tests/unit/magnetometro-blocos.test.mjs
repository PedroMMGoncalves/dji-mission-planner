/**
 * Divisão em blocos de um levantamento magnético (#134): a área cortada em
 * faixas na perpendicular às linhas, com os limites sobre linhas de
 * controlo, e os voos cortados pelo tempo útil dentro de cada faixa.
 *
 * O que se verifica: o comprimento dos blocos (forma, bateria, múltiplo do
 * intervalo das linhas de controlo), a escolha dos limites, que cada linha
 * fica coberta pelos seus pedaços, que nenhum voo mistura faixas, que as
 * linhas de controlo dos limites se voam dos dois lados, que cada linha tem
 * dois cruzamentos, que os voos de uma faixa ficam parecidos e cabem na
 * bateria, a calibração no primeiro voo e a linha de referência por faixa.
 *
 * O que NÃO se verifica: o voo, nem o nivelamento com dados reais.
 */
import { describe, expect, test } from 'vitest'
import { blockLengthFor, cutIntoStrips, stripBounds } from '../../src/mission/magBlocks.js'
import { planBlocks } from '../../src/mission/blocks.js'
import { controlCrossings, lineTable } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import { shortDistM } from '../../src/utils/geo.js'

const lat0 = 38.0
const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
const em = (x, y) => [-8 + x / mLon, lat0 + y / 110574]
const xOf = (p) => (p[0] + 8) * mLon
const ring = (w, h) => [em(0, 0), em(w, 0), em(w, h), em(0, h)]

/** Um levantamento de R3 no M300, linhas este-oeste a 50 m, a 10 m/s. */
function survey({ w = 2500, h = 2000, area = null, split = {}, params = {}, holes = [] } = {}) {
  return planMissionFromProject(
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      ring: area ?? ring(w, h),
      holes,
      battery: { usefulMin: 30 },
      params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90, ...params },
      split: { mode: 'blocks', ...split },
    },
    { vlosM: 1000 },
  )
}

const surveyLines = (plan) =>
  plan.lines.slice(plan.calLines ?? 0, plan.tieStartLine ?? plan.lines.length)

describe('comprimento dos blocos', () => {
  test('quadrado, rectangular (×√2) e escrito à mão', () => {
    expect(blockLengthFor({ blockShape: 'square' }, 600)).toBe(600)
    expect(blockLengthFor({ blockShape: 'rect' }, 600)).toBe(850)
    expect(blockLengthFor({ blockLengthAuto: false, blockLengthM: 1234 }, 600)).toBe(1234)
    expect(blockLengthFor({}, null)).toBeNull()
  })

  test('com linhas de controlo, um múltiplo do seu intervalo', () => {
    expect(blockLengthFor({ blockShape: 'square' }, 650, 400)).toBe(800)
    expect(blockLengthFor({ blockShape: 'rect' }, 650, 400)).toBe(800)
    expect(blockLengthFor({ blockShape: 'square' }, 100, 400)).toBe(400)
  })
})

describe('limites das faixas', () => {
  test('entre as linhas de controlo, a faixa mais comprida o mais curta possível', () => {
    // linhas de controlo a 249 + 400 k numa área de 0 a 2500
    const ties = [249, 649, 1050, 1450, 1851, 2251]
    const b = stripBounds(0, 2500, 3, ties, 100)
    const ends = [0, ...b, 2500]
    const longest = Math.max(...ends.slice(1).map((u, i) => u - ends[i]))
    expect(b.every((u) => ties.includes(u))).toBe(true)
    expect(longest).toBe(1050)
  })

  test('duas linhas de controlo em cada faixa, limites incluídos', () => {
    const ties = [249, 649, 1050, 1450, 1851, 2251]
    // faixas de 400 m: a primeira não pode acabar na primeira linha de controlo
    const b = stripBounds(0, 2500, 5, ties, 100)
    expect(b[0]).toBe(649)
    expect(b[b.length - 1]).toBe(1851)
    // seis linhas de controlo não dão seis faixas
    expect(stripBounds(0, 2500, 6, ties, 100)).toBeNull()
  })

  test('sem linhas de controlo (ou com uma), partes iguais', () => {
    expect(stripBounds(0, 900, 3, [], 100)).toEqual([300, 600])
    expect(stripBounds(0, 900, 3, [450], 100)).toEqual([300, 600])
  })
})

describe('faixas e voos', () => {
  const r = survey({ split: { blockShape: 'square' } })
  const plan = r.planOk
  const blocks = r.blocks

  test('a área corta-se em faixas, sem nenhuma mais de 15 % acima do comprimento', () => {
    // com 30 min de bateria, o quadrado anda pelos 400 m: dois intervalos das
    // linhas de controlo (5 × 50 m)
    expect(r.blockLengthM).toBe(500)
    expect(plan.strips.length).toBeGreaterThanOrEqual(3)
    for (const s of plan.strips) expect(s.ties.length).toBeGreaterThanOrEqual(2)
    // as do meio têm o comprimento pedido
    const widths = plan.strips.map((s) => {
      const xs = s.lines.flatMap((i) => plan.lines[i].map(xOf))
      return Math.max(...xs) - Math.min(...xs)
    })
    for (const w of widths.slice(1, -1)) expect(w).toBeLessThanOrEqual(1.15 * 500 + 60)
  })

  test('os pedaços de cada linha cobrem a linha inteira', () => {
    const rows = new Map()
    for (const seg of surveyLines(plan)) {
      const y = Math.round(seg[0][1] * 1e6)
      const xs = seg.map(xOf).sort((a, b) => a - b)
      rows.set(y, [...(rows.get(y) ?? []), xs])
    }
    expect(rows.size).toBe(41)
    for (const parts of rows.values()) {
      parts.sort((a, b) => a[0] - b[0])
      expect(parts[0][0]).toBeLessThan(1)
      expect(parts[parts.length - 1][1]).toBeGreaterThan(2499)
      // pedaços vizinhos sobrepõem-se: margem e prolongamento dos dois lados
      for (let i = 1; i < parts.length; i++) expect(parts[i][0]).toBeLessThan(parts[i - 1][1])
    }
  })

  test('nenhum voo mistura faixas, e os voos de uma faixa são parecidos e cabem', () => {
    const strips = plan.strips.map((s) => new Set(s.lines.map((i) => plan.lines[i])))
    for (const b of blocks) {
      const own = b.lines.slice(0, b.controlFrom)
      expect(own.every((seg) => strips[b.strip - 1].has(seg))).toBe(true)
      expect(b.timeS).toBeLessThanOrEqual(r.usableS)
    }
    for (let k = 1; k <= plan.strips.length; k++) {
      const t = blocks.filter((b) => b.strip === k).map((b) => b.timeS)
      if (t.length > 1) expect(Math.min(...t) / Math.max(...t)).toBeGreaterThan(0.7)
    }
  })

  test('a linha de controlo de um limite voa-se nas duas faixas', () => {
    const shared = plan.strips[0].ties.filter((i) => plan.strips[1].ties.includes(i))
    expect(shared.length).toBe(1)
    const flownIn = blocks.filter((b) => b.controlPlanLines?.includes(shared[0]))
    expect(new Set(flownIn.map((b) => b.strip))).toEqual(new Set([1, 2]))
  })

  test('cada linha é cruzada duas vezes ou mais', () => {
    const rows = lineTable(plan, { blocks, overshootM: r.params.overshoot })
    expect(controlCrossings(rows).under).toBe(0)
  })

  test('o seguimento de terreno amostra os voos por si', () => {
    const terrain = { elevationAt: (lon) => 100 + 10 * Math.sin((lon + 8) * mLon * 0.01) }
    const tf = planTerrainFollow(terrain, plan, { blocks, refElev: 100, agl: 50 })
    expect(tf.error).toBeUndefined()
    expect(tf.blocks3.length).toBe(blocks.length)
  })
})

describe('limites das faixas com linha de controlo própria', () => {
  test('a coluna de um limite não entra numa zona a não sobrevoar', () => {
    // linhas de controlo a 1000 m e blocos de 600 m: os limites não caem sobre
    // nenhuma e levam a sua; um deles passa por cima da zona
    const zone = [em(960, 900), em(1040, 900), em(1040, 1100), em(960, 1100)]
    const r = survey({
      params: { magControlEvery: 20 },
      split: { blockLengthAuto: false, blockLengthM: 600, noFlyZones: [0] },
      holes: [zone],
    })
    const plan = r.planOk
    expect(plan.strips.length).toBeGreaterThanOrEqual(4)
    const yOf = (p) => (p[1] - lat0) * 110574
    const ties = plan.lines.slice(plan.tieStartLine).map((t) => ({
      x: (xOf(t[0]) + xOf(t[1])) / 2,
      y: t.map(yOf).sort((p, q) => p - q),
    }))
    // mais colunas do que as três da malha de 1000 m
    expect(new Set(ties.map((t) => Math.round(t.x / 10))).size).toBeGreaterThan(3)
    for (const t of ties)
      if (t.x > 960 && t.x < 1040) expect(t.y[1] <= 900 || t.y[0] >= 1100).toBe(true)
    for (const b of r.blocks) expect(b.timeS).toBeLessThanOrEqual(r.usableS)
  })
})

describe('o que se repete entre voos', () => {
  test('calibração no primeiro voo e colunas de controlo comuns na faixa', () => {
    const r = survey({
      params: {
        magCalibration: true,
        magCalPlaced: true,
        magCalLon: em(-300, -300)[0],
        magCalLat: em(-300, -300)[1],
        magReferenceLine: true,
        magOverlapLines: 1,
      },
    })
    const cal = r.blocks.filter((b) => b.calibration)
    expect(cal.map((b) => b.id)).toEqual([1])
    const rows = lineTable(r.planOk, { blocks: r.blocks, overshootM: r.params.overshoot })
    expect(rows.filter((x) => x.type === 'calibration').length).toBe(8)
    // em cada faixa com mais de um voo, uma coluna de controlo que todos cruzam
    for (let k = 1; k <= r.planOk.strips.length; k++) {
      const fl = r.blocks.filter((b) => b.strip === k)
      if (fl.length < 2) continue
      const common = fl
        .map((b) => new Set(b.controlPlanLines ?? []))
        .reduce((a, s) => new Set([...a].filter((x) => s.has(x))))
      expect(common.size).toBeGreaterThanOrEqual(1)
    }
    // a sobreposição: linhas repetidas entre voos da mesma faixa
    expect(rows.some((x) => x.type === 'repeat')).toBe(true)
  })

  test('a linha de referência não se voa nos blocos: os voos ficam no seu bloco', () => {
    const segs = (r) => r.blocks.map((b) => b.lines.map((s) => s.flat().map((v) => v.toFixed(7))))
    const off = survey({ params: { magReferenceLine: false } })
    const on = survey({ params: { magReferenceLine: true } })
    expect(off.blocks.length).toBeGreaterThan(2)
    expect(segs(on)).toEqual(segs(off))
    // nenhum troço de controlo passa das linhas do voo: o mais comprido cruza
    // as linhas do voo, com a margem e o prolongamento, e não a faixa inteira
    const o = on.params.overshoot
    for (const b of on.blocks) {
      const own = b.lines.slice(0, b.controlFrom).length
      for (const s of b.lines.slice(b.controlFrom))
        expect(shortDistM(s[0], s[1])).toBeLessThanOrEqual(
          Math.max(100, (own - 1) * on.spacingM + 22) + 2 * o + 1,
        )
    }
  })

  test('uma área que cabe numa faixa divide-se só pelo tempo útil', () => {
    const r = survey({ w: 700, h: 2000 })
    expect(r.planOk.strips).toBeUndefined()
    expect(r.blocks.length).toBeGreaterThan(1)
    expect(r.blocks.every((b) => b.strip === 1)).toBe(true)
  })

  test('num triângulo, as linhas curtas e os pedaços curtos não ficam sozinhos', () => {
    const r = survey({ area: [em(0, 0), em(2500, 0), em(0, 2000)] })
    const plan = r.planOk
    expect(plan.strips.length).toBeGreaterThanOrEqual(2)
    // nenhum pedaço com menos de 100 m na sua faixa, salvo linhas inteiras
    // mais curtas do que isso
    const o = r.params.overshoot
    const key = (seg) => seg.map((p) => p.map((v) => v.toFixed(7)).join(',')).join(';')
    const whole = new Set(
      planMissionFromProject({
        drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
        ring: [em(0, 0), em(2500, 0), em(0, 2000)],
        holes: [],
        battery: { usefulMin: 30 },
        params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90 },
        split: { mode: 'lines' },
      }).planOk.lines.map(key),
    )
    for (const seg of surveyLines(plan)) {
      if (whole.has(key(seg))) continue
      const len = Math.abs(xOf(seg[1]) - xOf(seg[0])) - 2 * o
      expect(len).toBeGreaterThanOrEqual(100)
    }
    const rows = lineTable(plan, { blocks: r.blocks, overshootM: o })
    expect(rows.filter((x) => x.type === 'line').length).toBeGreaterThan(40)
  })

  test('sem linhas de controlo, faixas iguais', () => {
    const r = survey({ params: { magControlEvery: 0 }, split: { blockShape: 'square' } })
    const plan = r.planOk
    expect(plan.tieStartLine).toBeUndefined()
    expect(plan.strips.every((s) => s.ties.length === 0)).toBe(true)
    const widths = plan.strips.map((s) => {
      const xs = s.lines.flatMap((i) => plan.lines[i].map(xOf))
      return Math.max(...xs) - Math.min(...xs)
    })
    // as do meio levam a margem dos dois lados, as das pontas de um só
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(25)
  })

  test('um comprimento mais curto do que as linhas de controlo deixam: os limites levam a sua', () => {
    const r = survey({
      params: { magControlEvery: 8 },
      split: { blockLengthAuto: false, blockLengthM: 300 },
    })
    const plan = r.planOk
    expect(plan.strips.length).toBe(9)
    for (const s of plan.strips) {
      expect(s.ties.length).toBeGreaterThanOrEqual(2)
      // o comprimento real, com a margem dos dois lados
      expect(s.lengthM).toBeLessThan(300 * 1.15 + 40)
    }
    const rows = lineTable(plan, { blocks: r.blocks, overshootM: r.params.overshoot })
    expect(controlCrossings(rows).under).toBe(0)
  })

  test('poucas linhas de controlo numa área larga: corta-se na mesma', () => {
    const r = survey({ w: 4000, params: { magControlEvery: 20 } })
    expect(r.planOk.strips.length).toBeGreaterThan(1)
    expect(r.planOk.surveyRows).toBe(41)
  })

  test('um plano com waypoints densificados divide-se como por linhas', () => {
    const plan = survey({ split: { mode: 'lines' } }).planOk
    const dense = { ...plan, perLine: plan.lines.map(() => 2) }
    const blocks = planBlocks(dense, {
      split: { mode: 'blocks', reservePct: 0 },
      batteryMin: 30,
      speed: 10,
      spacingM: 50,
      lineChangeS: 41,
    })
    expect(blocks.length).toBeGreaterThan(1)
    expect(blocks.every((b) => b.strip === undefined)).toBe(true)
  })

  test('sem faixas o plano volta como veio', () => {
    const p = { lines: [], waypoints: [], stats: {} }
    expect(cutIntoStrips(p, { stripM: 500, speed: 10 })).toBe(p)
    expect(cutIntoStrips(null, { stripM: 500, speed: 10 })).toBeNull()
  })
})
