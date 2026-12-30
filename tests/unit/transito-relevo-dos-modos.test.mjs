/**
 * A ida e o regresso contra o relevo em todos os modos: cada ficheiro que se exporta com a sua
 * base, a sua cota de referência e a sua altura de regresso. Na face e na órbita não se
 * verificava nada, e no corredor e no circular media-se a rota toda de uma só base: uma
 * cumeada entre a base e a rota passava sem uma palavra.
 */
import { afterEach, describe, expect, test } from 'vitest'
import DICT from '../../src/i18n/dict.preflight.js'
import CP from '../../src/i18n/dict.controlPanel.js'
import { inspectRelief } from '../../src/mission/inspectRelief.js'
import { modeFiles, orbitLevelLegs } from '../../src/mission/modeLegs.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { worstTransit } from '../../src/mission/transitLegs.js'
import { generateOrbitPlan } from '../../src/utils/orbit.js'
import { abrirModos } from '../lib/sessao-modos.mjs'

const O = [-8.2, 38]
const em = (x, y) => [O[0] + x / 87800, O[1] + y / 111000]
const xy = (lon, lat) => [(lon - O[0]) * 87800, (lat - O[1]) * 111000]
const RING = [em(0, 0), em(260, 0), em(260, 220), em(0, 220)]
const base = (label, x, y) => ({ id: label, label, point: em(x, y), radiusM: null })
/** Uma cumeada de `h` metros ao longo de x, com o eixo em `y0`, entre `x0` e `x1`. */
const cumeada = (h, y0 = -140, [x0, x1] = [-Infinity, Infinity], largura = 30) => ({
  bbox: [O[0] - 0.05, O[1] - 0.05, O[0] + 0.05, O[1] + 0.05],
  resolutionM: 10,
  elevationAt: (lon, lat) => {
    const [x, y] = xy(lon, lat)
    return 200 + (x >= x0 && x <= x1 ? h * Math.exp(-(((y - y0) / largura) ** 2)) : 0)
  },
})

let s
afterEach(async () => {
  await s?.fechar()
  s = null
})

