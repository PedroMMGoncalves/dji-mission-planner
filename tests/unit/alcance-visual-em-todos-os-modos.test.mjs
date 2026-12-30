/**
 * O alcance visual em todos os modos, com base e sem ela: o preflight avisa sempre que um
 * voo passa da distância VLOS, e só então. A conta é feita aqui outra vez, ponto a ponto da
 * rota de cada ficheiro, e não com as funções da aplicação. Os pontos de inspecção, que
 * saem num ficheiro seu, avisam ao lado do botão.
 */
import { afterEach, describe, expect, test, vi } from 'vitest'
import DICT, { translate } from '../../src/i18n.jsx'
import { preflightText } from '../../src/i18n/preflight.js'
import { inspectSight } from '../../src/mission/inspectSight.js'
import { preflightAction } from '../../src/mission/preflightActions.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { DEFAULT_FACE_CONFIG } from '../../src/utils/faceMode.js'
import { DEFAULT_ORBIT_CONFIG } from '../../src/utils/orbit.js'
import { em, rect } from '../lib/limiares.mjs'
import { rotasDoModo } from '../lib/rotas.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

vi.setConfig({ testTimeout: 120000 })

let s = null
afterEach(async () => {
  await s?.fechar()
  s = null
})

/** Distância (m) no círculo máximo. */
function dist([x1, y1], [x2, y2]) {
  const r = Math.PI / 180
  const h =
    Math.sin(((y2 - y1) * r) / 2) ** 2 +
    Math.cos(y1 * r) * Math.cos(y2 * r) * Math.sin(((x2 - x1) * r) / 2) ** 2
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h))
}
/** O raio do menor círculo com todos os pontos, a descer para o mais afastado. */
function raio(pts) {
  let c = [0, 1].map((k) => pts.reduce((n, p) => n + p[k], 0) / pts.length)
  let r = Infinity
  for (let k = 1; k <= 20000; k += 1) {
    let far = pts[0]
    for (const p of pts) if (dist(c, p) > dist(c, far)) far = p
    r = Math.min(r, dist(c, far))
    c = c.map((v, i) => v + (far[i] - v) / (k + 1))
  }
  return r
}

const MODOS = {
  corridor: [600, 780, 900, 3000],
  circular: [300, 520, 700, 900],
  face: [400, 780, 900, 2500],
  orbit: [200, 380, 450, 900],
}

/** O separador com uma missão de tamanho `d`, e as bases dadas (a primeira, a escolhida). */
async function abrir(modo, d, pontos, { corridor = {}, escolhida = 0 } = {}) {
  const bases = pontos.map(([x, y], i) => ({
    ...{ id: `b${i}`, label: 'AB'[i], point: em(x, y), radiusM: null },
  }))
  s = await abrirSessao({ useExtra: rotasDoModo(modo) })
  await s.abrir({
    app: 'dji-mission-planner',
    version: 2,
    ring: rect(0, 0, modo === 'circular' ? d : 300, 300),
    bases,
  })
  const takeoffBaseId = bases[escolhida]?.id ?? null
  await s.act(() => {
    const { face, orbit, corridor: c } = s.extra
    if (modo === 'face')
      face.setFaceConfig({
        ...{ ...DEFAULT_FACE_CONFIG, baseline: [em(0, 0), em(d, 0)], takeoffBaseId },
      })
    if (modo === 'orbit')
      orbit.setOrbitConfig({
        ...{ ...DEFAULT_ORBIT_CONFIG, poi: em(0, 0), radiusM: d, takeoffBaseId },
      })
    if (modo === 'corridor')
      c.setCorridorConfig((k) => ({ ...k, centreline: [em(0, 0), em(d, 0)], ...corridor }))
  })
  const { face, orbit, ops, circular, corridorOnTerrain } = s.extra
  const corridorPlan = corridorOnTerrain.corridorRoute
  const plan = {
    ...{ face: face.facePlan, orbit: orbit.orbitPlan },
    ...{ circular: circular.circularPlan, corridor: corridorPlan },
  }[modo]
  expect(plan?.error).toBeUndefined()
  expect(plan?.waypoints?.length).toBeGreaterThan(1)
  const { vlosM, zoneConfig } = s.hw
  const items = preflightFor(modo, {
    ...{ ...ops, vlosM, zoneRadiusM: zoneConfig.radiusM, batteryMin: 900, reservePct: 0 },
    ...{ facePlan: plan, orbitPlan: plan, circularPlan: plan, corridorPlan: plan, zones: {} },
    circularBlocks: circular.circularBlocks,
  })
  const blocks = modo === 'circular' ? circular.circularBlocks : null
  const flights = (modo === 'corridor' && plan.flights?.length
    ? plan.flights.map((f) => f.route)
    : blocks) ?? [plan]
  const vlos = items.filter((i) => /vlos/.test(i.code))
  return { items: vlos, flights: flights.map((f) => f.waypoints), bases, vlosM, zoneConfig }
}

