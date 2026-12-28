/**
 * Os voos do circular cabem na bateria com a conta que o relatório e o preflight mostram:
 * a ida do pior ponto da zona da base ao primeiro ponto do voo, a rota, e a volta do último.
 * A divisão contava duas vezes a ida, sem o raio da zona, e um voo que acabava longe da
 * base chegava a 104 % do tempo útil.
 */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import * as turf from '@turf/turf'
import { circularExportParams } from '../../src/mission/exportParams.js'
import { modeMission } from '../../src/mission/modeMission.js'
import { usableBatteryMin } from '../../src/mission/preflight.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { circularBlocks, generateCircularPlan } from '../../src/utils/circular.js'
import { routeStats, turnCostS } from '../../src/utils/geo.js'
import { codes, em, rect } from '../lib/limiares.mjs'

const planoDe = (ring, o) =>
  generateCircularPlan(ring, { altitude: 60, overlapPct: 50, speed: 8, ...o })

/** Os voos como o relatório os conta: os ficheiros, com o trânsito do pior ponto da zona. */
const papel = (plan, blocks, { base, speed, usefulMin }) =>
  modeMission({
    mode: 'circular',
    out: {
      params: circularExportParams({ missionName: 'Ensaio', plan, altitude: 60, speed }),
      blocks: blocks.length > 1 ? blocks : null,
    },
    flights: blocks.map(() => ({ base })),
    rows: [base],
    vlosM: 500,
    usefulMin,
  })

/** O tempo (s) de cada voo no relatório, ida e volta incluídas. */
const totais = (m) => m.blocks.map((b) => b.timeS + m.layout.byBlock[b.id].transitS)

/** Onde a divisão de antes cortava: duas vezes a ida, sem o raio da zona. */
const cortesDeAntes = (plan, { usableS, speed, point }) => {
  const wps = plan.waypoints
  const tempo = (de, ate) => routeStats(wps.slice(de, ate), { speed }).flightTimeS
  const voos = []
  let t = 0
  for (const c of plan.circles) {
    const fim = c.start + c.count
    const mais = voos.length ? tempo(c.start - 1, fim) + 2 * turnCostS(speed) : 0
    if (!voos.length || t + mais > usableS) {
      const ida = turf.distance(point, wps[c.start].slice(0, 2), { units: 'meters' }) / speed
      t = 2 * ida + tempo(c.start, fim)
      voos.push([])
    } else t += mais
    voos.at(-1).push(c.index)
  }
  return voos
}

describe('a divisão do circular conta a ida e a volta', () => {
  // uma fiada a afastar-se da base: cada voo acaba mais longe do que começa
  const ring = rect(0, 0, 1500, 50)
  const plan = planoDe(ring, { radiusM: 40 })
  const base = { id: 'a', label: 'A', point: em(-200, 25), radiusM: 50 }
  const o = { usableS: 600, speed: 8, basePoint: base.point }

  test('um voo que acaba longe da base cabe no tempo útil', () => {
    const blocks = circularBlocks(plan, null, { ...o, zoneRadiusM: 50 })
    expect(blocks.length).toBeGreaterThan(1)
    const m = papel(plan, blocks, { base, speed: 8, usefulMin: 10 })
    for (const [i, s] of totais(m).entries())
      expect(s, `voo ${i + 1}`).toBeLessThanOrEqual(600 + 1e-6)
  })

  test('o trânsito do bloco é o do relatório, com o raio da zona nas duas pernas', () => {
    const blocks = circularBlocks(plan, null, { ...o, zoneRadiusM: 50 })
    const m = papel(plan, blocks, { base, speed: 8, usefulMin: 10 })
    for (const [i, b] of blocks.entries())
      expect(b.transitS).toBeCloseTo(m.layout.byBlock[i + 1].transitS, 9)
    const semZona = circularBlocks(plan, null, { ...o, usableS: null })
    const comZona = circularBlocks(plan, null, { ...o, usableS: null, zoneRadiusM: 50 })
    expect(comZona[0].transitS - semZona[0].transitS).toBeCloseTo(100 / 8, 9)
  })

  test('um círculo que sozinho não cabe fica num voo, e nenhum se perde', () => {
    const blocks = circularBlocks(plan, null, { ...o, usableS: 20, zoneRadiusM: 50 })
    expect(blocks).toHaveLength(plan.circles.length)
    expect(blocks.flatMap((b) => b.circles)).toEqual(plan.circles.map((c) => c.index))
  })
})

