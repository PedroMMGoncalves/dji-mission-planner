/**
 * Desenho de um levantamento com magnetometro: criterios de Reid (1980),
 * linhas de controlo, sobreposicao entre voos, linha de referencia, margem
 * e zonas de exclusao.
 *
 * O que se verifica aqui e a geometria e as regras; o que NAO se verifica:
 * que 5 a 10 espacamentos entre linhas de controlo ou uma a duas linhas de
 * sobreposicao chegam para nivelar dados reais (regras praticas, por testar).
 */
import { describe, expect, test } from 'vitest'
import * as turf from '@turf/turf'
import { layoutBlocks } from '../../src/mission/baseLayout.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { planBlocks } from '../../src/mission/blocks.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import {
  angleToStrike,
  controlCrossings,
  lineTable,
  lineTableCsv,
  magAssessment,
  magDesign,
  perpendicularToStrike,
  repeatsFor,
  sensorParams,
} from '../../src/mission/magnetometer.js'
import { preflightArea } from '../../src/mission/preflight.js'
import {
  clipControlLine,
  extraControlColumns,
  generateFlightLines,
  measuredLinesTimeS,
  selfTransitM,
} from '../../src/utils/geo.js'

const lat0 = 38.7
const mLon = 111320 * Math.cos((lat0 * Math.PI) / 180)
const em = (x, y) => [-9.14 + x / mLon, lat0 + y / 110574]
/** Rectangulo de 1000 x 600 m: linhas E-O de 1 km, a 50 m. */
const ring = [em(0, 0), em(1000, 0), em(1000, 600), em(0, 600)]
const hole = [em(400, 200), em(600, 200), em(600, 400), em(400, 400)]
const base = {
  spacingM: 50,
  angleDeg: 90,
  bufferPct: 0,
  photoIntervalM: 0,
  speed: 10,
  overshootM: 20,
  lineChangeS: 41,
}
const lenM = (seg) => turf.distance(seg[0], seg[1], { units: 'meters' })
const bearing = (seg) => (turf.bearing(seg[0], seg[1]) + 360) % 180
const codes = (items) => items.map((i) => `${i.level}:${i.code}`)

describe('criterios de Reid (1980)', () => {
  test('proposta: altura da fonte mais pequena e espacamento 2h, h, h/2', () => {
    expect(magDesign({ objective: 'map', minSourceM: 50 })).toEqual({
      altitudeM: 50,
      spacingM: 100,
      raised: false,
    })
    expect(magDesign({ objective: 'derivatives', minSourceM: 50 }).spacingM).toBe(50)
    expect(magDesign({ objective: 'modelling', minSourceM: 50 }).spacingM).toBe(25)
  })

  test('fonte abaixo da altura minima de voo: a altura sobe e diz-se', () => {
    const d = magDesign({ objective: 'derivatives', minSourceM: 5 })
    expect(d).toEqual({ altitudeM: 15, spacingM: 15, raised: true })
    expect(magDesign({ objective: 'x', minSourceM: 50 })).toBeNull()
    expect(magDesign({ objective: 'map', minSourceM: 0 })).toBeNull()
  })

  test('avaliacao: os quatro voos de referencia, linhas a 50 m', () => {
    // 100 m: razao 0,5 serve tudo; 50 m: razao 1 serve derivadas;
    // 25 m: razao 2 so o mapa; 20 m: 2,5 nem o mapa
    expect(magAssessment({ altitudeM: 100, spacingM: 50 })).toMatchObject({
      ratio: 0.5,
      map: true,
      derivatives: true,
      modelling: true,
    })
    expect(magAssessment({ altitudeM: 50, spacingM: 50 })).toMatchObject({
      derivatives: true,
      modelling: false,
    })
    expect(magAssessment({ altitudeM: 25, spacingM: 50 })).toMatchObject({
      map: true,
      derivatives: false,
    })
    expect(magAssessment({ altitudeM: 20, spacingM: 50 }).map).toBe(false)
    expect(magAssessment({ altitudeM: 0, spacingM: 50 })).toBeNull()
  })

  test('direccao das linhas perpendicular as estruturas', () => {
    expect(perpendicularToStrike(0)).toBe(90)
    expect(perpendicularToStrike(120)).toBe(30)
    expect(perpendicularToStrike(90)).toBe(0)
    expect(angleToStrike(90, 0)).toBe(90)
    expect(angleToStrike(270, 0)).toBe(90)
    expect(angleToStrike(30, 0)).toBe(30)
    expect(angleToStrike(170, 0)).toBe(10)
  })
})

describe('linhas de controlo', () => {
  const semControlo = generateFlightLines(ring, base)
  const plan = generateFlightLines(ring, { ...base, tieLine: true, tieEveryM: 250 })

  test('a cada 250 m ao longo de linhas de 1 km: 4, perpendiculares, no fim', () => {
    expect(semControlo.tieStartLine).toBeUndefined()
    expect(plan.tieStartLine).toBe(semControlo.lines.length)
    const controlo = plan.lines.slice(plan.tieStartLine)
    expect(controlo).toHaveLength(4)
    for (const seg of controlo) {
      // N-S (as linhas sao E-O), a toda a altura da area, mais 10 m uteis
      // para la da primeira e da ultima linha (#102), mais o prolongamento
      expect(Math.min(bearing(seg), 180 - bearing(seg))).toBeLessThan(1)
      expect(lenM(seg)).toBeCloseTo(600 + 20 + 40, -1)
    }
    // espacadas 250 m, centradas na largura
    const xs = controlo.map((s) => (s[0][0] + 9.14) * mLon).sort((a, b) => a - b)
    expect(xs[1] - xs[0]).toBeCloseTo(250, -1)
    expect((xs[0] + xs[3]) / 2).toBeCloseTo(500, -1)
    // sentidos alternados
    expect(Math.sign(controlo[0][1][1] - controlo[0][0][1])).toBe(
      -Math.sign(controlo[1][1][1] - controlo[1][0][1]),
    )
  })

  test('sem tieEveryM continua a ser uma so, a meio (a fiada do LiDAR)', () => {
    const p = generateFlightLines(ring, { ...base, tieLine: true })
    expect(p.lines.length - p.tieStartLine).toBe(1)
  })

  test('sensorParams: N espacamentos viram metros; 0 desliga', () => {
    const raw = { ...DEFAULT_PARAMS, manualSpacing: 50, magControlEvery: 5 }
    const p = sensorParams(raw, 'magnetometer', 10)
    expect(p.tieLine).toBe(true)
    expect(p.tieEveryM).toBe(250)
    const off = sensorParams({ ...raw, magControlEvery: 0 }, 'magnetometer', 10)
    expect(off.tieLine).toBe(false)
    expect(off.tieEveryM).toBeNull()
    // com os outros sensores, nada muda
    expect(sensorParams(raw, 'camera', 10)).toBe(raw)
  })
})

