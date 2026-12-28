/**
 * Um plano de milhares de voos pergunta-se antes de se calcular (src/mission/planSize.js):
 * 2000 ha com linhas a 5 m deixavam a página parada 18 s, sem uma palavra.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { denseHold, isDense, planSize, roughly } from '../../src/mission/planSize.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { normalizeProject } from '../../src/mission/project.js'

const em = (x, y) => [-8.2 + x / 87700, 38 + y / 111000]
const projecto = (lado, espaco, mais = {}) => ({
  version: 2,
  missionName: 'denso',
  drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
  battery: { batteryId: null, usefulMin: 25 },
  params: {
    ...DEFAULT_PARAMS,
    altitude: 40,
    speed: 8,
    manualSpacing: espaco,
    spacingMode: 'manual',
  },
  split: { ...DEFAULT_SPLIT, mode: 'blocks' },
  ring: [em(0, 0), em(lado, 0), em(lado, lado), em(0, lado)],
  areaOrigin: 'draw',
  bases: [],
  ...mais,
})

let sessao = null
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})

describe('a estimativa, sem calcular', () => {
  const estima = (split, options, areaM2 = 4e6) =>
    planSize({
      areaM2,
      options: /** @type {any} */ ({ spacingM: 20, speed: 8, ...options }),
      split,
      usefulS: 1500,
      stripM: null,
      maxSideM: 1000,
    })

  test('cada divisão', () => {
    expect(estima({ mode: 'none' })).toEqual({ flights: 1, lines: 100, km: 200 })
    expect(estima({ mode: 'tiles', tileSize: 200 }).flights).toBe(100)
    expect(estima({ mode: 'area', maxAreaHa: 100 }).flights).toBe(4)
    expect(estima({ mode: 'lines' }).flights).toBeGreaterThan(10)
    expect(estima({ mode: 'battery' }).flights).toBeGreaterThan(10)
    // sem tempo útil quase nenhum, um voo por linha
    const o = { areaM2: 4e6, options: /** @type {any} */ ({ spacingM: 20, speed: 8 }), usefulS: 5 }
    expect(planSize({ ...o, split: { mode: 'lines' }, stripM: null, maxSideM: 1000 }).flights).toBe(
      100,
    )
  })
  test('a dupla grelha, o nadir e as linhas de controlo contam', () => {
    const { lines } = estima({ mode: 'none' })
    expect(estima({ mode: 'none' }, { crosshatch: true }).lines).toBe(2 * lines)
    expect(estima({ mode: 'none' }, { crosshatch: true, includeNadir: true }).lines).toBe(3 * lines)
    expect(estima({ mode: 'none' }, { tieLine: true }).lines).toBe(lines + 1)
    expect(estima({ mode: 'none' }, { tieLine: true, tieEveryM: 200 }).lines).toBe(lines + 11)
  })
  test('a viagem até à base gasta bateria: mais voos quanto mais longe', () => {
    const o = {
      areaM2: 4e6,
      options: /** @type {any} */ ({ spacingM: 20, speed: 8 }),
      split: { mode: 'blocks' },
      usefulS: 1500,
      stripM: 500,
      maxSideM: 1000,
    }
    const perto = planSize(o)
    const longe = planSize({ ...o, transitS: [300, 900] })
    expect(longe.flights).toBeGreaterThan(perto.flights * 1.4)
    const p = projecto(3500, 10)
    const base = { id: 'a', label: 'A', point: em(500, 300), radiusM: null }
    const voos = (bases) => {
      const n = normalizeProject({ ...p, bases })
      return denseHold({
        ring: n.ring,
        holes: [[em(10, 10), em(110, 10), em(110, 110)]],
        options: /** @type {any} */ ({ plan: { spacingM: 5, speed: 8 } }),
        split: n.split,
        usefulS: 1500,
        stripM: 200,
        maxSideM: 1000,
        bases: n.bases,
      }).size.flights
    }
    expect(voos([base])).toBeGreaterThan(voos([]) * 1.3)
  })
  test('sem área não há nada a perguntar; até ao confirmado, também não', () => {
    const o = (ring, mais = {}) => ({
      ring,
      holes: null,
      options: /** @type {any} */ ({ plan: { spacingM: 1, speed: 0 } }),
      split: { mode: 'lines' },
      usefulS: 1500,
      stripM: null,
      maxSideM: 1000,
      ...mais,
    })
    const grande = [em(0, 0), em(9000, 0), em(9000, 9000), em(0, 9000)]
    expect(denseHold(o(null))).toBeNull()
    expect(denseHold(o([em(0, 0), em(9, 9)]))).toBeNull()
    expect(denseHold(o([em(0, 0), em(9, 9), em(0, 0)]))).toBeNull()
    const { size } = denseHold(o(grande))
    expect(denseHold(o(grande, { upTo: size }))).toBeNull()
    expect(denseHold(o(grande, { upTo: { ...size, flights: 1 } }))).not.toBeNull()
    expect(denseHold(o(grande, { upTo: { ...size, lines: 1 } }))).not.toBeNull()
    // com a base, uma velocidade ilegível não divide por zero
    const bases = [{ point: em(0, 0) }]
    expect(denseHold(o(grande, { bases, split: { mode: 'blocks' } }))).not.toBeNull()
  })
  test('por alto, com dois algarismos', () => {
    expect([7, 95, 2148, 44035].map(roughly)).toEqual(['7', '95', '2\u202f100', '44\u202f000'])
  })
  test.each([
    [2000, 25],
    [2000, 10],
  ])(
    'a menos de metade ou dobro dos voos que saem (%i m de lado, linhas a %i m)',
    (lado, espaco) => {
      const m = planMissionFromProject(normalizeProject(projecto(lado, espaco)), {
        vlosM: 1000,
        zoneRadiusM: 30,
      })
      const e = planSize({
        areaM2: lado * lado,
        options: m.options.plan,
        split: m.split,
        usefulS: 1500 - m.options.overheadS,
        stripM: m.blockLengthM,
        maxSideM: 1000,
      })
      expect(e.flights / m.blocks.length).toBeGreaterThan(0.5)
      expect(e.flights / m.blocks.length).toBeLessThan(2)
      expect(isDense(e)).toBe(false)
    },
  )
})

