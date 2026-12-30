/**
 * «Propor bases» com voos maiores do que a distância VLOS: nenhuma base os vê inteiros,
 * por isso não se criam bases para eles; a proposta diz quantos são, e o preflight manda
 * mudar a divisão. Antes, cada clique criava bases novas (37, 53, 53…) sem tirar um aviso,
 * e o cartão acabava a dizer que todos os blocos tinham uma base que os via.
 */
import { describe, expect, test } from 'vitest'
import { layoutBlocks, proposeMoreBases } from '../../src/mission/baseLayout.js'
import { createBaseProposalRun } from '../../src/mission/baseProposal.js'
import { preflightAction } from '../../src/mission/preflightActions.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lon0 = -8.0
const lat0 = 37.95
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT]
/** Um voo de duas linhas de `len` m, a começar em (0, y). */
const voo = (id, y, len) => ({
  id,
  timeS: 300,
  waypoints: [em(0, y), em(len, y), em(len, y + 50), em(0, y + 50)],
})
const vlosM = 1000
const longos = [voo(1, 0, 2500), voo(2, 100, 2500), voo(3, 200, 2500)]
const base = { id: 'ba', label: 'A', point: em(0, 0), radiusM: null }
const propor = (o) => proposeMoreBases({ vlosM, defaultRadiusM: 100, ...o })
const emFatias = (o) => {
  const run = createBaseProposalRun({ vlosM, defaultRadiusM: 100, altitudeM: 100, ...o })
  while (!run.step(() => false));
  return run.result()
}
const itens = (blocks, bases, manual = {}, extra = {}) =>
  preflightArea({
    plan: { waypoints: blocks.flatMap((b) => b.waypoints) },
    blocks,
    photoMode: 'distance',
    terrainFollow: { enabled: false, tolerance: 5 },
    basePoint: base.point,
    speed: 10,
    batteryMin: 60,
    reservePct: 0,
    baseLayout: layoutBlocks({ blocks, bases, manual, vlosM, defaultRadiusM: 100 }),
    vlosM,
    zoneRadiusM: 100,
    ...extra,
  })

describe('a proposta', () => {
  for (const [nome, fazer] of [
    ['num passo', propor],
    ['em fatias', emFatias],
  ])
    test(`${nome}: não cria bases que não resolvem, e diz quantos voos ficam`, () => {
      for (const bases of [[], [base]]) {
        const r = fazer({ blocks: longos, bases })
        expect(r.added).toBe(0)
        expect(r.bases).toEqual(bases)
        expect(r.blockBase).toEqual({})
        expect(r.outOfVlos).toBe(3)
        // repetir dá o mesmo
        expect(fazer({ blocks: longos, bases: r.bases }).outOfVlos).toBe(3)
      }
    })

  test('os voos que cabem recebem a sua base; os outros contam-se', () => {
    const blocks = [...longos, voo(4, 4000, 800)]
    const r = propor({ blocks, bases: [base] })
    expect(r.added).toBe(1)
    expect(r.outOfVlos).toBe(3)
    const again = propor({ blocks, bases: r.bases, manual: r.blockBase })
    expect(again.added).toBe(0)
    expect(again.outOfVlos).toBe(3)
  })

  test('um voo que o operador deu a uma base longe não está resolvido: conta-se à parte', () => {
    const blocks = [voo(1, 0, 800)]
    const longe = { id: 'bb', label: 'B', point: em(5000, 0), radiusM: null }
    const r = propor({ blocks, bases: [base, longe], manual: { 1: 'bb' } })
    expect(r).toMatchObject({ added: 0, outOfVlos: 0, assignedFar: 1 })
    expect(propor({ blocks, bases: [base] })).toMatchObject({ outOfVlos: 0, assignedFar: 0 })
  })
})

describe('o preflight', () => {
  const act = (i) => preflightAction(i, { missionMode: 'area', canProposeBases: true })

  test('voo maior do que a distância VLOS: leva à divisão', () => {
    const own = itens(longos, [base]).filter((i) => i.code.startsWith('block-vlos'))
    expect(own.map((i) => i.code)).toEqual(Array(3).fill('block-vlos-split'))
    expect(own[0].params).toMatchObject({ base: 'A', vlos: 1000 })
    expect(act(own[0])).toMatchObject({ do: 'open', place: { card: 'divisao' } })
  })

  test('voo que cabe, com a base longe: propõe bases', () => {
    const own = itens([voo(1, 3000, 800)], [base]).filter((i) => i.code.startsWith('block-vlos'))
    expect(own.map((i) => i.code)).toEqual(['block-vlos'])
    expect(act(own[0])).toEqual({ do: 'propose-bases' })
  })

  test('«Voo único» com base: a rota não cabe de lado nenhum, e a divisão resolve', () => {
    const area = (routeVlosM, waypoints) =>
      itens(longos, [], {}, { blocks: null, baseLayout: null, plan: { waypoints }, routeVlosM })
    const big = area(2600, longos[0].waypoints).find((i) => i.code.startsWith('route-vlos'))
    expect(big.code).toBe('route-vlos-split')
    expect(big.params).toEqual({ m: 2600, vlos: 1000, centre: 1350 })
    expect(act(big)).toMatchObject({ do: 'open', place: { card: 'divisao' } })
    const far = area(2600, voo(1, 0, 800).waypoints).find((i) => i.code.startsWith('route-vlos'))
    expect(far.code).toBe('route-vlos')
  })
})