describe('voos: sobreposicao e linha de referencia', () => {
  const plan = generateFlightLines(ring, { ...base, tieLine: true, tieEveryM: 250 })
  const split = { mode: 'lines', reservePct: 0 }
  const opts = {
    split,
    batteryMin: 25,
    speed: 10,
    spacingM: 50,
    overshootM: 20,
    lineChangeS: 41,
    overheadS: 210,
  }
  const mag = { magOverlapLines: 1, magReferenceLine: true }

  test('repeatsFor: a linha de controlo central; sem controlo, a do meio', () => {
    expect(repeatsFor(mag, 'magnetometer', plan)).toEqual({
      overlapLines: 1,
      referenceLine: plan.tieStartLine + 2,
      tiePerBlock: true,
    })
    const sem = generateFlightLines(ring, base)
    expect(repeatsFor(mag, 'magnetometer', sem).referenceLine).toBe(
      Math.floor(sem.lines.length / 2),
    )
    expect(repeatsFor(mag, 'camera', plan)).toEqual({
      overlapLines: 0,
      referenceLine: null,
      tiePerBlock: false,
    })
    expect(repeatsFor({}, 'magnetometer', plan)).toMatchObject({
      overlapLines: 0,
      referenceLine: null,
    })
  })

  test('cada voo leva as suas linhas, os trocos de controlo que as cruzam e a referencia', () => {
    const nSurvey = plan.tieStartLine
    const blocks = planBlocks(plan, { ...opts, ...repeatsFor(mag, 'magnetometer', plan) })
    expect(blocks.length).toBeGreaterThan(1)
    const ref = plan.lines[plan.tieStartLine + 2]
    const yM = (p) => (p[1] - lat0) * 110574
    blocks.forEach((b, i) => {
      expect(b.ownLines).toBe(true)
      expect(b.waypoints).toHaveLength(2 * b.lines.length)
      const survey = b.lines.slice(0, b.controlFrom)
      const control = b.lines.slice(b.controlFrom, b.controlFrom + b.controlPlanLines.length)
      // so linhas do levantamento antes dos trocos de controlo
      for (const sg of survey) expect(plan.lines.indexOf(sg)).toBeLessThan(nSurvey)
      // um troco por linha de controlo do plano, cada uma uma vez; a de
      // referencia nao: voa-se inteira, no fim (#101)
      expect([...b.controlPlanLines].sort()).toEqual([0, 1, 3].map((k) => nSurvey + k))
      // cada troco cobre as linhas do voo (mais o prolongamento) e nao sai delas
      const ys = survey.map((sg) => yM(sg[0]))
      for (const c of control) {
        const lo = Math.min(yM(c[0]), yM(c[1]))
        const hi = Math.max(yM(c[0]), yM(c[1]))
        expect(lo).toBeLessThan(Math.min(...ys) + 1)
        expect(hi).toBeGreaterThan(Math.max(...ys) - 1)
        // 10 m uteis para la da linha exterior, mais o prolongamento (#102)
        expect(lo).toBeLessThan(Math.min(...ys) - 29)
        expect(hi).toBeGreaterThan(Math.max(...ys) + 29)
        expect(lo).toBeGreaterThan(Math.min(...ys) - 35)
        expect(hi).toBeLessThan(Math.max(...ys) + 35)
        // perpendicular as linhas
        expect(Math.min(bearing(c), 180 - bearing(c))).toBeLessThan(1)
      }
      // a linha de referencia fecha o voo, uma vez
      expect(b.lines.filter((sg) => sg === ref)).toHaveLength(1)
      expect(b.lines[b.lines.length - 1]).toBe(ref)
      // sobreposicao: o voo recomeca pela ultima linha do anterior
      if (i > 0) {
        const prev = blocks[i - 1]
        expect(b.lines[0]).toBe(prev.lines[prev.controlFrom - 1])
      }
      // cabe no tempo util (25 min menos os 3,5 fixos), com a folga de uma ligacao
      expect(b.timeS).toBeLessThan((25 - 3.5) * 60 + 120)
    })
    // todas as linhas do levantamento sao voadas
    const voadas = new Set(blocks.flatMap((b) => b.lines.slice(0, b.controlFrom)))
    expect(voadas.size).toBe(nSurvey)
  })

  test('cada voo enche o tempo util: fecha so quando a linha seguinte nao cabe (#94)', () => {
    const usefulS = (25 - 3.5) * 60
    for (const ring2 of [ring, [em(0, 0), em(1200, 0), em(900, 550), em(200, 650)]]) {
      const p = generateFlightLines(ring2, { ...base, tieLine: true, tieEveryM: 250 })
      const blocks = planBlocks(p, { ...opts, ...repeatsFor(mag, 'magnetometer', p) })
      expect(blocks.length).toBeGreaterThan(1)
      blocks.forEach((b, i) => {
        // a rota mais o transito (do centro do voo, sem bases) nunca passa
        // do tempo util menos o tempo fixo
        const air = b.timeS + b.selfTransitS
        expect(b.selfTransitS).toBeGreaterThan(0)
        expect(b.overheadS).toBe(210)
        expect(air).toBeLessThanOrEqual(usefulS + 1)
        // e, salvo o ultimo, cheio: falta menos do que uma linha comprida e
        // os seus cruzamentos (cerca de 4 min nesta area)
        if (i < blocks.length - 1) expect(air).toBeGreaterThan(usefulS - 240)
      })
    }
  })

  test('sem tiePerBlock as linhas de controlo ficam inteiras, nos ultimos voos', () => {
    const blocks = planBlocks(plan, { ...opts })
    expect(blocks.every((b) => b.ownLines === undefined)).toBe(true)
    expect(new Set(blocks.flatMap((b) => b.lines)).size).toBe(plan.lines.length)
  })

  test('num so voo nao ha linha de referencia a repetir', () => {
    const um = planBlocks(plan, {
      ...opts,
      batteryMin: 500,
      ...repeatsFor(mag, 'magnetometer', plan),
    })
    expect(um).toHaveLength(1)
    expect(um[0].lines).toHaveLength(plan.lines.length)
  })

  test('fora da divisao por linhas as repeticoes nao entram', () => {
    const area = planBlocks(plan, {
      ...opts,
      split: { mode: 'area', maxAreaHa: 10 },
      ...repeatsFor(mag, 'magnetometer', plan),
    })
    expect(area.reduce((n, b) => n + b.lines.length, 0)).toBe(plan.lines.length)
    expect(area.every((b) => b.ownLines === undefined)).toBe(true)
  })

  test('tabela das linhas: linha do plano e tipo (linha, controlo, repeticao)', () => {
    const blocks = planBlocks(plan, { ...opts, ...repeatsFor(mag, 'magnetometer', plan) })
    const rows = lineTable(plan, { blocks, overshootM: 20 })
    expect(new Set(rows.map((r) => r.type))).toEqual(new Set(['line', 'control', 'repeat']))
    // cada linha do levantamento aparece uma vez como linha
    const linhas = rows.filter((r) => r.type === 'line').map((r) => r.planLine)
    expect(new Set(linhas).size).toBe(plan.tieStartLine)
    expect(linhas).toHaveLength(plan.tieStartLine)
    // os trocos de controlo dizem a linha de controlo do plano a que pertencem
    for (const r of rows.filter((x) => x.type === 'control'))
      expect(r.planLine).toBeGreaterThan(plan.tieStartLine)
    // por voo: um troco de cada linha de controlo
    for (const b of blocks) {
      const doVoo = rows.filter((r) => r.flight === String(b.id) && r.type === 'control')
      expect(doVoo).toHaveLength(4)
    }
    // as repeticoes apontam para uma linha ja presente na tabela
    for (const r of rows.filter((x) => x.type === 'repeat'))
      expect(rows.find((x) => x.planLine === r.planLine).line).toBeLessThan(r.line)
    expect(lineTableCsv(rows).split('\n')[1].split(',')).toHaveLength(18)
  })

  test('troco de controlo: menos de dois cruzamentos nao da troco', async () => {
    const { clipControlLine } = await import('../../src/utils/geo.js')
    const tie = plan.lines[plan.tieStartLine]
    expect(clipControlLine(tie, [plan.lines[0]], 20)).toBeNull()
    expect(clipControlLine(tie, [], 20)).toBeNull()
    expect(clipControlLine([tie[0], tie[0]], plan.lines.slice(0, 3), 20)).toBeNull()
    // paralelas a linha de controlo nao a cruzam
    expect(clipControlLine(tie, [tie, tie], 20)).toBeNull()
    const seg = clipControlLine(tie, plan.lines.slice(0, 3), 20)
    expect(lenM(seg)).toBeCloseTo(2 * 50 + 40, -1)
  })

  test('uma ligacao comprida conta por cima do tempo medido entre linhas', () => {
    const a = [em(0, 0), em(1000, 0)]
    const perto = [em(1000, 50), em(0, 50)]
    const longe = [em(1000, 2000), em(0, 2000)]
    const t0 = measuredLinesTimeS([a, perto], { speed: 10, lineChangeS: 41 })
    expect(t0).toBeCloseTo(200 + 41, 0)
    // 2000 m de ligacao: o que passa de 41 x 10 / 2 = 205 m voa-se a 10 m/s
    const t1 = measuredLinesTimeS([a, longe], { speed: 10, lineChangeS: 41 })
    expect(t1 - t0).toBeCloseTo((2000 - 205) / 10, -1)
  })
})