const casos = Object.entries(MODOS).flatMap(([modo, ds]) => ds.map((d) => [modo, d]))

describe('sem base, cada voo do seu centro', () => {
  test.each(casos)('%s de %i m', async (modo, d) => {
    const r = await abrir(modo, d, [])
    const max = r.vlosM - r.zoneConfig.radiusM
    const pior = Math.max(...r.flights.map(raio))
    const fora = r.flights.filter((w) => raio(w) > max + 1).length
    // o ensaio não fica em cima do limite, onde as duas contas podiam discordar
    expect(Math.abs(pior - max)).toBeGreaterThan(3)
    expect(r.items.map((i) => [i.level, i.code])).toEqual(
      fora ? [['warn', `vlos-no-base-${modo}`]] : [],
    )
    if (!fora) return
    expect(r.items[0].params).toMatchObject({ n: fora, total: r.flights.length, vlos: r.vlosM })
    expect(Math.abs(r.items[0].params.m - pior)).toBeLessThan(3)
  })
})

describe('com base, do pior ponto da zona dela', () => {
  const comBase = casos.flatMap(([modo, d]) => [
    ...[[0, 0]].map((b) => [modo, d, b]),
    ...[[d / 2, 60]].map((b) => [modo, d, b]),
    // longe, onde a ida é que passa
    ...[[-1300, 0]].map((b) => [modo, d, b]),
  ])
  test.each(comBase)('%s de %i m, base em %j', async (modo, d, base) => {
    const r = await abrir(modo, d, [base])
    const m =
      Math.max(...r.flights.flat().map((p) => dist(r.bases[0].point, p))) + r.zoneConfig.radiusM
    expect(Math.abs(m - r.vlosM)).toBeGreaterThan(3)
    expect(r.items.map((i) => [i.level, i.code])).toEqual(
      m > r.vlosM ? [['warn', `route-vlos-${modo}`]] : [],
    )
    if (m > r.vlosM) expect(Math.abs(r.items[0].params.m - m)).toBeLessThan(3)
  })
})

describe('com bases marcadas e nenhuma escolhida, da mais próxima', () => {
  // a A fica sempre mais longe do que a B
  const semEscolha = ['face', 'orbit'].flatMap((modo) =>
    MODOS[modo].flatMap((d) => [
      [modo, d, [0, 40]],
      [modo, d, [-900, 0]],
    ]),
  )
  test.each(semEscolha)('%s de %i m, a mais próxima em %j', async (modo, d, perto) => {
    const r = await abrir(modo, d, [[-3000, 0], perto], { escolhida: null })
    const m =
      Math.max(...r.flights.flat().map((p) => dist(r.bases[1].point, p))) + r.zoneConfig.radiusM
    expect(Math.abs(m - r.vlosM)).toBeGreaterThan(3)
    expect(r.items.map((i) => [i.level, i.code])).toEqual(
      m > r.vlosM ? [['warn', `route-vlos-${modo}-near`]] : [],
    )
    // a ida e a volta não entram nos tempos: não se sabe de onde se descola
    expect(s.extra.ops[`${modo}RouteOps`]).toBeNull()
    if (!(m > r.vlosM)) return
    expect(r.items[0].params).toMatchObject({ base: 'B', vlos: r.vlosM })
    expect(Math.abs(r.items[0].params.m - m)).toBeLessThan(3)
  })
})

