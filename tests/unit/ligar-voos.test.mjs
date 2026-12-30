/**
 * Voos do magnetómetro por ligar com a sobreposição e as linhas de controlo activas: o texto não
 * manda activá-las, e o botão só propõe o que o plano mostra que liga todos os voos.
 */
import { describe, expect, it } from 'vitest'
import DICT from '../../src/i18n/dict.preflight.js'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { linkFlights, newCodes } from '../../src/mission/linkFlights.js'
import { angleToStrike } from '../../src/mission/magnetometer.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { preflightActionsFor } from '../../src/mission/preflightActions.js'
import { campanha, quadrado } from '../lib/medir-voos-fixos.mjs'

const OPTS = { vlosM: 1000 }
/** Uma faixa de 90 m de largo, inclinada 11°, onde o controlo cruza poucas linhas. */
const fina = (k) => [
  [0, 0],
  [1500 * k, 300 * k],
  [1480 * k, 300 * k + 90],
  [-20 * k, 90],
]
const projecto = (campo, params, mais = {}) =>
  campanha({
    campo,
    split: { mode: 'battery' },
    battery: { usefulMin: 18 },
    params: {
      ...{ altitude: 40, manualSpacing: 30, speed: 8, magCalibration: false },
      ...{ magControlEvery: 5, magOverlapLines: 1, ...params },
    },
    ...mais,
  })
const aviso = (p) => {
  const m = planMissionFromProject(p, OPTS)
  return preflightArea({
    ...{ plan: m.planOk, blocks: m.blocks },
    magnetometer: magnetometerInput({
      ...{ sensorType: m.sensor.type, params: m.params, speed: m.speed, spacingM: m.spacingM },
      ...{ plan: m.planOk, blocks: m.blocks, terrainResult: null, toleranceM: 5 },
      ...{ ring: m.ring, splitMode: m.splitUsed.mode },
    }),
  }).filter((i) => i.code.startsWith('mag-flights-unlinked'))
}
const com = (p, patch) => ({ ...p, params: { ...p.params, ...patch } })

/** Todas as faixas e direcções que ficam por ligar. */
const porLigar = () => {
  const out = []
  for (const k of [0.7, 1, 1.6])
    for (const angle of [0, 17, 45, 90, 137, 155])
      for (const manualSpacing of [30, 50]) {
        const p = projecto(fina(k), { angle, manualSpacing })
        if (aviso(p).length) out.push(p)
      }
  return out
}

describe('voos por ligar com as duas ligações activas', () => {
  const casos = porLigar()

  it('o aviso é outro, e o texto não manda activar o que já está activo', () => {
    expect(casos.length).toBeGreaterThan(5)
    for (const p of casos) expect(aviso(p)[0].code).toBe('mag-flights-unlinked-active')
    // sem uma delas, continua a ser o que diz o que falta
    expect(aviso(com(casos[0], { magOverlapLines: 0 }))[0]?.code).toBe('mag-flights-unlinked')
    for (const l of ['pt', 'en'])
      expect(DICT['preflight.mag-flights-unlinked-active'][l]).not.toMatch(
        /Active |acrescente|Turn on|add control/,
      )
  })

  it('o que se propõe liga todos os voos, com o número de voos que diz', () => {
    const vistos = new Set()
    for (const p of casos) {
      const r = linkFlights(p, OPTS)
      if (!r) continue
      vistos.add(r.angle == null ? 'controlo' : 'direccao')
      const novo = com(p, r.patch)
      expect(aviso(novo)).toEqual([])
      expect(planMissionFromProject(novo, OPTS).blocks?.length || 1).toBe(r.flights)
    }
    expect([...vistos].sort()).toEqual(['controlo', 'direccao'])
  })

  it('a direcção só se propõe quando nenhum controlo resolve', () => {
    const r = casos.map((p) => [p, linkFlights(p, OPTS)]).filter(([, x]) => x?.angle != null)
    for (const [p] of r)
      for (const patch of [
        ...[4, 3, 2].map((magControlEvery) => ({ magControlEvery })),
        ...[5, 4, 3, 2].map((n) => ({ magControlEvery: n, magCornerControl: true })),
      ])
        expect(aviso(com(p, patch))).toHaveLength(1)
  })

  it('com a direcção das estruturas indicada, não propõe linhas oblíquas a elas', () => {
    for (const p of casos)
      for (const magStrikeDeg of [0, 45, 80]) {
        const r = linkFlights(com(p, { magStrikeOn: true, magStrikeDeg }), OPTS)
        if (r?.angle != null)
          expect(angleToStrike(r.angle, magStrikeDeg)).toBeGreaterThanOrEqual(60)
      }
  })

  it('não propõe nada quando os voos estão ligados ou falta activar uma das ligações', () => {
    expect(linkFlights(projecto(quadrado(0, 0, 900), {}), OPTS)).toBeNull()
    expect(linkFlights(com(casos[0], { magControlEvery: 0 }), OPTS)).toBeNull()
    expect(linkFlights(com(casos[0], { magOverlapLines: 0 }), OPTS)).toBeNull()
  })

  it('um aviso que fica mais leve não conta como novo, e o que se agrava conta', () => {
    const w = (...codes) => codes.map((code) => ({ level: 'warn', code }))
    const novos = (antes, depois) => newCodes('warn', w(...antes), w(...depois))
    for (const [leve, pior] of [
      ['mag-control-few', 'mag-control-wide'],
      ['block-vlos', 'block-vlos-split'],
    ]) {
      expect(novos([pior], [leve])).toEqual([])
      expect(novos([leve], [pior])).toEqual([pior])
      expect(novos([pior], [leve, leve])).toEqual([leve])
    }
  })

  it('o botão existe só com proposta; senão abre os parâmetros de voo', () => {
    const faz = (canLinkFlights) =>
      preflightActionsFor(
        { code: 'mag-flights-unlinked-active' },
        { missionMode: 'area', canLinkFlights },
      )
    expect(faz(true)).toEqual([{ do: 'link-flights' }])
    expect(faz(false)).toMatchObject([{ do: 'open', place: { card: 'voo' } }])
  })
})