describe('margem e zonas de exclusao', () => {
  test('margem em metros: a area cresce para fora', () => {
    const p = sensorParams(
      { ...DEFAULT_PARAMS, magMargin: true, magMarginM: 100 },
      'magnetometer',
      10,
    )
    expect(p.bufferM).toBe(100)
    expect(sensorParams({ ...DEFAULT_PARAMS }, 'magnetometer', 10).bufferM).toBeNull()
    const sem = generateFlightLines(ring, base)
    const com = generateFlightLines(ring, { ...base, bufferM: 100 })
    expect(com.lines.length).toBe(sem.lines.length + 4)
    expect(lenM(com.lines[4])).toBeCloseTo(lenM(sem.lines[0]) + 200, -1)
  })

  test('a margem nao entra na zona de exclusao: o buraco fica como foi desenhado', () => {
    const sem = generateFlightLines(ring, { ...base, holes: [hole] })
    const com = generateFlightLines(ring, { ...base, holes: [hole], bufferM: 60 })
    const buraco = turf.polygon([[...hole, hole[0]]])
    const areaBuraco = (p) => {
      const g = p.area.geometry
      const rings =
        g.type === 'Polygon' ? g.coordinates.slice(1) : g.coordinates.flatMap((c) => c.slice(1))
      return rings.reduce((s, r) => s + turf.area(turf.polygon([r])), 0)
    }
    expect(areaBuraco(com)).toBeCloseTo(turf.area(buraco), -2)
    expect(areaBuraco(com)).toBeCloseTo(areaBuraco(sem), -2)
    // nenhum nucleo de linha (sem o prolongamento) cai dentro do buraco
    const dentro = turf.polygon([
      [em(410, 210), em(590, 210), em(590, 390), em(410, 390), em(410, 210)],
    ])
    for (const seg of com.lines) {
      const mid = turf.midpoint(seg[0], seg[1])
      expect(turf.booleanPointInPolygon(mid, dentro)).toBe(false)
    }
  })

  test('o prolongamento entra no buraco (o buraco e de nao levantar, nao de nao voar)', () => {
    const p = generateFlightLines(ring, { ...base, holes: [hole] })
    const corta = p.lines.filter(
      (seg) =>
        turf.booleanPointInPolygon(turf.point(seg[0]), turf.polygon([[...hole, hole[0]]])) ||
        turf.booleanPointInPolygon(turf.point(seg[1]), turf.polygon([[...hole, hole[0]]])),
    )
    expect(corta.length).toBeGreaterThan(0)
  })
})

describe('preflight: desenho do levantamento', () => {
  const plan = generateFlightLines(ring, base)
  const ctx = {
    plan,
    blocks: null,
    speed: 10,
    batteryMin: 200,
    reservePct: 0,
    terrainFollow: { enabled: true },
    terrainCovers: true,
    terrainResult: {},
  }
  const mag = {
    overshootM: 20,
    cutS: 2,
    lineChangeS: 41,
    overheadMin: 6.5,
    shortLines: 0,
    altitudeM: 50,
    spacingM: 50,
    objective: 'map',
    minSourceM: 50,
    strikeOn: false,
    angleToStrike: 90,
    controlEvery: 5,
    overlapLines: 0,
    referenceLine: false,
    margin: true,
    flights: 1,
  }
  const run = (extra) => codes(preflightArea({ ...ctx, magnetometer: { ...mag, ...extra } }))

  test('desenho completo: so a nota do que o par suporta', () => {
    const c = run({}).filter((x) => /mag-/.test(x))
    expect(c).toEqual(['info:mag-reid-derivatives', 'info:mag-time-model'])
  })

  test('razao espacamento / altura e objectivo', () => {
    expect(run({ altitudeM: 20 })).toContain('warn:mag-reid-over')
    expect(run({ altitudeM: 20 }).some((x) => /info:mag-reid/.test(x))).toBe(false)
    expect(run({ altitudeM: 25 })).toContain('info:mag-reid-map')
    expect(run({ altitudeM: 100 })).toContain('info:mag-reid-modelling')
    expect(run({ altitudeM: 25, objective: 'derivatives' })).toContain(
      'warn:mag-objective-derivatives',
    )
    expect(run({ objective: 'modelling' })).toContain('warn:mag-objective-modelling')
    expect(run({ altitudeM: 100, objective: 'modelling' })).not.toContain(
      'warn:mag-objective-modelling',
    )
  })

  test('fonte, estruturas, controlo, voos e margem', () => {
    expect(run({ altitudeM: 80 })).toContain('warn:mag-source-lost')
    expect(run({ strikeOn: true, angleToStrike: 30 })).toContain('warn:mag-lines-oblique')
    expect(run({ strikeOn: true, angleToStrike: 85 })).not.toContain('warn:mag-lines-oblique')
    expect(run({ controlEvery: 0 })).toContain('warn:mag-no-control')
    // linhas com menos de dois cruzamentos (#91)
    expect(run({ controlEvery: 5, underCrossed: 4, surveyLines: 20 })).toContain(
      'warn:mag-control-few',
    )
    expect(run({ controlEvery: 5, underCrossed: 0 })).not.toContain('warn:mag-control-few')
    expect(run({ controlEvery: 0, underCrossed: 4 })).not.toContain('warn:mag-control-few')
    // pela ligação real entre os voos, e não pelas definições (#142)
    expect(run({ flights: 3, flightGroups: 3 })).toContain('warn:mag-flights-unlinked')
    expect(run({ flights: 3, flightGroups: 1 })).not.toContain('warn:mag-flights-unlinked')
    // poucas linhas, e linhas mais afastadas do que a fonte (#147)
    expect(run({ surveyRows: 2 })).toContain('warn:mag-few-lines')
    expect(run({ surveyRows: 20 })).not.toContain('warn:mag-few-lines')
    expect(run({ spacingM: 90, altitudeM: 45 })).toContain('info:mag-source-between')
    expect(run({ margin: false })).toContain('info:mag-edge')
  })

  test('sem dados de desenho (contexto antigo) nao ha avisos de desenho', () => {
    const { altitudeM: _a, ...velho } = mag
    const c = codes(preflightArea({ ...ctx, magnetometer: velho }))
    expect(c.filter((x) => /mag-/.test(x))).toEqual(['info:mag-time-model'])
  })
})