const PREPARA = {
  corridor: (a) =>
    a.corridor.setCorridorConfig((c) => ({
      ...{ ...c, centreline: [em(0, 60), em(400, 60)], ownParams: true, altitude: 40 },
    })),
  circular: (a) =>
    a.circular.setCircularConfig((c) => ({ ...c, enabled: true, ownParams: true, altitude: 40 })),
  face: (a) =>
    a.face.setFaceConfig((c) => ({
      ...{ ...c, baseline: [em(0, 60), em(160, 60)], heightM: 20, takeoffBaseId: 'A' },
    })),
  orbit: (a) =>
    a.orbit.setOrbitConfig((c) => ({
      ...{ ...c, poi: em(100, 60), radiusM: 40, levelCount: 2, levelStartM: 30 },
      ...{ levelStepM: 10, takeoffBaseId: 'A' },
    })),
}
async function abrir(modo, terrain, { bases = [base('A', 100, -260)], mais = () => {} } = {}) {
  s = await abrirModos({ terrain })
  await s.act(() => {
    s.hw.setDrone({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' })
    s.areaParams.setParams((p) => ({ ...p, altitude: 40 }))
    s.geom.applyProjectGeometry({ ring: RING, holes: [], cells: null, areaOrigin: 'draw' })
    s.basesState.setBases(bases)
    PREPARA[modo](s)
    mais(s)
  })
  await s.act(() => s.abrirModo(modo))
  const { transitClearanceInfo, returnClearanceInfo, levelTransit, rthInfo } = s.safetyChecks
  return preflightFor(modo, {
    zones: {},
    [`${modo}Plan`]: { waypoints: [em(0, 0)], stats: { flightTimeS: 60 } },
    ...{ transitClearanceInfo, returnClearanceInfo, levelTransit },
    rthHeightM: rthInfo?.maxM ?? null,
    terrainRoute: { covered: true, status: 'ready' },
  }).filter((i) => /^(transit|return|orbit-levels)-/.test(i.code))
}

describe.each(Object.keys(PREPARA))('a ida e o regresso no modo %s', (modo) => {
  test('uma cumeada mais alta do que a ida bloqueia, com o que falta', async () => {
    const [i] = await abrir(modo, cumeada(70))
    expect(i).toMatchObject({ level: 'block', code: 'transit-collision', params: { rth: 100 } })
    // o 1.º waypoint fica a 30 ou 40 m; a cumeada tem 70 (o circular começa noutra altura)
    expect(i.params.m).toBeCloseTo(70 - i.params.h, 0)
  })
  test('a passar a menos de 15 m, avisa', async () => {
    const items = await abrir(modo, cumeada(20))
    expect(items.filter((i) => i.level === 'block')).toEqual([])
    const h = s.safetyChecks.transitClearanceInfo.outHeightM
    await s.fechar()
    const perto = await abrir(modo, cumeada(h - 8))
    expect(perto).toMatchObject([{ level: 'warn', code: 'transit-low' }])
    expect(perto[0].params.m).toBeCloseTo(8, 0)
  })
  test('sem nada no caminho não diz nada', async () => {
    expect(await abrir(modo, cumeada(0))).toEqual([])
  })
  test('um regresso a direito que dá no relevo avisa', async () => {
    const items = await abrir(modo, cumeada(110), {
      mais: (a) => a.setSafety((x) => ({ ...x, takeOffSecurityHeightM: 130 })),
    })
    expect(items[0]).toMatchObject({
      level: 'block',
      code: 'transit-collision',
      params: { h: 100 },
    })
  })
  test('falta relevo no caminho: bloqueia', async () => {
    const t = cumeada(0)
    const buraco = (lon, lat) => {
      const [, y] = xy(lon, lat)
      return y > -110 && y < -60 ? null : t.elevationAt(lon, lat)
    }
    const items = await abrir(modo, { ...t, elevationAt: buraco })
    expect(items).toContainEqual(expect.objectContaining({ level: 'block', code: 'transit-holes' }))
  })
})

describe('cada ficheiro com o que é seu', () => {
  test('no corredor em vários voos, cada um da base mais próxima e na cota dela', async () => {
    // a base B está num planalto 60 m acima: da cota comum, a ida de lá parecia enterrada
    const terrain = {
      ...cumeada(0),
      elevationAt: (lon) => 200 + 60 / (1 + Math.exp(-(xy(lon, O[1])[0] - 1000) / 40)),
    }
    const items = await abrir('corridor', terrain, {
      bases: [base('A', 300, -60), base('B', 1700, -60)],
      mais: (a) => {
        a.hw.setUsefulMin(4)
        a.corridor.setCorridorConfig((c) => ({
          ...{ ...c, centreline: [em(0, 60), em(2000, 60)], split: 'battery' },
        }))
      },
    })
    const flights = s.safetyChecks.rthInfo.byFlight
    expect(flights.length).toBeGreaterThan(1)
    // a altura de regresso é a que cada ficheiro escreve
    expect(flights.map((f) => f.rthM)).toEqual(s.modeFlown.rthInfo.byFlight.map((f) => f.rthM))
    expect(items.filter((i) => i.level === 'block')).toEqual([])
  })
  test('no circular em vários ficheiros, o voo que colide é o que se diz', () => {
    const wps = (x) => [
      [...em(x, 100), 40],
      [...em(x + 50, 100), 40],
    ]
    const files = modeFiles('circular', {
      view3d: { waypoints: [...wps(0), ...wps(400)], refElev: 200 },
      circularBlocks: [{ waypoints: wps(0) }, { waypoints: wps(400) }],
      circularBase: base('A', 0, -260),
      circularAltitudeM: 40,
    })
    expect(files.map((f) => f.flight)).toEqual(['1', '2'])
    // a cumeada só está no caminho do segundo ficheiro
    const { elevationAt } = cumeada(70, -140, [100, 300])
    expect(worstTransit(files, { elevationAt })).toMatchObject({ flight: '2' })
    expect(worstTransit(files, { elevationAt }).minM).toBeCloseTo(-30, 0)
  })
  test('com a descolagem no chão do alvo não se sabe de onde se vem: não se verifica', async () => {
    const items = await abrir('orbit', cumeada(70), {
      mais: (a) => a.orbit.setOrbitConfig((c) => ({ ...c, takeoffBaseId: null })),
    })
    expect(items).toEqual([])
  })
})

describe('órbita com um KMZ por nível', () => {
  const plan = generateOrbitPlan(em(100, 60), {
    sensor: null,
    radiusM: 40,
    levels: { count: 2, startM: 30, stepM: 10 },
    startBearingDeg: 180,
  })
  const takeoff = { mode: 'base', base: base('A', 100, -260), dh: 0, refElev: 200 }
  test('cada nível tem a sua volta, do ponto em que acaba', () => {
    const legs = orbitLevelLegs(plan, takeoff)
    expect(legs.map((l) => l.flight)).toEqual(['1', '2'])
    // um mastro acima do RTH na volta do nível 1, que acaba um ponto antes de fechar
    const fim = xy(...legs[0].waypoints.at(-1))
    const mastro = [(fim[0] + 100) / 2, (fim[1] - 260) / 2]
    const elevationAt = (lon, lat) => {
      const [x, y] = xy(lon, lat)
      return Math.hypot(x - mastro[0], y - mastro[1]) < 3 ? 330 : 200
    }
    const levelTransit = worstTransit(legs, { elevationAt, stepM: 1 })
    expect(levelTransit).toMatchObject({ flight: '1', at: { leg: 'back' } })
    const inteira = modeFiles('orbit', {
      view3d: { waypoints: plan.waypoints, refElev: 200 },
      ...{ plan, takeoff },
    })
    const transitClearanceInfo = worstTransit(inteira, { elevationAt, stepM: 1 })
    expect(transitClearanceInfo.minM).toBeGreaterThan(15)
    const items = preflightFor('orbit', { orbitPlan: plan, transitClearanceInfo, levelTransit })
    // só impede essa exportação: a órbita inteira passa
    expect(items.filter((i) => i.level === 'block' && !/^terrain/.test(i.code))).toEqual([])
    expect(items).toContainEqual({
      ...{ level: 'warn', code: 'orbit-levels-collision' },
      params: { level: '1', m: 30, h: 100 },
    })
    expect(DICT['preflight.orbit-levels-collision'].pt).toContain('{level}')
  })
  test('em vídeo, com um nível ou sem base não há ficheiros por nível a verificar', () => {
    expect(
      orbitLevelLegs({ ...plan, stats: { ...plan.stats, capture: 'video' } }, takeoff),
    ).toEqual([])
    expect(orbitLevelLegs(plan, { mode: 'target', base: null })).toEqual([])
  })
})

describe('pontos de inspecção', () => {
  const ponto = (label, x, y, heightM = 40) => ({ label, point: em(x, y), heightM })
  const A = base('A', 0, -260)
  const ve = (pts, terrain, o = {}) =>
    inspectRelief(pts, { base: A, ...terrain, zoneConfig: null, altitudeM: 40, ...o })
  const codes = (issues) => issues.map((i) => `${i.level} ${i.key.replace('cp.inspect.', '')}`)

  test('a ida, o regresso e as pernas entre pontos', () => {
    const pts = [ponto('P1', 0, 0), ponto('P2', 0, 100)]
    expect(ve(pts, cumeada(0))).toEqual([])
    const ida = ve(pts, cumeada(70))
    expect(codes(ida)).toEqual(['block outCollision'])
    expect(ida[0]).toMatchObject({
      place: 'bases',
      params: { base: 'A', h: 40, m: expect.closeTo(30, 0) },
    })
    expect(codes(ve(pts, cumeada(30)))).toEqual(['warn outLow'])
    // entre os dois pontos: resolve-se na própria lista
    const meio = ve(pts, cumeada(70, 50, undefined, 12))
    expect(codes(meio)).toEqual(['block collision'])
    expect(meio[0]).toMatchObject({
      place: null,
      params: { a: 'P1', b: 'P2', m: expect.closeTo(30, -1) },
    })
    // o regresso à altura de RTH
    const volta = ve(pts, cumeada(120), { safety: { takeOffSecurityHeightM: 140 } })
    expect(codes(volta)).toEqual(['block backCollision'])
    expect(volta[0]).toMatchObject({
      place: 'safety',
      params: { h: 100, m: expect.closeTo(20, 0) },
    })
    expect(
      ve(pts, cumeada(120), { safety: { takeOffSecurityHeightM: 140, rthHeightM: 140 } }),
    ).toEqual([])
  })
  test('um regresso a meio, de um ponto que não é o último, avisa', () => {
    // só no caminho do ponto do meio
    const pts = [ponto('P1', 0, 0), ponto('P2', 300, 0), ponto('P3', 0, 60)]
    const monte = cumeada(120, -140, [100, 180])
    expect(codes(ve(pts, monte))).toEqual(['warn returnCollision'])
  })
  test('faltar relevo entre a base e os pontos bloqueia; sem base, só as pernas', () => {
    const pts = [ponto('P1', 0, 0), ponto('P2', 0, 100)]
    const t = cumeada(0)
    const buraco = (y0, y1) => ({
      elevationAt: (lon, lat) => {
        const [, y] = xy(lon, lat)
        return y > y0 && y < y1 ? null : t.elevationAt(lon, lat)
      },
    })
    expect(codes(ve(pts, buraco(-150, -100)))).toEqual(['block transitHoles'])
    expect(codes(ve(pts, buraco(30, 60)))).toContain('block holes')
    expect(ve(pts, cumeada(70), { base: null })).toEqual([])
    expect(codes(ve(pts, cumeada(70, 50, undefined, 12), { base: null }))).toEqual([
      'block collision',
    ])
  })
  test('cada aviso tem texto nas duas línguas', () => {
    for (const k of ['holes', 'collision', 'low', 'transitHoles', 'outCollision', 'outLow'])
      for (const l of ['pt', 'en']) expect(CP[`cp.inspect.${k}`][l]).toBeTruthy()
    for (const k of ['backCollision', 'backLow', 'returnCollision', 'returnLow'])
      for (const l of ['pt', 'en']) expect(CP[`cp.inspect.${k}`][l]).toBeTruthy()
  })
})
