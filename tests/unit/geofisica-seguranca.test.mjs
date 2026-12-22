/**
 * Segurança das missões geofísicas (#138, #139, #143): a rota verificada é a
 * exportada, com ou sem bases; o que antes passava calado no preflight; e as
 * zonas a não sobrevoar com a margem da área.
 */
import { describe, expect, it } from 'vitest'
import { activeRoute } from '../../src/mission/activeRoute.js'
import { returnClearance, terrainHolesAlong } from '../../src/mission/clearance.js'
import { worstReturn, worstTransit } from '../../src/mission/transitLegs.js'
import { routeCrossings, routeTooClose, noFlyZones } from '../../src/mission/noFly.js'
import { enclosingRadiusM, preflightArea } from '../../src/mission/preflight.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { planTerrainFollow } from '../../src/mission/terrainFollow.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const kx = metersPerDegLon(38)
const P = (x, y, h) => [-8 + x / kx, 38 + y / M_PER_DEG_LAT, ...(h == null ? [] : [h])]
const X = (lon) => (lon + 8) * kx
const Y = (lat) => (lat - 38) * M_PER_DEG_LAT
const rect = (x0, y0, x1, y1) => [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]
const R3 = { aircraftId: 'M300RTK', payloadId: 'R3' }
const mission = (ring, extra = {}) =>
  planMissionFromProject({
    drone: R3,
    ring,
    holes: extra.holes ?? [],
    params: { altitude: 50, manualSpacing: 50, speed: 10, angle: 90, ...(extra.params ?? {}) },
    battery: { usefulMin: 30 },
    split: { mode: 'lines', ...(extra.split ?? {}) },
  })
const codes = (items) => items.map((i) => `${i.level}:${i.code}`)

describe('#138: a rota verificada é a dos voos, também sem bases', () => {
  const m = mission(rect(0, 0, 2000, 1500), { params: { magReferenceLine: true } })
  const terrain = { elevationAt: () => 100, resolutionM: 10 }
  const terrainResult = planTerrainFollow(terrain, m.planOk, {
    blocks: m.blocks,
    refElev: 100,
    agl: 50,
    toleranceM: 5,
  })
  it('os waypoints verificados são os dos KMZ, com os cortes entre voos', () => {
    const v = activeRoute({
      missionMode: 'area',
      planOk: m.planOk,
      terrainResult,
      blocks: m.blocks,
      altitude: 50,
    })
    expect(m.blocks.length).toBeGreaterThan(1)
    const exported = terrainResult.blocks3.flatMap((b) => b.waypoints)
    expect(v.waypoints).toEqual(exported.map((w) => [w[0], w[1], w[2]]))
    expect(v.breaks).toHaveLength(m.blocks.length - 1)
    expect(v.refElev).toBe(terrainResult.refElev)
  })
  it('sem seguimento de terreno, a cota de referência é a da área', () => {
    const v = activeRoute({
      missionMode: 'area',
      planOk: m.planOk,
      reference: { elev: 80, source: 'area-min' },
      blocks: m.blocks,
      altitude: 50,
    })
    expect(v.refElev).toBe(80)
    expect(v.refSource).toBe('area-min')
    expect(v.waypoints).toHaveLength(m.blocks.flatMap((b) => b.waypoints).length)
  })
})

describe('#139: buracos do relevo e regresso à base', () => {
  it('um buraco de 30 m na rota não passa entre duas amostras', () => {
    const elevationAt = (lon) => (Math.abs(X(lon) - 515) < 15 ? null : 100)
    const r = terrainHolesAlong([P(0, 0, 50), P(1000, 0, 50)], { elevationAt })
    expect(r.noData).toBeGreaterThan(0)
  })
  const legs = [
    { flight: 'A-1', basePoint: P(-400, 0), refElev: 100, waypoints: [P(0, 0, 60), P(500, 0, 60)] },
    { flight: 'A-2', basePoint: P(400, 900), refElev: 100, waypoints: [P(0, 900, 60)] },
  ]
  it('os buracos do trânsito somam-se em todos os voos', () => {
    const elevationAt = (lon, lat) => (Y(lat) > 800 && X(lon) > 100 ? null : 100)
    const r = worstTransit(legs, { elevationAt })
    expect(r.noData).toBeGreaterThan(0)
    expect(r.noDataFlight).toBe('A-2')
    expect(r.flight).toBe('A-1')
  })
  it('um monte entre a rota e a base só se vê do meio do voo', () => {
    // a rota sobe para norte e acaba em frente à base; o monte está a sul
    const route = [P(400, -600, 40), P(400, 0, 40), P(0, 500, 40)]
    const elevationAt = (lon, lat) =>
      X(lon) > 0 && X(lon) < 100 && Y(lat) > -100 && Y(lat) < 100 ? 210 : 100
    const leg = { flight: 'A-1', basePoint: P(-300, 100), refElev: 100, waypoints: route }
    const end = worstTransit([leg], { elevationAt, rthHeightOf: () => 100 })
    const mid = worstReturn([leg], { elevationAt, rthHeightOf: () => 100 })
    expect(mid.minM).toBeCloseTo(-10, 0)
    expect(mid.needM).toBeCloseTo(110, 0)
    expect(end.at.leg === 'back' ? end.minM : 100).toBeGreaterThan(0)
  })
  it('sem base, sem rota ou sem relevo não há regresso a medir', () => {
    const o = { elevationAt: () => 0, refElev: 0, rthHeightM: 100 }
    expect(returnClearance(null, [P(0, 0, 1)], o)).toBeNull()
    expect(returnClearance(P(0, 0), [], o)).toBeNull()
    expect(returnClearance(P(0, 0), [P(0, 0, 1)], { ...o, elevationAt: null })).toBeNull()
    // só relevo em falta: não há folga a dizer, mas há buracos (#152)
    const blind = returnClearance(P(0, 0), [P(900, 0, 1)], { ...o, elevationAt: () => null })
    expect(blind.minM).toBeNull()
    expect(blind.noData).toBeGreaterThan(0)
  })
})