describe('no painel', () => {
  test('não se calcula nada até se confirmar, e a missão de sempre não pergunta', async () => {
    sessao = await abrirSessao()
    await sessao.abrir(projecto(1000, 25))
    expect(sessao.geom.dense).toBeNull()
    expect(sessao.area.blocks.length).toBeGreaterThan(5)

    // 15 km de lado com linhas a 50 m: mais de mil voos
    const t0 = performance.now()
    await sessao.abrir(projecto(15000, 50))
    expect(performance.now() - t0).toBeLessThan(2000)
    expect(sessao.geom.dense.size.flights).toBeGreaterThan(400)
    expect(sessao.area.plan).toMatchObject({ error: 'dense-plan' })
    expect(sessao.area.blocks).toBeNull()
    const [item] = preflightArea({ plan: sessao.area.plan })
    expect(item).toMatchObject({ level: 'block', code: 'dense-plan' })

    // confirmado um plano, os até esse tamanho já não perguntam
    await sessao.abrir(projecto(1000, 25))
    await sessao.act(() => sessao.geom.acceptDense({ flights: 9000, lines: 99999, km: 1 }))
    await sessao.abrir(projecto(5000, 16))
    expect(sessao.geom.dense).toBeNull()
    expect(sessao.area.blocks.length).toBeGreaterThan(300)
  }, 60000)

  test('a conta dos voos feitos que se perdem também não o calcula', () => {
    const n = normalizeProject(projecto(15000, 50))
    const m = planMissionFromProject(n, { denseUpTo: null })
    expect(m.blocks).toBeNull()
  })

  test('com quadrados a mais, quem recusa é a divisão', () => {
    const split = { ...DEFAULT_SPLIT, mode: 'tiles', tileSize: 50 }
    const m = planMissionFromProject(normalizeProject(projecto(5000, 25, { split })), {
      denseUpTo: null,
    })
    expect(m.mosaic.error).toBe('too-many-cells')
  })
})
