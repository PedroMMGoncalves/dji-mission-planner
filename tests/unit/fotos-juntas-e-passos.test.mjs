/**
 * O que o painel promete entre fotografias seguidas, medido no ficheiro: com uma foto por
 * waypoint, dois pontos nunca ficam mais perto do que a câmara acompanha; e onde uma linha
 * passa de um voo para o seguinte, a última de um e a primeira do outro não ficam mais longe
 * do que o intervalo pedido.
 */
import { describe, expect, test } from 'vitest'
import { AIRCRAFT, PAYLOADS } from '../../src/data/drones.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { areaExportInput } from '../../src/mission/areaPipeline/exportInput.js'
import { corridorExportParams } from '../../src/mission/exportParams.js'
import { areaRouteStats, withPhotoCounts } from '../../src/mission/blocks.js'
import { photoCounting } from '../../src/mission/areaPipeline/options.js'
import { missionWpml } from '../../src/mission/missionWpml.js'
import { pacedCircular, pacedCorridor, pacedOrbit } from '../../src/mission/modePace.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import { generateCorridorPlan } from '../../src/utils/corridor.js'
import { blockExportParams, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { computeFootprint, legM, photoInterval, resolveSensor } from '../../src/utils/geo.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

const MIN_S = PAYLOADS.P1.minTriggerS
const P1 = resolveSensor(PAYLOADS.P1, {})
const wpml = missionWpml(AIRCRAFT.M400, PAYLOADS.P1, null, { wpmlVersion: '1.0.6' })
const camera = { payload: PAYLOADS.P1, minSpeed: 1 }

const planear = (params, mais = {}) =>
  planMissionFromProject(
    normalizeProject({
      version: 2,
      missionName: 'm',
      drone: { aircraftId: 'M400', payloadId: 'P1' },
      ring: rect(0, 0, 500, 400),
      params: { angle: 90, overshoot: 0, altitude: 60, speed: 15, ...params },
      split: { mode: 'none' },
      battery: { batteryId: 'x', usefulMin: 30 },
      ...mais,
    }),
    { vlosM: 3000 },
  )
const exportar = (m) =>
  buildAreaExport(
    areaExportInput({
      missionName: 'm',
      plan: m.planOk,
      terrainResult: m.terrainResult,
      blocks: m.blocks,
      layout: null,
      options: m.options.export,
      wpml,
      intervalS: m.trigger?.seconds ?? null,
      safety: null,
    }),
  )
function ficheiros(m) {
  const out = exportar(m)
  const files = out.blocks ? out.blocks.map((b) => blockExportParams(out.params, b)) : [out.params]
  return files.map((p) => ler(buildWaylinesWPML(p)))
}
const tag = (xml, t) => new RegExp(`<wpml:${t}>([^<]*)<`).exec(xml)?.[1]
/** Os pontos (m) e os grupos de disparo de um WPML. */
function ler(xml) {
  const pts = [...xml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)].map(([, p]) => {
    const ll = /<coordinates>\s*([-\d.]+),([-\d.]+)/.exec(p).slice(1).map(Number)
    const [x, y] = paraM(ll)
    return {
      x,
      y,
      para: /AndStop/.test(tag(p, 'waypointTurnMode')),
      foto: /takePhoto/.test(p) && /reachPoint/.test(p),
    }
  })
  const grupos = [...xml.matchAll(/<wpml:actionGroup>([\s\S]*?)<\/wpml:actionGroup>/g)]
    .map(([, g]) => ({
      tipo: tag(g, 'actionTriggerType'),
      de: Number(tag(g, 'actionGroupStartIndex')),
      ate: Number(tag(g, 'actionGroupEndIndex')),
      valor: Number(tag(g, 'actionTriggerParam')),
    }))
    .filter((g) => /^multiple/.test(g.tipo))
  return { pts, grupos, v: Number(tag(xml, 'autoFlightSpeed')) }
}
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

