/**
 * A proposta que liga os voos do magnetómetro, na aplicação inteira: procura-se com o aviso à
 * vista sem prender a lista, e o que se propõe não troca um problema por outro. Aplica-se
 * cada proposta e compara-se o preflight a sério, de antes e de depois, com o que o botão diz.
 */
import { act } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import DICT from '../../src/i18n/dict.preflight.js'
import { areaTrial } from '../../src/mission/areaTrial.js'
import { computeZones } from '../../src/mission/baseLayout.js'
import { LINK_WARNINGS, linkFlights, linkFlightsSteps } from '../../src/mission/linkFlights.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { usePreflightActions } from '../../src/hooks/usePreflightActions.js'
import { P, metros } from '../lib/medir-voos-fixos.mjs'
import { abrirModos } from '../lib/sessao-modos.mjs'

/** Uma faixa de 90 m de largo, inclinada 11° (a de ligar-voos.test.mjs). */
const fina = (k) =>
  [
    [0, 0],
    [1500 * k, 300 * k],
    [1480 * k, 300 * k + 90],
    [-20 * k, 90],
  ].map(P)
const chao = (extra = () => 0) => ({
  bbox: [-7.7, 39.9, -7.5, 40],
  resolutionM: 10,
  source: 'file',
  elevationAt: (lon, lat) => {
    const [x, y] = metros([lon, lat])
    return 300 + 0.02 * x + extra(x, y)
  },
})

let s
afterEach(async () => {
  vi.useRealTimers()
  await s?.fechar()
  s = null
})

const abrir = async (terrain, { ring, params, bases = [] }) => {
  s = await abrirModos({ terrain })
  await s.act(() => {
    s.hw.setDrone({ aircraftId: 'M400', payloadId: 'R3' })
    s.setTerrainFollow({ enabled: true, tolerance: 5 })
    s.areaParams.setParams((p) => ({
      ...{ ...p, altitude: 40, manualSpacing: 30, speed: 8, magCalibration: false },
      ...{ magControlEvery: 5, magOverlapLines: 1, ...params },
    }))
    s.geom.applyProjectGeometry({ ring, holes: [], cells: null, areaOrigin: 'draw' })
    s.geom.setSplitParam('mode', 'battery')
    s.basesState.setBases(bases)
  })
  await s.act(() => {})
}
const A = [{ id: 'a', label: 'A', point: P([300, -120]), radiusM: null }]
const conta = (itens, nivel) => {
  const n = {}
  for (const i of itens) if (i.level === nivel) n[i.code] = (n[i.code] ?? 0) + 1
  return n
}
/** Os códigos de um nível que o preflight da aplicação passou a ter a mais. */
const aMais = (nivel, antes, depois) => {
  const havia = conta(antes, nivel)
  return Object.entries(conta(depois, nivel))
    .filter(([code, n]) => n > (havia[code] ?? 0))
    .map(([code]) => code)
}
const nome = (code) => LINK_WARNINGS.find(([, re]) => re.test(code))?.[0]
/** Procura como a lista aberta: começa, e espera pelo que o botão passa a dizer. */
const procurar = async () => {
  await act(async () => {
    s.parar = s.links.search()
  })
  expect(s.links.found).toBeUndefined()
  for (let i = 0; i < 2000 && s.links.found === undefined; i++)
    await act(() => new Promise((r) => setTimeout(r, 2)))
  return s.links.found
}
/** O tempo de todos os voos, com as deslocações e as descolagens, como nas métricas. */
const tempo = () =>
  s.area.blocks.reduce((t, b) => {
    const base = s.area.baseLayout?.byBlock?.[b.id]?.transitS
    return t + b.timeS + (b.overheadS ?? 0) + (base ?? b.selfTransitS ?? b.transitS ?? 0)
  }, 0)
/** O projecto da sessão, como useFlightLinks o dá ao motor. */
const projecto = () => ({
  drone: s.hw.drone,
  ...{ payloadTuning: s.hw.payloadTuning, custom: s.hw.custom, params: s.areaParams.rawParams },
  ...{ ring: s.geom.ring, holes: s.geom.holes, bases: s.basesState.bases, split: s.geom.split },
  ...{ battery: { usefulMin: s.hw.batteryMin }, safety: s.safety },
  terrainFollow: s.terrainState.terrainFollow,
})
const contexto = (terrain) => ({
  ...{ zoneRadiusM: s.hw.zoneConfig.radiusM, vlosM: s.hw.vlosM, zones: s.area.zones, terrain },
})

// [escala, direcção, espaçamento, bases, os avisos que a proposta traz]
const CASOS = [
  [1, 45, 30, [], []],
  [1, 45, 50, A, []],
  [1, 90, 50, A, []],
  [1.6, 155, 30, [], ['lines']],
  [1.6, 155, 30, A, ['lines', 'sight']],
]
test.each(CASOS)(
  'faixa × %s a %s°, linhas a %s m: o que o botão diz é o que a aplicação passa a ter',
  async (k, angle, manualSpacing, bases, warns) => {
    await abrir(chao(), { ring: fina(k), params: { angle, manualSpacing }, bases })
    const antes = { itens: s.preflight, tempo: tempo() }
    expect(antes.itens.some((i) => i.code === 'mag-flights-unlinked-active')).toBe(true)
    const p = await procurar()
    await s.act(() => s.links.apply(p.patch))
    await s.act(() => {})
    expect(s.preflight.filter((i) => /unlinked/.test(i.code))).toEqual([])
    expect(aMais('block', antes.itens, s.preflight)).toEqual([])
    expect([...new Set(aMais('warn', antes.itens, s.preflight).map(nome))].sort()).toEqual(warns)
    expect([...p.warns].sort()).toEqual(warns)
    expect(s.area.blocks.length).toBe(p.flights)
    expect(Math.abs((tempo() / antes.tempo - 1) * 100 - p.timePct)).toBeLessThanOrEqual(1)
  },
)

