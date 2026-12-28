/**
 * Sem divisão e por linhas, a rota de cada voo começa do lado da sua base e, quando dá o
 * mesmo ou menos tempo, acaba lá: as mesmas linhas, no mesmo corte, noutro sentido ou pela
 * ordem contrária. O plano, os voos e o relevo ficam de acordo.
 */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { blockTransits, layoutBlocks } from '../../src/mission/baseLayout.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { matchFlightLog, planFlights } from '../../src/mission/flownBlock.js'
import { flightsTowardsBases } from '../../src/mission/flightSide.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { stripRouteStats } from '../../src/utils/geo.js'
import { shortDistM } from '../../src/utils/geo/distance.js'

const KX = 111320 * Math.cos((39 * Math.PI) / 180)
const KY = 110950
const ll = ([x, y]) => [-8 + x / KX, 39 + y / KY]
const AREA = [
  [0, 0],
  [900, 0],
  [900, 700],
  [0, 700],
]
/** Com uma reentrância a norte: as linhas ficam em dois braços. */
const REENTRANCIA = [
  [0, 0],
  [900, 0],
  [900, 700],
  [600, 700],
  [600, 250],
  [300, 250],
  [300, 700],
  [0, 700],
]
const RELEVO = {
  elevationAt: (lon, lat) => 100 + 6 * Math.sin((lon + 8) * 500) + 5 * Math.cos((lat - 39) * 600),
  resolutionM: 10,
}
const SENSORES = {
  camara: {
    drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
    params: { altitude: 80, speed: 8 },
    usefulMin: 9,
  },
  L3: {
    drone: { aircraftId: 'M400', payloadId: 'L3' },
    params: { altitude: 60, speed: 6 },
    usefulMin: 14,
  },
  magnetometro: {
    drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
    params: {
      altitude: 15,
      speed: 8,
      manualSpacing: 50,
      tieLine: true,
      tieEveryM: 250,
      magOverlapLines: 1,
      magReciprocal: true,
    },
    usefulMin: 14,
  },
}
const projecto = ({ sensor, mode, bases, ring = AREA, params = {}, terreno = false, ...o }) => {
  const s = SENSORES[sensor]
  return {
    drone: s.drone,
    battery: { usefulMin: s.usefulMin },
    ring: ring.map(ll),
    bases: bases.map((p, i) => ({ id: `b${i}`, label: 'ABCD'[i], point: ll(p), radiusM: 10 })),
    params: { ...DEFAULT_PARAMS, angle: 90, ...s.params, ...params },
    split: { ...DEFAULT_SPLIT, mode, maxAreaHa: 20 },
    terrainFollow: { enabled: terreno, tolerance: 5 },
    ...o,
  }
}
const planear = (p) =>
  planMissionFromProject(p, {
    vlosM: 2000,
    zoneRadiusM: 10,
    ...(p.terrainFollow.enabled ? { terrain: RELEVO } : {}),
  })
/** Os voos com linhas: os blocos, ou a rota inteira. */
const voos = (r) => (r.blocks?.length ? r.blocks.filter((b) => !b.calibrationOnly) : [r.planOk])
const pontas = (b) => [b.waypoints[0], b.waypoints.at(-1)]
const chave = (l) =>
  [l[0], l.at(-1)]
    .map((p) => `${p[0].toFixed(7)},${p[1].toFixed(7)}`)
    .sort()
    .join('|')
/** As linhas do levantamento de um voo (sem as de controlo), sem ordem nem sentido. */
const linhas = (b) =>
  b.lines
    .slice(0, b.controlFrom ?? b.lines.length)
    .map(chave)
    .sort()