describe('seguimento de terreno com linhas repetidas', () => {
  test('cada voo leva as alturas das suas linhas, repeticoes incluidas', async () => {
    const { planTerrainFollow } = await import('../../src/mission/terrainFollow.js')
    const plan = generateFlightLines(ring, { ...base, tieLine: true, tieEveryM: 250 })
    const blocks = planBlocks(plan, {
      split: { mode: 'lines', reservePct: 0 },
      batteryMin: 25,
      speed: 10,
      spacingM: 50,
      overshootM: 20,
      lineChangeS: 41,
      overheadS: 210,
      ...repeatsFor({ magOverlapLines: 1, magReferenceLine: true }, 'magnetometer', plan),
    })
    // relevo sintetico: uma rampa de 10 % para leste
    const terrain = {
      elevationAt: (lon) => 100 + (lon + 9.14) * mLon * 0.1,
      bbox: [-9.2, 38.6, -9.0, 38.8],
    }
    let res
    try {
      res = planTerrainFollow(terrain, plan, { blocks, refElev: 100, agl: 50, toleranceM: 5 })
    } catch (e) {
      // o relevo sintetico pode nao ter tudo o que o amostrador pede
      res = { error: String(e) }
    }
    expect(res.error).toBeUndefined()
    expect(res.blocks3).toHaveLength(blocks.length)
    res.blocks3.forEach((b3, i) => {
      expect(b3.perLine).toHaveLength(blocks[i].lines.length)
      expect(b3.waypoints.length).toBe(b3.perLine.reduce((a, n) => a + n, 0))
      // o primeiro e o ultimo ponto sao os da primeira e da ultima linha do voo
      const first = blocks[i].lines[0][0]
      const last = blocks[i].lines[blocks[i].lines.length - 1][1]
      expect(b3.waypoints[0][0]).toBeCloseTo(first[0], 9)
      expect(b3.waypoints[b3.waypoints.length - 1][1]).toBeCloseTo(last[1], 9)
      // alturas: 50 m acima da rampa, relativas a cota de referencia
      for (const w of b3.waypoints) expect(w[2]).toBeGreaterThan(40)
    })
  })
})

describe('voo de calibracao', () => {
  const centro = em(-600, 300)
  const calParams = {
    ...DEFAULT_PARAMS,
    altitude: 50,
    magCalibration: true,
    magCalPlaced: true,
    magCalLon: centro[0],
    magCalLat: centro[1],
    magCalSideM: 150,
    magCalHeightM: 120,
  }
  const rumo = (seg) => (turf.bearing(seg[0], seg[1]) + 360) % 360
  const cardeal = (seg) => ['N', 'E', 'S', 'O'][Math.round(rumo(seg) / 90) % 4]

  test('um oito de oito lados: dois em cada rumo cardeal, sem inversoes nem pontos repetidos', async () => {
    const { calibrationLegs } = await import('../../src/mission/magnetometer.js')
    const legs = calibrationLegs({ lon: centro[0], lat: centro[1], sideM: 150 })
    expect(legs).toHaveLength(8)
    expect(legs.map(cardeal).join('')).toBe('NESONOSE')
    for (const l of legs) {
      // cada lado: 150 m menos 20 m em cada canto
      expect(lenM(l)).toBeCloseTo(110, 0)
      expect(Math.abs(rumo(l) - Math.round(rumo(l) / 90) * 90)).toBeLessThan(0.5)
    }
    const viradas = []
    for (let i = 1; i < legs.length; i++) {
      // cantos cortados: 28 m entre o fim de um lado e o inicio do seguinte
      expect(turf.distance(legs[i - 1][1], legs[i][0], { units: 'meters' })).toBeCloseTo(
        20 * Math.SQRT2,
        0,
      )
      viradas.push(((rumo(legs[i]) - rumo(legs[i - 1]) + 540) % 360) - 180)
    }
    // sempre 90 graus: quatro a direita, depois tres a esquerda
    expect(viradas.map((v) => Math.round(v))).toEqual([90, 90, 90, 90, -90, -90, -90])
    // lado pequeno: o corte dos cantos encolhe com ele
    const curto = calibrationLegs({ lon: centro[0], lat: centro[1], sideM: 10 })
    expect(lenM(curto[0])).toBeCloseTo(20, 0)
  })

  test('calibrationFor: so com o interruptor, o ponto e um magnetometro', async () => {
    const { calibrationFor } = await import('../../src/mission/magnetometer.js')
    expect(calibrationFor(calParams, 'camera')).toBeNull()
    expect(calibrationFor({ ...calParams, magCalibration: false }, 'magnetometer')).toBeNull()
    expect(calibrationFor({ ...calParams, magCalPlaced: false }, 'magnetometer')).toBeNull()
    expect(calibrationFor({ ...calParams, magCalLon: NaN }, 'magnetometer')).toBeNull()
    const c = calibrationFor(calParams, 'magnetometer')
    expect(c.legs).toHaveLength(8)
    expect(c.heightM).toBe(120)
    expect(c.raiseM).toBe(70)
    // nunca abaixo da altura do levantamento
    const baixo = calibrationFor({ ...calParams, magCalHeightM: 30 }, 'magnetometer')
    expect(baixo.heightM).toBe(50)
    expect(baixo.raiseM).toBe(0)
  })

  test('entra a cabeca do plano e fica no primeiro voo', async () => {
    const { calibrationFor, withCalibration } = await import('../../src/mission/magnetometer.js')
    const cal = calibrationFor(calParams, 'magnetometer')
    const semCal = generateFlightLines(ring, { ...base, tieLine: true, tieEveryM: 250 })
    const plan = withCalibration(semCal, cal, { speed: 10, lineChangeS: 41 })
    expect(plan.calLines).toBe(8)
    expect(plan.lines.slice(0, 8)).toEqual(cal.legs)
    expect(plan.tieStartLine).toBe(semCal.tieStartLine + 8)
    expect(plan.waypoints).toHaveLength(semCal.waypoints.length + 16)
    expect(plan.stats.lineCount).toBe(semCal.stats.lineCount + 8)
    // o oito: 8 lados de 110 m a 10 m/s e 7 cantos a meio tempo de mudanca,
    // mais a ida ate a primeira linha
    const extra = plan.stats.flightTimeS - semCal.stats.flightTimeS
    expect(extra).toBeGreaterThan(88 + 7 * 20.5)
    expect(extra).toBeLessThan(88 + 7 * 20.5 + 41 + 120)
    // sem pedido, com erro ou num mosaico: o plano como veio
    expect(withCalibration(semCal, null, { speed: 10, lineChangeS: 41 })).toBe(semCal)
    const erro = { error: 'x' }
    expect(withCalibration(erro, cal, { speed: 10, lineChangeS: 41 })).toBe(erro)
    const celulas = { ...semCal, cellPlans: [] }
    expect(withCalibration(celulas, cal, { speed: 10, lineChangeS: 41 })).toBe(celulas)

    const mag = { magOverlapLines: 1, magReferenceLine: true }
    const blocks = planBlocks(plan, {
      split: { mode: 'lines', reservePct: 0 },
      batteryMin: 25,
      speed: 10,
      spacingM: 50,
      overshootM: 20,
      lineChangeS: 41,
      overheadS: 210,
      ...repeatsFor(mag, 'magnetometer', plan),
    })
    expect(blocks.length).toBeGreaterThan(1)
    // so o primeiro voo traz o oito, e a cabeca
    expect(blocks[0].lines.slice(0, 8)).toEqual(cal.legs)
    for (const b of blocks.slice(1)) expect(b.lines.some((s) => cal.legs.includes(s))).toBe(false)
    // a sobreposicao e os trocos de controlo ignoram os lados do oito
    expect(cal.legs.includes(blocks[1].lines[0])).toBe(false)
    const yM = (p) => (p[1] - lat0) * 110574
    const survey0 = blocks[0].lines.slice(8, blocks[0].controlFrom)
    const c0 = blocks[0].lines[blocks[0].controlFrom]
    expect(Math.max(yM(c0[0]), yM(c0[1]))).toBeLessThan(
      Math.max(...survey0.map((s) => yM(s[0]))) + 35,
    )
    // a linha de referencia continua a ser a linha de controlo central
    expect(repeatsFor(mag, 'magnetometer', plan).referenceLine).toBe(plan.tieStartLine + 2)
    const semControlo = withCalibration(generateFlightLines(ring, base), cal, {
      speed: 10,
      lineChangeS: 41,
    })
    expect(repeatsFor(mag, 'magnetometer', semControlo).referenceLine).toBe(
      8 + Math.floor((semControlo.lines.length - 8) / 2),
    )
    // tabela: oito entradas de calibracao, sem corte de prolongamento
    const rows = lineTable(plan, { blocks, overshootM: 20 })
    const calRows = rows.filter((r) => r.type === 'calibration')
    expect(calRows).toHaveLength(8)
    expect(calRows.every((r) => r.flight === String(blocks[0].id))).toBe(true)
    for (const r of calRows) expect(r.usefulM).toBeCloseTo(r.flownM, 6)
  })

  test('com relevo, o oito voa a sua altura e o levantamento a dele', async () => {
    const { calibrationFor, withCalibration } = await import('../../src/mission/magnetometer.js')
    const { planTerrainFollow } = await import('../../src/mission/terrainFollow.js')
    const cal = calibrationFor(calParams, 'magnetometer')
    const plan = withCalibration(generateFlightLines(ring, base), cal, {
      speed: 10,
      lineChangeS: 41,
    })
    const terrain = { elevationAt: () => 100, bbox: [-9.3, 38.5, -9.0, 38.9] }
    const one = planTerrainFollow(terrain, plan, { refElev: 100, agl: 50, toleranceM: 5 })
    expect(one.error).toBeUndefined()
    const nCal = one.perLine.slice(0, 8).reduce((a, n) => a + n, 0)
    for (const w of one.waypoints.slice(0, nCal)) expect(w[2]).toBeCloseTo(120, 6)
    for (const w of one.waypoints.slice(nCal)) expect(w[2]).toBeCloseTo(50, 6)
    // dividido em voos: so o primeiro sobe
    const blocks = planBlocks(plan, {
      split: { mode: 'lines', reservePct: 0 },
      batteryMin: 25,
      speed: 10,
      spacingM: 50,
      overshootM: 20,
      lineChangeS: 41,
      overheadS: 210,
      ...repeatsFor({ magOverlapLines: 1 }, 'magnetometer', plan),
    })
    const res = planTerrainFollow(terrain, plan, { blocks, refElev: 100, agl: 50, toleranceM: 5 })
    const b0 = res.blocks3[0]
    const n0 = b0.perLine.slice(0, 8).reduce((a, n) => a + n, 0)
    for (const w of b0.waypoints.slice(0, n0)) expect(w[2]).toBeCloseTo(120, 6)
    for (const w of b0.waypoints.slice(n0)) expect(w[2]).toBeCloseTo(50, 6)
    for (const b of res.blocks3.slice(1))
      for (const w of b.waypoints) expect(w[2]).toBeCloseTo(50, 6)
  })

  test('tempo: uma mudanca sem inversao conta metade do tempo medido', () => {
    const a = [em(0, 0), em(1000, 0)]
    const volta = [em(1000, 50), em(0, 50)]
    const perp = [em(1020, 20), em(1020, 520)]
    const t180 = measuredLinesTimeS([a, volta], { speed: 10, lineChangeS: 41 })
    const t90 = measuredLinesTimeS([a, perp], { speed: 10, lineChangeS: 41 })
    expect(t180 - 200).toBeCloseTo(41, 0)
    expect(t90 - 150).toBeCloseTo(20.5, 0)
  })

  test('preflight: sem ponto, num mosaico e no plano', () => {
    const plan = generateFlightLines(ring, base)
    const ctx = {
      plan,
      blocks: null,
      speed: 10,
      batteryMin: 200,
      reservePct: 0,
      terrainFollow: { enabled: true },
      terrainCovers: true,
      terrainResult: {},
    }
    const mag = {
      overshootM: 20,
      cutS: 2,
      lineChangeS: 41,
      overheadMin: 6.5,
      shortLines: 0,
      altitudeM: 50,
      spacingM: 50,
      objective: 'map',
      minSourceM: 50,
      controlEvery: 5,
      margin: true,
      flights: 1,
    }
    const run = (calibration) =>
      codes(preflightArea({ ...ctx, magnetometer: { ...mag, calibration } })).filter((c) =>
        /mag-cal/.test(c),
      )
    expect(run({ on: false })).toEqual([])
    expect(run({ on: true, placed: false })).toEqual(['warn:mag-cal-unplaced'])
    expect(run({ on: true, placed: true, applied: false })).toEqual(['warn:mag-cal-cells'])
    expect(run({ on: true, placed: true, applied: true, sideM: 150, heightM: 120 })).toEqual([
      'info:mag-cal',
    ])
  })
})

