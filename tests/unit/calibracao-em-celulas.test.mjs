/**
 * Com bases marcadas, em «Quadrícula» e numa grelha importada a figura de calibração é mais um voo, e os
 * outros são os mesmos, waypoint a waypoint: compara-se o waylines.wpml de cada KMZ. Num
 * projecto anterior com voos feitos (`antes`) a figura não entra, e nada muda.
 */
import { describe, expect, test } from 'vitest'
import { calibrationLegs } from '../../src/mission/magnetometer.js'
import { feitosEm, metros, registo } from '../lib/medir-voos-fixos.mjs'
import { comESem, missao } from '../lib/calibracao-em-celulas.mjs'
import { calibrationFor } from '../../src/mission/magnetometer.js'
import { calibrationPlace } from '../../src/mission/calibrationFlight.js'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { preflightActionsFor } from '../../src/mission/preflightActions.js'

const longe = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

const SEMENTES = [1, 2, 3, 4, 5, 6, 7, 8]
const grelha = { grelha: true }
describe.each([
  ['tiles', {}],
  // as células de um ficheiro, com qualquer divisão
  ['none', grelha],
  ['area', grelha],
  ['lines', grelha],
  ['blocks', grelha],
  ['battery', grelha],
  ['tiles', grelha],
])('«%s» com bases, %o', (modo, o) => {
  test.each(SEMENTES)('semente %i: mais um KMZ, os outros iguais', async (n) => {
    const r = await comESem(n, modo, o)
    const cal = r.voosCom.filter((v) => /-cal\.kmz$/.test(v.nome))
    expect(cal).toHaveLength(1)
    const outros = r.voosCom.filter((v) => !cal.includes(v)).map((v) => v.xml)
    expect(outros.sort()).toEqual(r.voosSem.map((v) => v.xml).sort())
    // os cantos da figura, no ficheiro, à volta do ponto marcado
    const { params } = r.com.m
    const legs = calibrationLegs({
      ...{ lon: params.magCalLon, lat: params.magCalLat, sideM: params.magCalSideM },
      angleDeg: params.angle,
    }).flat()
    for (const p of legs.map(metros))
      expect(Math.min(...cal[0].pts.map((q) => longe(p, q)))).toBeLessThan(0.5)
  })

  test('os blocos ficam com o seu número, a base à mão e o «feito»', async () => {
    for (const n of SEMENTES) {
      const { com, sem } = await comESem(n, modo, o)
      const numeros = (p) => p.m.blocks.filter((b) => !b.calibrationOnly).map((b) => b.id)
      expect(numeros(com)).toEqual(numeros(sem))
      expect(com.m.choiceLayout.key).toBe(sem.m.choiceLayout.key)
      for (const id of numeros(sem))
        expect(com.layout.byBlock[id].baseId).toBe(sem.layout.byBlock[id].baseId)
      // pôr e tirar a calibração não põe por voar o que está feito
      const alguns = sem.rotulos.filter((_, i) => i % 2 === 0)
      expect(feitosEm(registo(sem, alguns), com)).toHaveLength(alguns.length)
      const todos = com.rotulos
      expect(feitosEm(registo(com, todos), sem)).toHaveLength(todos.length - 1)
    }
  })
})

describe.each([
  ['battery', {}],
  ['tiles', {}],
  ['none', grelha],
])('«%s», %o, de um projecto anterior com voos feitos', (modo, o) => {
  test('os ficheiros e os rótulos são os mesmos com a calibração marcada', async () => {
    for (const n of SEMENTES) {
      const r = await comESem(n, modo, { ...o, antes: true })
      expect(r.voosCom).toEqual(r.voosSem)
      expect(r.com.rotulos).toEqual(r.sem.rotulos)
    }
  })
})

describe('o aviso e o cartão só dizem que fica fora quando fica', () => {
  const ver = (modo, o) => {
    const { com, opts } = missao(1, modo, o)
    const m = planMissionFromProject(com, opts)
    const magnetometer = magnetometerInput({
      ...{ sensorType: m.sensor.type, params: m.params, speed: m.speed, spacingM: m.spacingM },
      ...{ plan: m.planOk, blocks: m.blocks, terrainResult: m.terrainResult, toleranceM: 5 },
      ...{ ring: m.ring, splitMode: m.splitUsed.mode },
    })
    return {
      onde: calibrationPlace(m.planOk, calibrationFor(m.params, m.sensor.type)),
      avisos: preflightArea({ plan: m.planOk, blocks: m.blocks, magnetometer }).map((i) => i.code),
    }
  }
  test.each([
    ['tiles', {}],
    ['none', grelha],
    ['blocks', grelha],
    ['tiles', grelha],
  ])('«%s», %o: com bases entra; sem elas fica fora', (modo, o) => {
    const com = ver(modo, o)
    expect(com.onde).toBe('apart')
    expect(com.avisos).not.toContain('mag-cal-cells')
    const sem = ver(modo, { ...o, semBases: true })
    expect(sem.onde).toBe('out')
    expect(sem.avisos).toContain('mag-cal-cells')
  })
  test.each(['none', 'lines', 'blocks'])('«%s» sem bases, por linhas: vai com elas', (modo) => {
    const { onde, avisos } = ver(modo, { semBases: true })
    expect(['lines', 'apart']).toContain(onde)
    expect(avisos).not.toContain('mag-cal-cells')
  })
  test('o botão resolve: «Bateria» sem bases leva a figura com as linhas', () => {
    const { onde, avisos } = ver('battery', { semBases: true })
    expect(['lines', 'apart']).toContain(onde)
    expect(avisos).not.toContain('mag-cal-cells')
  })
  test.each([
    ['battery', {}],
    ['tiles', {}],
    ['none', grelha],
  ])('«%s», %o, de um projecto anterior com voos feitos: di-lo, com bases ou sem', (modo, o) => {
    for (const semBases of [false, true]) {
      const { onde, avisos } = ver(modo, { ...o, semBases, antes: true })
      expect(onde).toBe('kept')
      expect(avisos).toContain('mag-cal-kept')
      expect(avisos).not.toContain('mag-cal-cells')
    }
  })
  test('sem plano, não se culpa a divisão', () => {
    const input = magnetometerInput({
      ...{ sensorType: 'magnetometer', speed: 10, spacingM: 50, plan: null, blocks: null },
      ...{ terrainResult: null, toleranceM: 5, ring: null },
      params: { altitude: 30, magCalibration: true, magCalPlaced: true },
    })
    const avisos = preflightArea({ plan: null, magnetometer: input }).map((i) => i.code)
    expect(avisos).not.toContain('mag-cal-cells')
  })
  test('mudar para «Bateria» só se oferece onde resolve', () => {
    const act = (canSplitBattery) =>
      preflightActionsFor({ code: 'mag-cal-cells' }, { missionMode: 'area', canSplitBattery }).map(
        (a) => a.do,
      )
    expect(act(true)).toEqual(['mark-base', 'split-battery'])
    expect(act(false)).toEqual(['mark-base'])
  })
})