/** O menor tempo entre fotos seguidas por waypoint, sem as que têm uma paragem nos dois. */
function menorTempo({ pts, v }) {
  const fotos = pts.filter((p) => p.foto)
  expect(fotos.length).toBeGreaterThan(5)
  let min = Infinity
  for (let i = 1; i < fotos.length; i++)
    if (!(fotos[i].para && fotos[i - 1].para)) min = Math.min(min, d(fotos[i], fotos[i - 1]) / v)
  return min
}
/** O maior passo entre fotos seguidas da mesma linha (m). */
function maiorPasso({ pts }, spacingM) {
  const fotos = pts.filter((p) => p.foto)
  const passos = fotos.slice(1).map((p, i) => d(p, fotos[i]))
  return Math.max(...passos.filter((m) => m < 0.6 * spacingM))
}

const triangulo = [em(0, 0), em(400, 0), em(130, 260)]

describe('foto por waypoint: nunca mais depressa do que a câmara', () => {
  const wp = { triggerMode: 'waypoint', waypointStops: 'corners', sideOverlap: 60 }
  test.each([0, 2, 4, 8, 25])('área com prolongamento de %i m', (overshoot) => {
    for (const ring of [triangulo, rect(0, 0, 211, 160), rect(0, 0, 37, 200)])
      for (const angle of [90, 63])
        for (const frontOverlap of [70, 80, 85]) {
          const m = planear({ ...wp, overshoot, angle, frontOverlap }, { ring })
          const [f] = ficheiros(m)
          const caso = `${angle}° ${frontOverlap} % a ${m.speed} m/s`
          expect(menorTempo(f), caso).toBeGreaterThanOrEqual(MIN_S - 0.005)
          // e a sobreposição é a pedida
          expect(maiorPasso(f, m.spacingM), caso).toBeLessThanOrEqual(m.intervalM + 0.02)
        }
  })

  test('sem câmara a limitar, os passos ficam como estavam: iguais e dentro da linha', () => {
    const m = planear({ ...wp, speed: 3, frontOverlap: 70 }, { ring: triangulo })
    expect(m.speed).toBe(3)
    const xs = ficheiros(m)[0].pts.map((p) => p.y)
    expect(Math.min(...xs)).toBeGreaterThan(-0.1)
  })

  test('junto a uma zona a não sobrevoar, as fotos a mais ficam do outro lado', () => {
    // a zona cobre o lado direito: as linhas acabam nela
    const zona = rect(150, -50, 100, 300)
    const m = planear(
      { ...wp, frontOverlap: 80 },
      {
        ring: rect(0, 0, 211, 160),
        split: { mode: 'none', outsideZones: [zona], noFlyMarginM: 10 },
      },
    )
    const [f] = ficheiros(m)
    expect(menorTempo(f)).toBeGreaterThanOrEqual(MIN_S - 0.005)
    for (const p of f.pts) expect(p.x).toBeLessThan(140.5)
  })

  test('corredor, com cantos para os dois lados', () => {
    const eixo = [em(0, 0), em(130, 0), em(180, 90), em(330, 90), em(330, 220)]
    const altitude = 50
    const alongM = computeFootprint(P1, altitude).along
    for (const front of [70, 80, 85])
      for (const bufferM of [10, 40]) {
        const intervalM = photoInterval(alongM, front)
        const { speed } = pacedCorridor({
          ...camera,
          intervalM,
          alongM,
          speed: 12,
          sensorType: 'camera',
          byPoint: true,
        })
        const plan = generateCorridorPlan(eixo, {
          sensor: P1,
          altitude,
          bufferM,
          sideOverlapPct: 70,
          photoIntervalM: intervalM,
          minPhotoStepM: MIN_S * speed,
          speed,
          photoMode: 'waypoint',
        })
        const f = ler(
          buildWaylinesWPML(
            corridorExportParams({
              missionName: 'c',
              plan,
              photoMode: 'waypoint',
              altitude,
              speed,
              wpml,
              photoIntervalM: intervalM,
              sensorType: 'camera',
            }),
          ),
        )
        const caso = `${front} %, ${bufferM} m`
        expect(menorTempo(f), caso).toBeGreaterThanOrEqual(MIN_S - 0.005)
        // as fotos continuam a cobrir a passagem até às pontas
        for (const l of plan.lines)
          for (let i = 1; i < l.length; i++) {
            const [a, b] = [paraM(l[i - 1]), paraM(l[i])]
            expect(Math.hypot(a[0] - b[0], a[1] - b[1]), caso).toBeLessThanOrEqual(intervalM + 0.02)
          }
      }
  })

  test('circular e órbita: a corda verdadeira entre pontos', () => {
    const menor = ({ plan, speed }) => {
      const f = plan.waypoints
        .filter((_, i) => plan.perWaypoint[i].actions.includes('takePhoto'))
        .map((w) => paraM(w))
      return Math.min(
        ...f.slice(1).map((p, i) => Math.hypot(p[0] - f[i][0], p[1] - f[i][1]) / speed),
      )
    }
    for (const radiusM of [15, 30, 60])
      for (const o of [70, 80, 90]) {
        const c = pacedCircular(
          rect(0, 0, 200, 150),
          { sensor: P1, radiusM, overlapPct: 40, altitude: 30, frontOverlapPct: o, speed: 15 },
          camera,
        )
        if (!c.pace.limited) expect(menor(c), `R ${radiusM}`).toBeGreaterThanOrEqual(MIN_S - 0.005)
        const levels = { count: 2, startM: 20, stepM: 10 }
        const r = pacedOrbit(
          em(0, 0),
          { sensor: P1, radiusM, levels, horizontalOverlapPct: o, speed: 10, capture: 'photo' },
          camera,
        )
        if (!r.pace.limited) expect(menor(r), `O ${radiusM}`).toBeGreaterThanOrEqual(MIN_S - 0.005)
      }
  })
})