describe('voo de calibracao e tempo util curto', () => {
  test('o oito nunca se parte: fica inteiro no primeiro voo', async () => {
    const { calibrationLegs, withCalibration } = await import('../../src/mission/magnetometer.js')
    const c = em(-600, 300)
    const cal = { legs: calibrationLegs({ lon: c[0], lat: c[1], sideM: 150 }), raiseM: 70 }
    const plan = withCalibration(generateFlightLines(ring, base), cal, {
      speed: 10,
      lineChangeS: 41,
    })
    // tempo util minimo (60 s): cada linha encheria um voo
    const blocks = planBlocks(plan, {
      split: { mode: 'lines', reservePct: 0 },
      batteryMin: 1,
      speed: 10,
      spacingM: 50,
      overshootM: 20,
      lineChangeS: 41,
      overheadS: 0,
    })
    expect(blocks[0].lines.slice(0, 8)).toEqual(cal.legs)
    for (const b of blocks.slice(1)) expect(b.lines.some((s) => cal.legs.includes(s))).toBe(false)
  })
})

describe('tabela das linhas: identificacao e condicoes planeadas (#88)', () => {
  test('missao, KMZ do voo, altura e velocidade em cada linha', async () => {
    const { calibrationLegs, withCalibration } = await import('../../src/mission/magnetometer.js')
    const c = em(-600, 300)
    const cal = { legs: calibrationLegs({ lon: c[0], lat: c[1], sideM: 150 }), raiseM: 70 }
    const plan = withCalibration(generateFlightLines(ring, base), cal, {
      speed: 10,
      lineChangeS: 41,
    })
    const blocks = planBlocks(plan, {
      split: { mode: 'lines', reservePct: 0 },
      batteryMin: 25,
      speed: 10,
      spacingM: 50,
      overshootM: 20,
      lineChangeS: 41,
      overheadS: 210,
    })
    const kmzByBlock = Object.fromEntries(blocks.map((b) => [b.id, `m_A-${b.id}.kmz`]))
    const rows = lineTable(plan, {
      blocks,
      overshootM: 20,
      mission: 'm',
      kmzByBlock,
      heightM: 50,
      calHeightM: 120,
      speed: 10,
    })
    expect(new Set(rows.map((r) => r.mission))).toEqual(new Set(['m']))
    for (const r of rows) {
      expect(r.kmz).toBe(`m_A-${r.flight}.kmz`)
      expect(r.speedMs).toBe(10)
      expect(r.heightAglM).toBe(r.type === 'calibration' ? 120 : 50)
    }
    const csv = lineTableCsv(rows).trim().split('\n')
    expect(csv[0].endsWith(',height_agl_m,speed_ms,height_min_m,height_max_m,height_req_m')).toBe(
      true,
    )
    expect(csv[1].split(',').slice(-7)).toEqual([
      'm',
      `m_A-${blocks[0].id}.kmz`,
      '120',
      '10',
      '',
      '',
      '120',
    ])
    // um so voo: o KMZ da missao; sem dados, colunas vazias
    const um = lineTable(plan, { mission: 'm', kmz: 'm.kmz', heightM: 50, speed: 10 })
    expect(new Set(um.map((r) => r.kmz))).toEqual(new Set(['m.kmz']))
    const vazio = lineTableCsv(lineTable(plan)).trim().split('\n')[1].split(',')
    expect(vazio.slice(-4)).toEqual(['', '', '', ''])
  })
})