describe('o que o aviso diz', () => {
  const pt = (item) => preflightText((k, v) => translate('pt', k, v), item)
  test('cada modo com o seu remédio, e o botão leva onde ele está', () => {
    const p = { n: 2, total: 3, flight: 'C-2', m: 900, r: 400, vlos: 500, zone: 100, base: 'B' }
    for (const [code, remedio, card] of [
      ['vlos-no-base-corridor', /Reparta o corredor/, 'corredor-1'],
      ['vlos-no-base-circular', /Reparta a área/, 'circular-1'],
      ['vlos-no-base-face', /Divida a face/, 'fachada-1'],
      ['vlos-no-base-orbit', /Reduza o raio/, 'orbita-3'],
      ['route-vlos-corridor', /Mova a base.*reparta o corredor/, 'corredor-voos'],
      ['route-vlos-face', /Mova a base/, 'fachada-seguranca'],
      ['route-vlos-orbit', /Mova a base/, 'orbita-seguranca'],
      ['route-vlos-face-near', /base B, a mais próxima/, 'fachada-seguranca'],
      ['route-vlos-orbit-near', /base B, a mais próxima/, 'orbita-seguranca'],
    ]) {
      const missionMode = code.replace('-near', '').split('-').at(-1)
      for (const params of [p, { ...p, n: 1, total: 1 }]) {
        expect(pt({ code, params })).toMatch(remedio)
        expect(pt({ code, params })).not.toMatch(/[{}]|«Quadrícula»|ivida a área/)
      }
      expect(preflightAction({ code }, { missionMode })).toMatchObject({
        do: 'open',
        place: { card, mode: missionMode },
      })
    }
    // sem base, dividir por bateria não encurta um voo que cabe nela
    expect(pt({ code: 'vlos-no-base-corridor', params: p })).not.toMatch(/bateria/)
    // o circular não se divide em voos pela distância; a base muda-se no separador da área
    const circular = { code: 'route-vlos-circular', params: p }
    expect(pt(circular)).toMatch(/Mova a base ou reparta a área por vários projectos/)
    expect(preflightAction(circular, { missionMode: 'circular' })).toMatchObject({
      do: 'open',
      place: { card: 'bases', mode: 'area' },
    })
  })
})

describe('os pontos de inspecção', () => {
  const pontos = (d) => [em(0, 0), em(d / 2, 40), em(d, 0)]
  const aviso = (d, extra) => inspectSight(pontos(d), { base: null, worstM: null, ...extra })

  test('sem base, do centro deles; sem alcance conhecido nada se diz', () => {
    expect(aviso(780, { vlosM: 500, zoneRadiusM: 100 })).toBeNull()
    const longe = aviso(5000, { vlosM: 500, zoneRadiusM: 100 })
    expect(longe).toMatchObject({ key: 'cp.inspect.vlosNoBase', base: false })
    expect(longe.params).toMatchObject({ vlos: 500, zone: 100, r: 400 })
    expect(longe.params.m).toBeGreaterThan(2490)
    expect(aviso(5000, { vlosM: null })).toBeNull()
    expect(inspectSight([], { base: null, worstM: null, vlosM: 500 })).toBeNull()
  })

  test('com base, pela sessão: da mais próxima, do pior ponto da zona', async () => {
    for (const [x, fora] of [
      [-300, false],
      [-5000, true],
    ]) {
      const base = { id: 'a', label: 'A', point: em(x, 0), radiusM: 60 }
      const inspect = { inspectPoints: [em(0, 0), em(100, 0)].map((point) => ({ point })) }
      s = await abrirSessao({ useExtra: rotasDoModo('area', { inspect }) })
      await s.abrir({
        app: 'dji-mission-planner',
        version: 2,
        ring: rect(0, 0, 300, 300),
        bases: [base],
      })
      const { inspectVlos } = s.extra.ops
      expect(Boolean(inspectVlos)).toBe(fora)
      if (fora) {
        expect(inspectVlos).toMatchObject({ key: 'cp.inspect.vlos', base: true })
        expect(inspectVlos.params.base).toBe('A')
        expect(Math.abs(inspectVlos.params.m - 5160)).toBeLessThan(8)
        for (const lang of ['pt', 'en'])
          expect(translate(lang, inspectVlos.key, inspectVlos.params)).not.toMatch(/[{}]/)
      }
      await s.fechar()
      s = null
    }
    expect(DICT['cp.inspect.vlosNoBase']).toBeDefined()
  })
})