/** As fotos ao longo das linhas (rumo `graus`), simuladas pelo que o ficheiro manda. */
function aoLongo({ pts, grupos, v }, graus) {
  const a = (graus * Math.PI) / 180
  const out = []
  for (const g of grupos) {
    const passo = g.tipo === 'multipleTiming' ? g.valor * v : g.valor
    let [s, prox] = [0, 0]
    for (let i = g.de; i < g.ate; i++) {
      const [p, q] = [pts[i], pts[i + 1]]
      const len = d(p, q)
      const naLinha =
        Math.abs(((q.x - p.x) * Math.sin(a) + (q.y - p.y) * Math.cos(a)) / len) > 0.999
      while (prox <= s + len + 1e-3) {
        const t = (prox - s) / len
        const [x, y] = [p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t]
        if (naLinha)
          out.push({
            u: x * Math.sin(a) + y * Math.cos(a),
            w: x * Math.cos(a) - y * Math.sin(a),
          })
        prox += passo
      }
      s += len
    }
  }
  return out
}
/** Os intervalos entre a última foto de um voo e a primeira do seguinte, na mesma linha. */
function juntas(files, graus) {
  const filas = []
  files.forEach((f, voo) => {
    for (const p of aoLongo(f, graus)) {
      let fila = filas.find((x) => Math.abs(x.w - p.w) < 3)
      if (!fila) filas.push((fila = { w: p.w, fotos: [] }))
      fila.fotos.push({ u: p.u, voo })
    }
  })
  return filas.flatMap(({ fotos }) => {
    fotos.sort((p, q) => p.u - q.u)
    return fotos
      .slice(1)
      .map((p, i) => (p.voo !== fotos[i].voo ? p.u - fotos[i].u : null))
      .filter((m) => m != null)
  })
}