describe('cruzamentos com as linhas de controlo (#91)', () => {
  const opts = { ...base, tieLine: true, tieEveryM: 250 }
  test('rectangulo: todas as linhas com dois cruzamentos ou mais', async () => {
    const { controlCrossings } = await import('../../src/mission/magnetometer.js')
    const plan = generateFlightLines(ring, opts)
    const c = controlCrossings(lineTable(plan, { overshootM: 20 }))
    expect(c.lines).toBe(plan.tieStartLine)
    expect(c.under).toBe(0)
    expect(Math.min(...Object.values(c.byLine))).toBeGreaterThanOrEqual(2)
  })
  test('triangulo: trocos adicionais sobre as linhas curtas dos cantos', async () => {
    const { controlCrossings } = await import('../../src/mission/magnetometer.js')
    const { extraControlColumns } = await import('../../src/utils/geo.js')
    const tri = [em(0, 0), em(1000, 0), em(0, 1000)]
    for (const angleDeg of [0, 30, 90]) {
      const plan = generateFlightLines(tri, { ...opts, angleDeg })
      const rows = lineTable(plan, { overshootM: 20 })
      const c = controlCrossings(rows)
      // so as linhas mais curtas do que dois espacamentos ficam com menos
      const under = rows.filter((r) => r.type === 'line' && c.byLine[r.planLine] < 2)
      expect(under.length).toBeLessThan(c.lines / 4)
      for (const r of under) expect(r.usefulM).toBeLessThan(100)
    }
    // degraus de 100 a 600: as linhas curtas recebem colunas
    const rowsOf = (n) => Array.from({ length: n }, (_, i) => [i, [[0, (i + 1) * 100]]])
    expect(extraControlColumns(rowsOf(6), [300], { minLen: 150 }).length).toBeGreaterThan(0)
    // rectangulo com duas fiadas: nada a acrescentar
    const two = (len) => [
      [0, [[0, len]]],
      [1, [[0, len]]],
    ]
    expect(extraControlColumns(two(1000), [250, 750], { minLen: 100 })).toEqual([])
    // uma fiada ja cruza: so o quarto mais afastado dela; a coluna cobre as duas linhas
    expect(extraControlColumns(two(400), [100], { minLen: 100 })).toEqual([
      { x: 300, ya: 0, yb: 1 },
    ])
    // uma fiada a menos de endMargin do extremo nao conta: duas colunas
    expect(extraControlColumns(two(400), [5], { minLen: 100, endMargin: 10 })).toHaveLength(2)
    // a coluna continua ate uma linha que ja tem dois cruzamentos
    const canto = [
      [0, [[0, 200]]],
      [1, [[0, 1000]]],
    ]
    expect(extraControlColumns(canto, [400, 600], { minLen: 100 })).toEqual([
      { x: 50, ya: 0, yb: 1 },
      { x: 150, ya: 0, yb: 1 },
    ])
    // linha isolada (a coluna cruzaria uma so) e trocos curtos: nada
    expect(extraControlColumns([[0, [[0, 300]]]], [], { minLen: 100 })).toEqual([])
    expect(extraControlColumns(two(50), [], { minLen: 100 })).toEqual([])
    // limites do processamento: troco com 100 m ou mais, cruzando duas linhas ou mais
    for (const angleDeg of [0, 30]) {
      const plan = generateFlightLines(tri, { ...opts, angleDeg, spacingM: 30 })
      const rows = lineTable(plan, { overshootM: 20 })
      for (const r of rows.filter((x) => x.type === 'control'))
        expect(r.usefulM).toBeGreaterThanOrEqual(99.5)
    }
  })
})