describe('a rota começa do lado da base', () => {
  const lados = [
    ['oeste', [-80, 350]],
    ['leste', [980, 350]],
    ['sul', [450, -80]],
    ['norte', [450, 780]],
  ]
  for (const sensor of Object.keys(SENSORES))
    for (const mode of ['none', 'lines'])
      test(`${sensor}, «${mode}»: de qualquer lado`, () => {
        // de cada lado, a rota não começa mais longe do que de nenhum dos outros
        const rotas = lados.map(([, p]) => [p, planear(projecto({ sensor, mode, bases: [p] }))])
        for (const [p, r] of rotas) {
          const base = ll(p)
          for (const v of voos(r)) {
            // a primeira linha começa na sua ponta mais perto da base. No magnetómetro o
            // sentido alterna em todo o levantamento, e um voo com um número ímpar de linhas
            // pode acabar lá em vez de começar: na mesma ponta, uma ou duas linhas ao lado
            const a = v.waypoints[0]
            const z = v.lines[(v.controlFrom ?? v.tieStartLine ?? v.lines.length) - 1].at(-1)
            const l = v.lines[0]
            const outra = shortDistM(base, l.at(-1))
            const aqui = shortDistM(base, a)
            const acaba = sensor === 'magnetometro' && shortDistM(base, z) < outra + 100
            expect(aqui <= outra + 20 || acaba).toBe(true)
          }
          // e a deslocação toda não é pior do que com a rota feita para outra base
          const ida = (q) =>
            voos(q).reduce((m, v) => m + pontas(v).reduce((s, e) => s + shortDistM(base, e), 0), 0)
          if (mode === 'none')
            for (const [, q] of rotas)
              expect(ida(r) / 8 + r.planOk.stats.flightTimeS).toBeLessThan(
                ida(q) / 8 + q.planOk.stats.flightTimeS + 3,
              )
        }
      })
  test('com duas bases, cada voo vai para a sua', () => {
    const bases = [
      [450, -80],
      [450, 780],
    ]
    const r = planear(projecto({ sensor: 'camara', mode: 'lines', bases, params: { angle: 0 } }))
    const L = layoutBlocks({
      blocks: r.blocks,
      bases: projecto({ sensor: 'camara', mode: 'lines', bases }).bases,
      vlosM: 2000,
      speed: 8,
    })
    expect(r.blocks.length).toBeGreaterThan(1)
    for (const b of r.blocks) {
      const base = ll(bases['AB'.indexOf(L.byBlock[b.id].baseLabel)])
      const [a] = pontas(b)
      expect(shortDistM(base, a)).toBeLessThanOrEqual(shortDistM(base, b.lines[0].at(-1)) + 20)
    }
  })
})

describe('o corte é o mesmo', () => {
  const bases = [[-80, 750]]
  for (const sensor of Object.keys(SENSORES))
    for (const terreno of [false, true])
      test(`${sensor}${terreno ? ' com relevo' : ''}: as linhas de cada voo, o plano e as marcas`, () => {
        const r = planear(projecto({ sensor, mode: 'lines', bases, terreno }))
        const { planOk: plan, blocks, choiceLayout: corte } = r
        expect(blocks.length).toBeGreaterThan(1)
        // a disposição guarda as linhas do corte, antes de virar os voos
        for (const b of blocks) {
          const antes = corte.cells.find((c) => c.id === b.id)
          const arred = (ls) =>
            ls.map((l) => chave(l.map((p) => p.map((x) => +x.toFixed(6))))).sort()
          const n = b.controlFrom ?? b.lines.length
          expect(arred(b.lines.slice(0, n))).toEqual(arred(antes.lines.slice(0, n)))
        }
        // cada linha do levantamento de um voo é uma linha do plano, a mesma
        const noPlano = new Set(plan.lines)
        for (const b of blocks)
          for (const l of b.lines.slice(0, b.controlFrom ?? b.lines.length))
            expect(noPlano.has(l)).toBe(true)
        // os waypoints e as marcas acompanham as linhas
        for (const v of [plan, ...blocks.map((b) => ({ ...b, tf: true }))]) {
          if (v.tf && terreno) continue
          let at = 0
          v.lines.forEach((l, i) => {
            const n = v.perLine?.[i] ?? 2
            expect(shortDistM(v.waypoints[at], l[0])).toBeLessThan(0.01)
            expect(shortDistM(v.waypoints[at + n - 1], l.at(-1))).toBeLessThan(0.01)
            const marcas = (v.perWaypoint ?? []).slice(at, at + n).filter((m) => m?.pointCloud)
            if (sensor === 'L3') {
              expect(marcas[0].pointCloud).toBe('start')
              expect(marcas.at(-1).pointCloud).toBe('end')
            }
            at += n
          })
          expect(at).toBe(v.waypoints.length)
        }
        // com relevo, cada voo leva as alturas dos seus pontos
        if (!terreno) return
        expect(r.terrainResult.error).toBeUndefined()
        r.terrainResult.blocks3.forEach((b3, i) => {
          const [a, z] = [blocks[i].lines[0][0], blocks[i].lines.at(-1).at(-1)]
          expect(shortDistM(b3.waypoints[0], a)).toBeLessThan(0.01)
          expect(shortDistM(b3.waypoints.at(-1), z)).toBeLessThan(0.01)
        })
      })
})

const CALIBRACAO = {
  magCalibration: true,
  magCalPlaced: true,
  magCalLon: ll([450, 900])[0],
  magCalLat: ll([450, 900])[1],
}