test('áreas, raios, bases e reservas ao acaso: cada voo cabe, ou o preflight avisa', () => {
  let divididos = 0
  let mudados = 0
  fc.assert(
    fc.property(
      fc.record({
        w: fc.integer({ min: 80, max: 1500 }),
        h: fc.integer({ min: 80, max: 900 }),
        // um canto cortado, para nem todas as áreas serem rectângulos
        corte: fc.double({ min: 0, max: 0.9, noNaN: true }),
        radiusM: fc.integer({ min: 25, max: 150 }),
        overlapPct: fc.integer({ min: 0, max: 60 }),
        angleDeg: fc.option(fc.integer({ min: 0, max: 179 })),
        speed: fc.integer({ min: 3, max: 14 }),
        x: fc.integer({ min: -1200, max: 2500 }),
        y: fc.integer({ min: -1200, max: 2000 }),
        zona: fc.integer({ min: 0, max: 200 }),
        batteryMin: fc.integer({ min: 8, max: 40 }),
        reservePct: fc.integer({ min: 0, max: 50 }),
        relevo: fc.boolean(),
      }),
      (c) => {
        const ring = [em(0, 0), em(c.w, 0), em(c.w, c.h * (1 - c.corte)), em(0, c.h)]
        const plano = planoDe(ring, c)
        fc.pre(!plano.error)
        const plan = c.relevo
          ? {
              ...plano,
              waypoints: plano.waypoints.map(([x, y], i) => [x, y, 60 + 25 * Math.sin(i / 9)]),
            }
          : plano
        const base = { id: 'a', label: 'A', point: em(c.x, c.y), radiusM: c.zona }
        const usefulMin = usableBatteryMin(c.batteryMin, c.reservePct)
        const usableS = usefulMin * 60
        const blocks = circularBlocks(plan, null, {
          usableS,
          speed: c.speed,
          basePoint: base.point,
          zoneRadiusM: c.zona,
        })
        // nenhum círculo se perde nem muda de ordem
        expect(blocks.flatMap((b) => b.circles)).toEqual(plan.circles.map((x) => x.index))
        if (blocks.length < 2) return
        divididos += 1
        const m = papel(plan, blocks, { base, speed: c.speed, usefulMin })
        const t = totais(m)
        const passa = t.map((s) => s > usableS + 1e-6)
        // só um círculo sozinho pode passar, e o preflight diz os minutos dele
        for (const [i, b] of blocks.entries()) if (passa[i]) expect(b.circles).toHaveLength(1)
        const avisa = codes(
          preflightFor('circular', {
            zones: {},
            circularPlan: plan,
            circularBase: base,
            circularBlocks: blocks,
            circularSpeed: c.speed,
            batteryMin: c.batteryMin,
            reservePct: c.reservePct,
          }),
        ).includes('battery-circular')
        if (passa.some(Boolean)) expect(avisa).toBe(true)
        // a divisão de antes, quando cabia, fica como estava: o mesmo KMZ
        const antes = cortesDeAntes(plan, { usableS, speed: c.speed, point: base.point })
        const deAntes = antes.map((ids) => {
          const de = plan.circles[ids[0] - 1]
          const ate = plan.circles[ids.at(-1) - 1]
          return { circles: ids, waypoints: plan.waypoints.slice(de.start, ate.start + ate.count) }
        })
        const cabia = deAntes.every((b) => {
          const s = routeStats(b.waypoints, {
            speed: c.speed,
            turns: 2 * (b.circles.length - 1),
          }).flightTimeS
          const d = (p) => turf.distance(base.point, p.slice(0, 2), { units: 'meters' }) + c.zona
          const transito = (d(b.waypoints[0]) + d(b.waypoints.at(-1))) / c.speed
          return b.circles.length === 1 || s + transito <= usableS
        })
        if (cabia) expect(blocks.map((b) => b.circles)).toEqual(antes)
        else mudados += 1
      },
    ),
    { numRuns: 300 },
  )
  // o ensaio passa mesmo pelos dois casos
  expect(divididos).toBeGreaterThan(50)
  expect(mudados).toBeGreaterThan(5)
})