describe('revisao #99: divisao em voos, linha de referencia e trocos de controlo', () => {
  const rect = (w, h) => [em(0, 0), em(w, 0), em(w, h), em(0, h)]
  const opts = {
    split: { mode: 'lines', reservePct: 0 },
    batteryMin: 25,
    speed: 10,
    spacingM: 50,
    overshootM: 20,
    lineChangeS: 41,
    overheadS: 210,
  }
  const budgetS = (25 - 3.5) * 60
  const flights = (r, mag, extra = {}) => {
    const plan = generateFlightLines(r, { ...base, tieLine: true, tieEveryM: 250, ...extra })
    const o = { ...opts, ...extra }
    const blocks = planBlocks(plan, { ...o, ...repeatsFor(mag, 'magnetometer', plan) })
    return { plan, blocks }
  }
  const surveyOf = (plan, b) =>
    b.lines.slice(0, b.controlFrom).filter((s) => plan.lines.indexOf(s) < plan.tieStartLine)

  test('#100: linhas de 3 km nao dao um voo por linha; cada voo tem controlo e cabe', () => {
    for (const magOverlapLines of [0, 1]) {
      const { plan, blocks } = flights(rect(3000, 600), { magOverlapLines })
      expect(blocks.length).toBeGreaterThan(1)
      const seen = new Set()
      for (const b of blocks) {
        const survey = surveyOf(plan, b)
        expect(survey.length).toBeGreaterThanOrEqual(2)
        // menos trocos do que as linhas de controlo do plano, nunca menos de dois
        expect(b.controlPlanLines.length).toBeGreaterThanOrEqual(2)
        expect(b.controlPlanLines.length).toBeLessThan(plan.lines.length - plan.tieStartLine)
        expect(b.timeS).toBeLessThanOrEqual(budgetS + 0.5)
        for (const s of survey) seen.add(s)
      }
      expect(seen.size).toBe(plan.tieStartLine)
    }
  })

  test('#100: sobreposicao e referencia nao levam o voo acima do tempo util', () => {
    const r = rect(1000, 600).map(
      (p) => turf.transformRotate(turf.point(p), 17, { pivot: em(0, 0) }).geometry.coordinates,
    )
    const { blocks } = flights(
      r,
      { magOverlapLines: 1, magReferenceLine: true },
      { tieEveryM: 150, batteryMin: 15 },
    )
    expect(blocks.length).toBeGreaterThan(2)
    for (const b of blocks) expect(b.timeS).toBeLessThanOrEqual((15 - 3.5) * 60 + 0.5)
  })

  test('#100: o ultimo voo nao fica com uma so linha', () => {
    for (const w of [1500, 2000, 2500]) {
      const { plan, blocks } = flights(rect(w, 600), { magOverlapLines: 0 })
      const last = blocks[blocks.length - 1]
      expect(surveyOf(plan, last).length).toBeGreaterThanOrEqual(2)
      expect(last.controlPlanLines.length).toBeGreaterThanOrEqual(2)
    }
  })

  test('#101: a referencia e a linha de controlo que cruza mais linhas, uma vez por voo', () => {
    // triangulo: os trocos dos cantos entram na lista das linhas de controlo
    const tri = [em(0, 0), em(1200, 0), em(600, 700)]
    const plan = generateFlightLines(tri, { ...base, tieLine: true, tieEveryM: 250 })
    const survey = plan.lines.slice(0, plan.tieStartLine)
    const hits = (t) =>
      survey.filter(
        (s) => turf.lineIntersect(turf.lineString(t), turf.lineString(s)).features.length,
      ).length
    const { referenceLine } = repeatsFor({ magReferenceLine: true }, 'magnetometer', plan)
    const best = Math.max(...plan.lines.slice(plan.tieStartLine).map(hits))
    expect(hits(plan.lines[referenceLine])).toBe(best)
    // rectangulo: voada inteira em cada voo, sem o seu troco cortado, e `control` na tabela
    const mag = { magOverlapLines: 1, magReferenceLine: true }
    const { plan: p, blocks } = flights(rect(1000, 600), mag)
    const ref = repeatsFor(mag, 'magnetometer', p).referenceLine
    for (const b of blocks) {
      expect(b.controlPlanLines).not.toContain(ref)
      expect(b.lines.filter((s) => s === p.lines[ref])).toHaveLength(1)
    }
    const rows = lineTable(p, { blocks, overshootM: 20 })
    const refRows = rows.filter((x) => x.planLine === ref + 1)
    expect(refRows).toHaveLength(blocks.length)
    for (const x of refRows) expect(x.type).toBe('control')
    // e o aviso dos cruzamentos nao a conta como linha do levantamento
    expect(controlCrossings(rows)).toMatchObject({ lines: p.tieStartLine, under: 0 })
  })

  test('#102: cada troco passa 10 m uteis para la das linhas exteriores e tem 100 m uteis', () => {
    // linhas de 2 km: voos de poucas linhas, em que o troco do primeiro ao
    // ultimo cruzamento ficaria abaixo dos 100 m
    for (const w of [1000, 2250, 3000]) {
      const { plan, blocks } = flights(rect(w, 600), { magOverlapLines: 0 })
      const rows = lineTable(plan, { blocks, overshootM: 20 })
      for (const r of rows.filter((x) => x.type === 'control'))
        expect(r.usefulM).toBeGreaterThanOrEqual(99.9)
      // pelos criterios do processamento, todas as linhas tem dois cruzamentos
      expect(controlCrossings(rows).under).toBe(0)
      const yM = (p) => (p[1] - lat0) * 110574
      for (const b of blocks) {
        const ys = surveyOf(plan, b).map((s) => yM(s[0]))
        for (const c of b.lines.slice(b.controlFrom, b.controlFrom + b.controlPlanLines.length)) {
          expect(Math.min(yM(c[0]), yM(c[1]))).toBeLessThan(Math.min(...ys) - 29)
          expect(Math.max(yM(c[0]), yM(c[1]))).toBeGreaterThan(Math.max(...ys) + 29)
        }
      }
    }
  })

  test('#102: clipControlLine so conta cruzamentos no troco util das linhas', () => {
    const tie = [em(500, -20), em(500, 620)]
    const a = [em(0, 100), em(1000, 100)]
    const b = [em(0, 150), em(1000, 150)]
    // a linha c so toca a de controlo no seu prolongamento (os ultimos 20 m)
    const c = [em(510, 200), em(1500, 200)]
    const cExt = [em(490, 200), em(1520, 200)]
    const yM = (p) => (p[1] - lat0) * 110574
    const top = (seg) => Math.max(yM(seg[0]), yM(seg[1]))
    expect(top(clipControlLine(tie, [a, b, c], 20))).toBeCloseTo(170, 0)
    expect(top(clipControlLine(tie, [a, b, cExt], 20))).toBeCloseTo(170, 0)
    // com margem e minimo: 50 m entre cruzamentos + 2 x 10 m = 70 m, alongado a 100 m uteis
    const seg = clipControlLine(tie, [a, b], 20, 10, 100)
    expect(lenM(seg)).toBeCloseTo(140, 0)
    // uma so linha cruzada, ou uma linha de controlo curta demais: nada
    expect(clipControlLine(tie, [a], 20, 10, 100)).toBeNull()
    expect(clipControlLine([em(500, 90), em(500, 160)], [a, b], 20, 10, 100)).toBeNull()
  })

  test('#102/#106: o aviso conta pelos criterios do processamento', () => {
    const row = (planLine, type, x0, y0, x1, y1) => {
      const [startLon, startLat] = em(x0, y0)
      const [endLon, endLat] = em(x1, y1)
      return { planLine, type, startLon, startLat, endLon, endLat }
    }
    const lines = [row(1, 'line', 0, 0, 400, 0), row(2, 'line', 0, 50, 400, 50)]
    const ctl = (k, x, y0 = -20, y1 = 120) => row(10 + k, 'control', x, y0, x, y1)
    // dois controlos validos, afastados: nada em falta
    expect(controlCrossings([...lines, ctl(0, 100), ctl(1, 300)]).under).toBe(0)
    // a 12 m um do outro: nao dao a deriva
    expect(controlCrossings([...lines, ctl(0, 100), ctl(1, 112)]).under).toBe(2)
    // um controlo que acaba sobre a linha exterior nao conta esse cruzamento
    const three = [...lines, row(3, 'line', 0, 100, 400, 100)]
    const short = controlCrossings([...three, ctl(0, 100, -20, 140), ctl(1, 300, -60, 100)])
    expect(short.byLine).toEqual({ 1: 2, 2: 2, 3: 1 })
    // e, se assim so cruzar uma linha, deixa de ser linha de controlo
    expect(controlCrossings([...lines, ctl(0, 100), ctl(1, 300, -60, 50)]).byLine).toEqual({
      1: 1,
      2: 1,
    })
    // um controlo com menos de 100 m uteis nao e aceite
    expect(controlCrossings([...lines, ctl(0, 100), ctl(1, 300, -15, 65)]).under).toBe(2)
  })

  test('#106: coluna noutra posicao quando a um quarto so cruza a propria linha', () => {
    // a linha curta so se sobrepoe a vizinha entre x = 150 e 200
    const rows = [
      [0, [[0, 200]]],
      [1, [[150, 1000]]],
    ]
    const cols = extraControlColumns(rows, [400, 600], { minLen: 100 })
    expect(cols.length).toBeGreaterThan(0)
    for (const c of cols) expect(c.x).toBeGreaterThanOrEqual(150)
    // dois cruzamentos a menos de minSep: acrescenta-se um afastado
    const two = [
      [0, [[0, 400]]],
      [1, [[0, 400]]],
    ]
    expect(extraControlColumns(two, [190, 210], { minLen: 100, minSep: 30 })).toHaveLength(1)
    expect(extraControlColumns(two, [100, 300], { minLen: 100, minSep: 30 })).toEqual([])
    // uma fiada limitada a certas linhas nao conta nas outras
    expect(
      extraControlColumns(two, [100, { x: 300, ya: 0, yb: 0 }], { minLen: 100 }).length,
    ).toBeGreaterThan(0)
  })
})