describe('magnetómetro', () => {
  const r = planear(
    projecto({
      sensor: 'magnetometro',
      mode: 'lines',
      bases: [[980, 350]],
      params: CALIBRACAO,
    }),
  )
  test('as linhas alternam de sentido em todo o levantamento, e as repetidas são as mesmas', () => {
    const { planOk: plan } = r
    const de = plan.calLines ?? 0
    const ate = plan.tieStartLine ?? plan.lines.length
    const paraLeste = plan.lines.slice(de, ate).map((l) => l.at(-1)[0] > l[0][0])
    paraLeste.slice(1).forEach((s, i) => expect(s).toBe(!paraLeste[i]))
  })
  test('o controlo continua no fim de cada voo e começa junto da última linha', () => {
    for (const b of voos(r)) {
      if (b.controlFrom == null || b.controlFrom >= b.lines.length) continue
      const fim = b.lines[b.controlFrom - 1].at(-1)
      const c = b.lines.slice(b.controlFrom)
      const perto = Math.min(...c.flatMap((l) => l.map((p) => shortDistM(fim, p))))
      expect(shortDistM(fim, c[0][0])).toBeLessThan(perto + 5)
      expect(b.controlPlanLines).toHaveLength(c.length)
      for (const k of b.controlPlanLines) expect(k).toBeGreaterThanOrEqual(r.planOk.tieStartLine)
    }
  })
  test('a figura de calibração não muda', () => {
    const outra = planear(
      projecto({
        sensor: 'magnetometro',
        mode: 'lines',
        bases: [[-80, 350]],
        params: CALIBRACAO,
      }),
    )
    expect(r.blocks[0].calibrationOnly).toBe(true)
    const figura = (q) => q.blocks.filter((b) => b.calibrationOnly).map((b) => b.waypoints)
    expect(figura(r)).toEqual(figura(outra))
  })
})

describe('voos já feitos', () => {
  for (const sensor of Object.keys(SENSORES))
    test(`${sensor}: mudar a base de lado não tira a marca a nenhum voo`, () => {
      const de = (p) => planear(projecto({ sensor, mode: 'lines', bases: [p] }))
      const antes = de([-80, 350])
      const depois = de([-81, 350])
      expect(depois.blocks.map(linhas)).toEqual(antes.blocks.map(linhas))
      const registo = planFlights(antes.blocks).map((f) => ({
        n: f.label,
        fim: '10:00',
        bloco: f.bloco,
      }))
      const viradas = depois.blocks.map((b) => ({
        ...b,
        lines: [...b.lines].reverse().map((l) => [...l].reverse()),
        waypoints: [...b.waypoints].reverse(),
      }))
      for (const lista of [depois.blocks, viradas])
        expect(matchFlightLog(registo, planFlights(lista)).done.size).toBe(registo.length)
    })
})

describe('o tempo', () => {
  test('o corte virado leva as mesmas linhas e não demora mais, também com reentrâncias', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('camara', 'L3', 'magnetometro'),
        fc.constantFrom('none', 'lines', 'area'),
        fc.integer({ min: 0, max: 17 }),
        fc.tuple(fc.integer({ min: -300, max: 1200 }), fc.integer({ min: -300, max: 1000 })),
        fc.boolean(),
        (sensor, mode, rumo, p, cruzada) => {
          const params = { angle: rumo * 10, crosshatch: cruzada && sensor === 'camara' }
          const p0 = projecto({ sensor, mode, ring: REENTRANCIA, params, bases: [] })
          const r = planear(p0)
          if (!r.planOk) return
          const { speed } = r
          const lineChangeS = sensor === 'magnetometro' ? r.params.magLineChangeS : null
          const bases = [{ id: 'b', label: 'A', point: ll(p), radiusM: 10 }]
          const towards = { bases, zones: {}, manual: {}, vlosM: 2000, defaultRadiusM: 10 }
          const vira = (plan, blocks) =>
            flightsTowardsBases({
              ...{ plan, blocks, towards },
              options: { speed, lineChangeS, waypointStops: r.params.waypointStops, overshootM: 0 },
              area: { ring: REENTRANCIA.map(ll) },
              usefulS: 1e4,
            })
          const q = vira(r.planOk, r.blocks)
          const todos = (blocks) => {
            const t = blockTransits({ ...towards, blocks, speed })
            return blocks.map((b, i) => {
              const s = stripRouteStats(b.waypoints, {
                ...{ speed, lineCount: b.lines.length, perLine: b.perLine ?? null, lineChangeS },
                ...{ lines: b.lines, perWaypoint: b.perWaypoint ?? null },
                waypointStops: r.params.waypointStops,
              }).flightTimeS
              return s + t[i].seconds([b.waypoints[0], b.waypoints.at(-1)])
            })
          }
          expect(q.plan.lines.length).toBe(r.planOk.lines.length)
          if (!r.blocks) return
          const [antes, depois] = [todos(r.blocks), todos(q.blocks)]
          const soma = (l) => l.reduce((a, b) => a + b, 0)
          expect(soma(depois)).toBeLessThanOrEqual(soma(antes) + 0.01)
          if (sensor !== 'magnetometro')
            depois.forEach((s, i) => expect(s).toBeLessThanOrEqual(antes[i] + 0.01))
          q.blocks.forEach((b, i) => expect(linhas(b)).toEqual(linhas(r.blocks[i])))
          // e outra vez não muda nada
          const outra = vira(q.plan, q.blocks)
          expect(soma(todos(outra.blocks))).toBeGreaterThan(soma(depois) - 2.01 * r.blocks.length)
        },
      ),
      { numRuns: 80 },
    )
  })
})