describe('na junta entre dois voos a sobreposição frontal é a pedida', () => {
  const ring = rect(0, 0, 620, 410)
  test.each([
    ['quadrícula', { mode: 'tiles', tileSize: 200 }],
    [
      'quadrícula rodada',
      { mode: 'tiles', tileSize: 200, tileOrientationAuto: false, tileOrientation: 30 },
    ],
    ['bateria', { mode: 'battery', maxSide: 220 }],
  ])('%s', (_, split) => {
    for (const [angle, extra] of [
      [90, {}],
      [63, { triggerMode: 'time' }],
      [90, { overshoot: 1 }],
      [63, { overshoot: 20 }],
      [90, { bufferPct: 1 }],
      [90, { crosshatch: true }],
    ]) {
      const m = planear({ angle, frontOverlap: 75, sideOverlap: 65, ...extra }, { ring, split })
      const files = ficheiros(m)
      const j = juntas(files, angle)
      const caso = JSON.stringify([angle, extra, files.length])
      expect(j.length, caso).toBeGreaterThan(10)
      expect(Math.max(...j), caso).toBeLessThanOrEqual(m.pace.stepM + 0.1)
    }
  })

  test('nenhuma linha sai da área por causa disso, nem entra numa zona a não sobrevoar', () => {
    const zona = rect(205, 100, 60, 90)
    const m = planear(
      { frontOverlap: 75, sideOverlap: 65 },
      {
        ring,
        holes: [zona],
        split: { mode: 'tiles', tileSize: 200, noFlyZones: [0], noFlyMarginM: 10 },
      },
    )
    const files = ficheiros(m)
    expect(Math.max(...juntas(files, 90).filter((x) => x < 40))).toBeLessThanOrEqual(
      m.pace.stepM + 0.1,
    )
    for (const { pts } of files)
      for (const p of pts) {
        expect(p.x).toBeGreaterThan(-0.5)
        expect(p.x).toBeLessThan(620.5)
        expect(p.x > 195.5 && p.x < 274.5 && p.y > 90.5 && p.y < 199.5).toBe(false)
      }
  })

  test('a rota não muda, nem o tempo: só entram pontos de passagem nas linhas', () => {
    const base = { frontOverlap: 75, sideOverlap: 65 }
    const split = { mode: 'tiles', tileSize: 200 }
    const m = planear(base, { ring, split })
    const out = exportar(m)
    expect(out.blocks.length).toBeGreaterThan(3)
    out.blocks.forEach((b, i) => {
      const de = m.blocks.find((q) => q.id === b.id)
      expect(b.durationS).toBeCloseTo(de.timeS, 6)
      const novos = new Set(b.newPoints)
      expect(b.waypoints.filter((_, k) => !novos.has(k))).toEqual(de.waypoints)
      for (const k of novos) expect(b.passThrough[k]).toBe(true)
      // os pontos ficam à distância que a DJI pede
      const { pts } = ficheiros(m)[i]
      for (let k = 1; k < pts.length; k++) expect(d(pts[k], pts[k - 1])).toBeGreaterThan(2)
    })
    // a parar em todos os waypoints, esses também não param
    const todos = exportar(planear({ ...base, waypointStops: 'all' }, { ring, split }))
    for (const b of todos.blocks)
      b.waypoints.forEach((_, k) => expect(!!b.passThrough?.[k]).toBe(b.newPoints.includes(k)))
    // o painel conta as fotografias e os waypoints do ficheiro
    const contagem = photoCounting(m.pace, { params: m.params, spacingM: m.spacingM })
    const stats = areaRouteStats(m.planOk, {
      blocks: m.blocks,
      speed: m.speed,
      photos: contagem,
    }).stats
    const files = ficheiros(m)
    const passo = (g, v) => (g.tipo === 'multipleTiming' ? g.valor * v : g.valor)
    const fotos = files.map(({ pts, grupos, v }) =>
      grupos.reduce((n, g) => {
        let len = 0
        for (let i = g.de; i < g.ate; i++) len += d(pts[i], pts[i + 1])
        return n + Math.floor((len + 0.05) / passo(g, v)) + 1
      }, 0),
    )
    const total = fotos.reduce((a, b) => a + b, 0)
    expect(Math.abs(stats.photoCount - total)).toBeLessThanOrEqual(2)
    const contados = withPhotoCounts(m.blocks, m.terrainResult, contagem)
    expect(contados.reduce((n, b) => n + b.photos, 0)).toBe(stats.photoCount)
    contados.forEach((b, i) => expect(Math.abs(b.photos - fotos[i])).toBeLessThanOrEqual(1))
    expect(stats.waypointCount).toBe(files.reduce((n, f) => n + f.pts.length, 0))
  })

  test('sem células, por waypoint e sem câmara os voos ficam como estavam', () => {
    const fica = (params, mais) => {
      const m = planear({ frontOverlap: 75, sideOverlap: 65, ...params }, { ring, ...mais })
      const out = exportar(m)
      return (out.blocks ?? [out.params]).every((b) => !b.newPoints)
    }
    const split = { mode: 'tiles', tileSize: 200 }
    expect(fica({}, { split })).toBe(false)
    expect(fica({})).toBe(true)
    expect(fica({}, { split: { mode: 'area', maxAreaHa: 5 } })).toBe(true)
    expect(fica({ triggerMode: 'waypoint' }, { split })).toBe(true)
    expect(fica({}, { split, drone: { aircraftId: 'M400', payloadId: 'L3' } })).toBe(true)
  })

  test('com relevo, os pontos que ele pôs contam, e a passagem nadir fica no seu sítio', () => {
    const m = planMissionFromProject(
      normalizeProject({
        version: 2,
        missionName: 'm',
        drone: { aircraftId: 'M400', payloadId: 'P1' },
        ring,
        params: {
          angle: 90,
          overshoot: 0,
          altitude: 60,
          speed: 10,
          crosshatch: true,
          includeNadir: true,
        },
        split: { mode: 'tiles', tileSize: 200 },
        battery: { batteryId: 'x', usefulMin: 30 },
        terrainFollow: { enabled: true, tolerance: 3 },
      }),
      {
        vlosM: 3000,
        terrain: {
          elevationAt: (lon, lat) => {
            const [x, y] = paraM([lon, lat])
            return 100 + 12 * Math.sin(x / 45) + 8 * Math.cos(y / 60)
          },
          resolutionM: 10,
          bbox: [-180, -90, 180, 90],
        },
      },
    )
    const { blocks3 } = m.terrainResult
    const out = exportar(m)
    expect(blocks3.length).toBeGreaterThan(3)
    out.blocks.forEach((b) => {
      const de = blocks3.find((q) => q.id === b.id)
      const at = b.perWaypoint.findIndex((p) => p?.gimbalPitch === -90)
      expect(b.waypoints[at]).toEqual(de.waypoints[de.nadirMarkerAt])
      // meio passo, ou a distância que a DJI pede entre waypoints, em cada ponta
      let fim = 0
      const voa = b.perLine.map((n, l) => [fim + (b.perLink?.[l] ?? 0), (fim += n) - 1])
      expect(b.triggerRanges.map((r) => r[1])).toEqual(voa.map((r) => r[1]))
      b.triggerRanges.forEach(([i0, i1], l) => {
        const len = (de, ate) => {
          let s = 0
          for (let i = de; i < ate; i++) s += legM(b.waypoints[i], b.waypoints[i + 1])
          return s
        }
        const passo = m.pace.stepM
        expect(len(voa[l][0], i0)).toBeLessThan(passo / 2 + 2.2)
        expect((len(i0, i1) + 1e-3) % passo).toBeLessThan(passo / 2 + 2.2)
      })
    })
  })
})