describe('revisao #99: tabela das linhas', () => {
  const opts = {
    split: { mode: 'lines', reservePct: 0 },
    batteryMin: 25,
    speed: 10,
    spacingM: 50,
    overshootM: 20,
    lineChangeS: 41,
    overheadS: 210,
    tiePerBlock: true,
  }

  test('#103: um so voo e o plano que se exporta, e a coluna kmz vem preenchida', () => {
    // trapezio pequeno, linhas a 30 graus: cabe num voo
    const trap = [em(0, 0), em(500, 0), em(400, 400), em(100, 400)]
    const plan = generateFlightLines(trap, { ...base, angleDeg: 30, tieLine: true, tieEveryM: 150 })
    const blocks = planBlocks(plan, opts)
    expect(blocks).toHaveLength(1)
    expect(blocks[0].lines).toEqual(plan.lines)
    expect(blocks[0].controlFrom).toBe(plan.tieStartLine)
    const rows = lineTable(plan, { blocks, overshootM: 20, kmz: 'm.kmz' })
    expect(rows).toEqual(lineTable(plan, { overshootM: 20, kmz: 'm.kmz' }))
    expect(new Set(rows.map((r) => r.kmz))).toEqual(new Set(['m.kmz']))
    // com varios voos, sem nome por voo, continua vazia
    const many = planBlocks(plan, { ...opts, batteryMin: 12 })
    expect(many.length).toBeGreaterThan(1)
    expect(lineTable(plan, { blocks: many, kmz: 'm.kmz' })[0].kmz).toBe('')
  })

  test('#104: numa divisao em celulas, as linhas de controlo de cada celula sao control', () => {
    const cell = (x0) => [em(x0, 0), em(x0 + 500, 0), em(x0 + 500, 600), em(x0, 600)]
    const plans = [cell(0), cell(500)].map((r) =>
      generateFlightLines(r, { ...base, tieLine: true, tieEveryM: 150 }),
    )
    const plan = { lines: plans.flatMap((p) => p.lines), cellPlans: plans }
    const blocks = planBlocks(plan, {
      ...opts,
      split: { mode: 'tiles' },
      activeCells: [cell(0), cell(500)],
    })
    expect(blocks).toHaveLength(2)
    const rows = lineTable(plan, { blocks, overshootM: 20 })
    for (const [i, p] of plans.entries()) {
      const mine = rows.filter((r) => r.flight === String(i + 1))
      expect(mine.filter((r) => r.type === 'control')).toHaveLength(p.lines.length - p.tieStartLine)
      expect(mine.filter((r) => r.type === 'line')).toHaveLength(p.tieStartLine)
    }
    const c = controlCrossings(rows)
    expect(c.lines).toBe(plans[0].tieStartLine + plans[1].tieStartLine)
    expect(c.under).toBe(0)
  })

  test('#105: com bases, o voo da calibracao e o primeiro', () => {
    const sq = (x0) => [em(x0, 0), em(x0 + 300, 0), em(x0 + 300, 300), em(x0, 300)]
    const wps = (x0) => [em(x0, 0), em(x0 + 300, 300)]
    const bases = [
      { id: 'a', label: 'A', point: em(150, -20) },
      { id: 'b', label: 'B', point: em(950, -20) },
    ]
    // o bloco 2 (da base B) leva a calibracao
    const blocks = [
      { id: 1, waypoints: wps(0), cellRing: sq(0) },
      { id: 2, waypoints: wps(800), cellRing: sq(800), calibration: true },
      { id: 3, waypoints: wps(1100), cellRing: sq(1100) },
    ]
    const layout = layoutBlocks({ blocks, bases, vlosM: 1000, speed: 10 })
    expect(layout.order).toEqual([2, 3, 1])
    expect(layout.byBlock[2].flightLabel).toBe('B-1')
    expect(layout.byBlock[1].flightLabel).toBe('A-3')
    // as bases continuam pela ordem dos rotulos
    expect(layout.bases.map((x) => x.label)).toEqual(['A', 'B'])
    // sem calibracao: base a base, pela ordem dos rotulos
    const plain = layoutBlocks({
      blocks: blocks.map(({ calibration: _c, ...b }) => b),
      bases,
      vlosM: 1000,
      speed: 10,
    })
    expect(plain.order).toEqual([1, 2, 3])
    // e a divisao marca o voo que leva a calibracao
    const plan = generateFlightLines(ring, { ...base, tieLine: true, tieEveryM: 250 })
    const cal = {
      ...plan,
      lines: [plan.lines[0], ...plan.lines],
      calLines: 1,
      tieStartLine: plan.tieStartLine + 1,
    }
    const cut = planBlocks(cal, { ...opts, batteryMin: 15 })
    expect(cut.length).toBeGreaterThan(1)
    expect(cut.map((b) => Boolean(b.calibration))).toEqual(cut.map((_, i) => i === 0))
  })
})

describe('#94: descolagem e aterragem, transito e tempo no chao', () => {
  const opts = {
    split: { mode: 'lines', reservePct: 0 },
    batteryMin: 25,
    speed: 10,
    spacingM: 50,
    overshootM: 20,
    lineChangeS: 41,
    overheadS: 210,
    tiePerBlock: true,
  }
  const plan = generateFlightLines(ring, { ...base, tieLine: true, tieEveryM: 250 })

  test('selfTransitM: do centro do voo, ou da base mais proxima', () => {
    const lines = [
      [em(0, 0), em(1000, 0)],
      [em(1000, 100), em(0, 100)],
    ]
    // centro em (500, 50): 502 m ate ao inicio e 502 m de volta
    expect(selfTransitM(lines)).toBeCloseTo(2 * Math.hypot(500, 50), -1)
    // base no inicio da primeira linha: so a volta, do fim da ultima (100 m)
    expect(selfTransitM(lines, [em(0, 0), em(5000, 5000)])).toBeCloseTo(100, -1)
    expect(selfTransitM([])).toBe(0)
    expect(selfTransitM(lines, [null])).toBeCloseTo(2 * Math.hypot(500, 50), -1)
  })

  test('com a base longe, os voos levam menos linhas', () => {
    const perto = planBlocks(plan, opts)
    const longe = planBlocks(plan, { ...opts, basePoints: [em(500, -3000)] })
    expect(longe.length).toBeGreaterThan(perto.length)
    for (const b of longe) {
      // 3 km para cada lado a 10 m/s: perto de 10 min de transito
      expect(b.selfTransitS).toBeGreaterThan(500)
      expect(b.timeS + b.selfTransitS).toBeLessThanOrEqual((25 - 3.5) * 60 + 1)
    }
  })

  test('resumo: tempo no ar contra o tempo util; o tempo no chao so entra no total', () => {
    const blocks = planBlocks(plan, opts)
    const r = opsSummary({ blocks, usefulMin: 25, groundS: 120 })
    const worst = blocks.reduce((m, b) => Math.max(m, b.timeS + b.selfTransitS + 210), 0)
    expect(r.longest.timeS).toBeCloseTo(worst, 6)
    expect(r.longest.routeS).toBeLessThan(r.longest.timeS - 210)
    expect(r.longestFrac).toBeLessThanOrEqual(1)
    const air = blocks.reduce((m, b) => m + b.timeS + b.selfTransitS + 210, 0)
    expect(r.totalS).toBeCloseTo(air + 120 * blocks.length, 6)
    // rota unica: o tempo fixo e o transito somam-se a rota
    const um = opsSummary({ singleTimeS: 600, singleTransitS: 60, singleOverheadS: 210 })
    expect(um.longest).toMatchObject({ label: null, timeS: 870, routeS: 600 })
  })

  test('preflight: o tempo fixo soma-se ao transito, ja nao e o maior dos dois', () => {
    const blocks = planBlocks(plan, opts)
    const worst = blocks.reduce((m, b) => Math.max(m, b.timeS + b.selfTransitS + 210), 0)
    const run = (batteryMin) =>
      preflightArea({
        plan,
        blocks,
        batteryMin,
        speed: 10,
        flightOverheadS: 210,
        terrainFollow: { enabled: false },
      })
        .filter((i) => i.code === 'battery-block')
        .map((i) => i.params.min)
    expect(run(worst / 60 + 0.2)).toEqual([])
    const over = run(worst / 60 - 0.2)
    expect(over.length).toBeGreaterThan(0)
    expect(Math.max(...over)).toBeCloseTo(worst / 60, 0)
  })
})