test('o plano que se experimenta dá os itens que a aplicação dá', async () => {
  // as verificações que a rota não muda ficam de fora da conta (areaTrial.js)
  const fixos = /^(unverified|wpml-|pair-|payload-|custom-|blur|overlap-|shutter|speed-)/
  for (const [k, angle, manualSpacing, bases] of CASOS) {
    const terrain = chao((x, y) => 60 * Math.exp(-(((x - 250) / 25) ** 2 + ((y + 60) / 25) ** 2)))
    await abrir(terrain, { ring: fina(k), params: { angle, manualSpacing }, bases })
    const m = planMissionFromProject(projecto(), contexto(terrain))
    const terrainFollow = { enabled: true, tolerance: 5 }
    const { items, flownS } = areaTrial(m, {
      ...{ ...contexto(terrain), bases, safety: s.safety, terrainFollow },
      zones: computeZones(bases, {
        elevationAt: terrain.elevationAt,
        ...{ radiusM: s.hw.zoneConfig.radiusM, maxReliefM: s.hw.zoneConfig.maxReliefM },
      }),
    })
    const vistos = (l) => l.filter((i) => i.level !== 'info' && !fixos.test(i.code))
    // (as bacias de visão calculam-se à parte)
    const sem = (l) => vistos(l).filter((i) => !/^block-(viewshed|radio)$/.test(i.code))
    expect(sem(items())).toEqual(sem(s.preflight))
    expect(flownS).toBeCloseTo(tempo(), 3)
    await s.fechar()
    s = null
  }
})

test('uma mudança que põe a ida contra o relevo não se propõe', async () => {
  const [k, angle, manualSpacing] = [1, 45, 50]
  const caso = { ring: fina(k), params: { angle, manualSpacing }, bases: A }
  await abrir(chao(), caso)
  const livre = linkFlights(projecto(), contexto(chao()))
  expect(livre).not.toBeNull()
  const novo = planMissionFromProject(
    { ...projecto(), params: { ...projecto().params, ...livre.patch } },
    contexto(chao()),
  )
  const [bx, by] = metros(A[0].point)
  // um cabeço a meio da ida de cada voo novo, mais alto do que ela e mais baixo do que o regresso
  let vistos = 0
  for (const b of novo.terrainResult.blocks3) {
    const [x, y] = metros(b.waypoints[0])
    const [cx, cy] = [(x + bx) / 2, (y + by) / 2]
    const cabeco = chao((px, py) => 70 * Math.exp(-(((px - cx) ** 2 + (py - cy) ** 2) / 200)))
    await s.fechar()
    await abrir(cabeco, caso)
    if (s.preflight.some((i) => i.level === 'block')) continue
    const r = linkFlights(projecto(), contexto(cabeco))
    const antes = s.preflight
    await s.act(() => s.links.apply(livre.patch))
    await s.act(() => {})
    if (!aMais('block', antes, s.preflight).includes('transit-collision')) continue
    vistos += 1
    expect(r?.patch).not.toEqual(livre.patch)
  }
  expect(vistos).toBeGreaterThan(0)
})

// (sem nenhum hook dentro: chama-se como função)
const accoesDe = usePreflightActions
test('a lista abre logo: o botão diz que se procura, e só depois o que faz', async () => {
  await abrir(chao(), { ring: fina(1.6), params: { angle: 155, manualSpacing: 30 } })
  const t = (key, vars = {}) =>
    (DICT[key]?.pt ?? key).replace(/\{(\w+)\}/g, (_, v) => String(vars[v]))
  const botoes = () =>
    accoesDe(
      /** @type {any} */ ({
        ...{ t, missionMode: 'area', terrainState: s.terrainState, geom: s.geom },
        ...{ links: s.links, spacing: { wanted: null }, proposal: {} },
      }),
    )({ code: 'mag-flights-unlinked-active' })
  const [b] = botoes()
  expect(b).toMatchObject({ label: 'A procurar o que liga os voos…', busy: true })
  expect(b.onClick).toBeUndefined()
  const p = await procurar()
  const [pronto] = botoes()
  expect(pronto.busy).toBeUndefined()
  expect(p.warns).toEqual(['lines'])
  expect(pronto.label).toBe(
    'Direcção das linhas a 79° (sem mais tempo de voo; com aviso: poucas linhas)',
  )
})

test('a procura devolve a vez entre planos, e pára quando a lista se fecha', async () => {
  await abrir(chao(), { ring: fina(1), params: { angle: 45, manualSpacing: 50 }, bases: A })
  const steps = linkFlightsSteps(projecto(), contexto(chao()))
  let n = 0
  while (!steps.next().done) n += 1
  expect(n).toBeGreaterThan(5)
  vi.useFakeTimers()
  const parar = s.links.search()
  expect(vi.getTimerCount()).toBe(1)
  parar()
  expect(vi.getTimerCount()).toBe(0)
})

test('cada aviso que uma proposta pode trazer tem nome no botão', () => {
  for (const [n] of LINK_WARNINGS)
    for (const l of ['pt', 'en']) expect(DICT[`preflight.act.linkWarn.${n}`]?.[l], n).toBeTruthy()
})