describe('#139: o preflight diz o que antes calava', () => {
  const m = mission(rect(0, 0, 600, 400), { split: { mode: 'none' } })
  const mag = {
    overshootM: 20,
    speed: 10,
    cutS: 2,
    lineChangeS: 41,
    overheadMin: 3.5,
    shortLines: 0,
    altitudeM: 50,
    spacingM: 50,
    controlEvery: 8,
    flights: 1,
  }
  const c = (extra) => ({
    plan: m.planOk,
    terrainFollow: { enabled: true, tolerance: 5 },
    terrainCovers: true,
    terrainResult: { waypoints: m.planOk.waypoints },
    terrainRoute: { covered: true, status: 'ready', source: 'file' },
    vlosM: 1000,
    speed: 10,
    magnetometer: mag,
    ...extra,
  })
  it('relevo em falta no trânsito bloqueia; com a base fora do relevo, avisa', () => {
    const t = { minM: null, at: null, noData: 7, noDataFlight: 'A-2' }
    expect(codes(preflightArea(c({ transitClearance: t })))).toContain('block:transit-holes')
    const outside = c({ transitClearance: t, reference: { baseOutside: true, source: 'x' } })
    expect(codes(preflightArea(outside))).toContain('warn:transit-holes')
  })
  it('regresso a meio do voo: aviso com a altura que resolve, sem repetir o do fim', () => {
    const r = { minM: -10, needM: 110, rthM: 100, flight: 'A-1', at: { lon: -8, lat: 38 } }
    const it1 = preflightArea(c({ returnClearance: r })).find((i) => i.code === 'return-collision')
    expect(it1.params.need).toBe(125)
    expect(codes(preflightArea(c({ returnClearance: { ...r, minM: 5 } })))).toContain(
      'warn:return-low',
    )
    const back = { minM: -10, at: { leg: 'back' }, noData: 0, outHeightM: 50, backHeightM: 100 }
    expect(codes(preflightArea(c({ returnClearance: r, transitClearance: back })))).not.toContain(
      'warn:return-collision',
    )
  })
  it('relevo em falta debaixo de um regresso avisa, e só uma vez (#152)', () => {
    const at = { lon: -8, lat: 38 }
    const r = { minM: 100, needM: 0, rthM: 100, at, noData: 5, noDataFlight: '1' }
    expect(codes(preflightArea(c({ returnClearance: r })))).toContain('warn:return-holes')
    const t = { minM: 50, at: { leg: 'out' }, noData: 3, noDataFlight: '1' }
    const both = codes(preflightArea(c({ returnClearance: r, transitClearance: t })))
    expect(both).toContain('block:transit-holes')
    expect(both).not.toContain('warn:return-holes')
    // o buraco de outro voo diz-se
    const other = { ...t, noDataFlight: '2' }
    expect(codes(preflightArea(c({ returnClearance: r, transitClearance: other })))).toContain(
      'warn:return-holes',
    )
  })
  it('sem base, um voo que ninguém vê inteiro avisa', () => {
    const big = mission(rect(0, 0, 3000, 400), { split: { mode: 'none' } })
    const it1 = preflightArea(c({ plan: big.planOk })).find((i) => i.code === 'vlos-no-base')
    expect(it1.params.m).toBeGreaterThan(1500)
    expect(codes(preflightArea(c({})))).not.toContain('warn:vlos-no-base')
    expect(codes(preflightArea(c({ plan: big.planOk, basePoint: P(0, 0) })))).not.toContain(
      'warn:vlos-no-base',
    )
    const lines = mission(rect(0, 0, 3000, 1500))
    const n = preflightArea(c({ plan: lines.planOk, blocks: lines.blocks })).find(
      (i) => i.code === 'vlos-no-base',
    )
    expect(n.params.n).toBe(lines.blocks.length)
  })
  it('o menor círculo é justo a 1–2 %', () => {
    const r = enclosingRadiusM([P(0, 0), P(1000, 0), P(1000, 1000), P(0, 1000)])
    expect(r).toBeGreaterThan(706)
    expect(r).toBeLessThan(722)
    expect(enclosingRadiusM([P(0, 0)])).toBe(0)
  })
  it('calibração longe da área: aviso, e bloqueio além do alcance visual', () => {
    const cal = (distanceM) =>
      codes(
        preflightArea(
          c({
            magnetometer: {
              ...mag,
              calibration: {
                on: true,
                placed: true,
                applied: true,
                sideM: 150,
                heightM: 120,
                distanceM,
              },
            },
          }),
        ),
      )
    expect(cal(100).some((x) => x.endsWith('mag-cal-far'))).toBe(false)
    expect(cal(700)).toContain('warn:mag-cal-far')
    expect(cal(4000)).toContain('block:mag-cal-far')
  })
  it('relevo global a baixa altura avisa', () => {
    const low = { ...mag, altitudeM: 30 }
    const terrarium = { covered: true, status: 'ready', source: 'terrarium' }
    expect(codes(preflightArea(c({ magnetometer: low, terrainRoute: terrarium })))).toContain(
      'warn:mag-coarse-terrain',
    )
    expect(codes(preflightArea(c({ magnetometer: low })))).not.toContain('warn:mag-coarse-terrain')
  })
  it('a menos da distância pedida de uma zona, sem a cruzar, avisa', () => {
    const near = { distM: 0.8, at: P(0, 0), flight: null }
    const noFly = { zones: 1, marginM: 30, stripM: 59, lostHa: 0, crossings: 0, transit: 0, near }
    expect(codes(preflightArea(c({ noFly })))).toContain('warn:nofly-near')
  })
})

