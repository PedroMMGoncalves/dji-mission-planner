/**
 * Face e órbita com uma base de descolagem: a bateria conta a ida do pior ponto da zona ao
 * primeiro ponto e a volta do último, como nos outros modos, no preflight, nas métricas e no
 * papel. A órbita por nível julga-se ficheiro a ficheiro. Sem base, só a rota, como sempre.
 */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { faceExportParams, orbitExportParams } from '../../src/mission/exportParams.js'
import { modeMission } from '../../src/mission/modeMission.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { blockWorstTransitM } from '../../src/mission/takeoffZones.js'
import { DEFAULT_FACE_CONFIG } from '../../src/utils/faceMode.js'
import {
  DEFAULT_ORBIT_CONFIG,
  generateOrbitPlan,
  orbitLevelTimes,
  orbitLevelsToBlocks,
} from '../../src/utils/orbit.js'
import { em, rect } from '../lib/limiares.mjs'
import { rotasDoModo } from '../lib/rotas.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

vi.setConfig({ testTimeout: 60000 })
const RAIO = 60
const BASE = { id: 'a', label: 'A', point: em(-900, 0), radiusM: RAIO }

let s = null
afterEach(async () => {
  await s?.fechar()
  s = null
})

/** O separador aberto, com a base marcada e escolhida, ou marcada e não escolhida. */
async function abrir(modo, { escolhida = true, config = {} } = {}) {
  s = await abrirSessao({ useExtra: rotasDoModo(modo) })
  await s.abrir({
    app: 'dji-mission-planner',
    version: 2,
    ring: rect(0, 0, 300, 300),
    bases: [BASE],
  })
  const takeoffBaseId = escolhida ? 'a' : null
  await s.act(() =>
    modo === 'face'
      ? s.extra.face.setFaceConfig({
          ...{ ...DEFAULT_FACE_CONFIG, baseline: [em(0, 0), em(120, 0)] },
          ...{ takeoffBaseId, ...config },
        })
      : s.extra.orbit.setOrbitConfig({
          ...{ ...DEFAULT_ORBIT_CONFIG, poi: em(100, 0), levelCount: 3 },
          ...{ takeoffBaseId, ...config },
        }),
  )
  const { face, orbit, ops } = s.extra
  const plan = modo === 'face' ? face.facePlan : orbit.orbitPlan
  expect(plan?.error).toBeUndefined()
  const speed = modo === 'face' ? face.faceConfig.speedMS : orbit.orbitSpeed
  const wps = plan.waypoints
  const transitS = blockWorstTransitM(BASE, wps[0], wps.at(-1)) / speed
  const items = (batteryMin) =>
    preflightFor(modo, {
      ...{ ...ops, facePlan: plan, orbitPlan: plan, batteryMin, reservePct: 0, zones: {} },
    }).filter((i) => i.code.startsWith('battery'))
  return { plan, speed, transitS, ops, items }
}

describe.each(['face', 'orbit'])('%s: a bateria com uma base de descolagem', (modo) => {
  test('a rota cabe e com a ida e a volta não: o preflight avisa com o total', async () => {
    const { plan, transitS, items } = await abrir(modo)
    const totalMin = (plan.stats.flightTimeS + transitS) / 60
    const usefulMin = totalMin - 0.1
    expect(usefulMin).toBeGreaterThan(plan.stats.flightTimeS / 60)
    const [aviso] = items(usefulMin)
    expect(aviso).toMatchObject({ level: 'warn', code: `battery-${modo}` })
    expect(aviso.params.min).toBeCloseTo(totalMin, 0)
    expect(items(totalMin + 0.1)).toEqual([])
  })

  test('as métricas e o resumo do projecto contam o mesmo', async () => {
    const { plan, transitS, ops } = await abrir(modo)
    const { longest, totalS } = ops.statsOps
    expect(longest.transitS).toBeCloseTo(transitS, 6)
    expect(longest.timeS).toBeCloseTo(plan.stats.flightTimeS + transitS, 6)
    expect(totalS).toBeCloseTo(longest.timeS, 6)
    expect(ops.statsOps.transit).toBe('bases')
  })

  test('o relatório e a ficha também, pela mesma conta', async () => {
    const { plan, speed, transitS, ops } = await abrir(modo)
    const comum = { missionName: 'Ensaio', plan, speed }
    const m = modeMission({
      mode: modo,
      out: {
        params:
          modo === 'face'
            ? faceExportParams({ ...comum, gimbalPitch: 0 })
            : orbitExportParams(comum),
        blocks: null,
      },
      flights: [{ base: BASE }],
      rows: [BASE],
      usefulMin: 25,
    })
    expect(m.layout.byBlock[1].transitS).toBeCloseTo(transitS, 6)
    expect(m.ops.longest.timeS).toBeCloseTo(ops.statsOps.longest.timeS, 6)
  })

  test('sem base escolhida, só a rota, como sempre', async () => {
    const { plan, ops, items } = await abrir(modo, { escolhida: false })
    expect(ops.statsOps.longest.timeS).toBe(plan.stats.flightTimeS)
    expect(items(plan.stats.flightTimeS / 60 + 0.01)).toEqual([])
    const [aviso] = items(plan.stats.flightTimeS / 60 - 0.1)
    expect(aviso.code).toBe(`battery-${modo}`)
    expect(ops.statsOps.perLevel ?? null).toBeNull()
  })
})

describe('a órbita por nível julga-se por ficheiro', () => {
  // cada nível com a sua ida e a sua volta, medidas dos pontos do seu ficheiro
  const porNivel = ({ plan, speed }) => {
    const tempos = orbitLevelTimes(plan, speed)
    return orbitLevelsToBlocks(plan).map(
      (b, i) =>
        tempos[i].timeS + blockWorstTransitM(BASE, b.waypoints[0], b.waypoints.at(-1)) / speed,
    )
  }

  test('o tempo de um nível leva a paragem, a espera e as fotos', () => {
    for (const extra of [{}, { capture: 'multi', shots: [-45, 0, 20], hoverS: 2 }]) {
      const plan = generateOrbitPlan(em(0, 0), {
        sensor: { type: 'camera', sensorWidth: 35.9, sensorHeight: 24, focalLength: 35 },
        ...{ radiusM: 40, levels: [20], speed: 3, ...extra },
      })
      const [nivel] = orbitLevelTimes(plan, 3)
      expect(nivel.timeS).toBeCloseTo(plan.stats.flightTimeS, 6)
    }
  })

  test('os níveis cabem: aconselha um KMZ por nível; não cabem: di-lo, com o nível', async () => {
    const r = await abrir('orbit')
    const niveis = porNivel(r)
    const pior = Math.max(...niveis)
    expect(r.ops.statsOps.perLevel.timeS).toBeCloseTo(pior, 6)
    expect(r.items(pior / 60 + 0.05).map((i) => i.code)).toEqual(['battery-orbit'])
    const [aviso, ...mais] = r.items(pior / 60 - 0.05)
    expect(mais).toEqual([])
    expect(aviso).toMatchObject({
      code: 'battery-orbit-level',
      params: { level: niveis.indexOf(pior) + 1 },
    })
    expect(aviso.params.levelMin).toBeCloseTo(pior / 60, 0)
  })

  test.each([
    ['em vídeo', { capture: 'video' }],
    ['com um só nível', { levelCount: 1 }],
  ])('%s não há ficheiros por nível', async (_, config) => {
    const r = await abrir('orbit', { config })
    expect(r.ops.statsOps.perLevel).toBeNull()
    expect(r.items(1).map((i) => i.code)).toEqual(['battery-orbit'])
  })
})