describe('casos raros das verificações', () => {
  it('sem pernas não há regresso; o pior voo manda', () => {
    expect(worstReturn([], { elevationAt: () => 0 })).toBeNull()
    const leg = (flight, x) => ({
      flight,
      basePoint: P(0, 0),
      refElev: 0,
      waypoints: [P(x, 0), P(x + 500, 0, 130)],
    })
    const r = worstReturn([leg('1', 100), leg('2', 2000)], {
      elevationAt: (lon) => (X(lon) > 1000 ? 60 : 0),
    })
    expect(r.flight).toBe('2')
  })
  it('zonas inválidas, buracos do levantamento e área perdida', () => {
    expect(noFlyZones([[P(0, 0)]], [0], 10)).toEqual([])
    const m = mission(rect(0, 0, 1500, 1200), {
      holes: [rect(500, 500, 600, 600), rect(20, 600, 120, 700)],
      params: { magMargin: true, magMarginM: 100 },
      split: { mode: 'battery', noFlyZones: [1] },
    })
    const z = noFlyZones([rect(20, 600, 120, 700)], [0], 10)
    expect(m.planOk.lines.every((s) => routeCrossings(s, z).n === 0)).toBe(true)
  })
  it('sem dados do magnetómetro nem alcance, nada a mais', () => {
    const m = mission(rect(0, 0, 3000, 400), { split: { mode: 'none' } })
    const c = codes(preflightArea({ plan: m.planOk, noFly: { zones: 1, marginM: 10, stripM: 13 } }))
    expect(c).not.toContain('warn:vlos-no-base')
    expect(c).toContain('info:no-base')
  })
})

describe('#139, #143: zonas a não sobrevoar', () => {
  const zone = rect(100, 100, 200, 200)
  const zones = noFlyZones([zone], [0], 30)
  it('mede a distância do troço mais próximo que não cruza a zona', () => {
    const r = routeTooClose([P(0, 90), P(300, 90), P(300, 500)], zones, 30)
    expect(r.distM).toBeCloseTo(10, 0)
    expect(r.index).toBe(0)
    expect(routeTooClose([P(0, 60), P(300, 60)], zones, 30)).toBeNull()
    expect(routeTooClose([P(0, 150), P(300, 150)], zones, 30)).toBeNull() // cruza: conta-se à parte
    expect(routeTooClose(null, zones, 30)).toBeNull()
  })
  it('a margem da área não repõe linhas sobre uma zona junto ao contorno', () => {
    const near = rect(20, 600, 120, 700)
    for (const mode of ['lines', 'blocks', 'battery'])
      for (const magMarginM of [50, 100]) {
        const m = mission(rect(0, 0, 1500, 1200), {
          holes: [near],
          params: { magMargin: true, magMarginM },
          split: { mode, noFlyZones: [0], noFlyMarginM: 10 },
        })
        expect(m.params.bufferM).toBe(magMarginM)
        const z = noFlyZones([near], [0], 10)
        for (const s of m.planOk.lines) {
          expect(routeCrossings(s, z).n).toBe(0)
          expect(routeTooClose(s, z, 10)).toBeNull()
        }
      }
  })
  it('uma linha de controlo de canto não atravessa uma zona mais pequena do que o espaçamento', () => {
    for (const y of [1350, 1550, 1750]) {
      const mast = rect(741, y - 2, 745, y + 2)
      const m = mission([P(0, 0), P(2500, 0), P(750, 2000)], {
        holes: [mast],
        params: { manualSpacing: 100 },
        split: { noFlyZones: [0] },
      })
      const z = noFlyZones([mast], [0], 10)
      for (const s of m.planOk.lines) expect(routeCrossings(s, z).n).toBe(0)
    }
  })
})
