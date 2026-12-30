/**
 * A sobreposição entre voos do magnetómetro só existe por «Linhas» e por «Blocos». Nas outras
 * divisões o aviso de voos por ligar diz o que resolve ali, e a missão não muda.
 */
import { describe, expect, it } from 'vitest'
import { magnetometerInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { overlapUnused } from '../../src/mission/magnetometer.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { splitPatch } from '../../src/mission/plannedSplit.js'
import { preflightActionsFor } from '../../src/mission/preflightActions.js'
import DICT from '../../src/i18n/dict.preflight.js'
import { missao } from '../lib/calibracao-em-celulas.mjs'
import { campanha, planear, quadrado } from '../lib/medir-voos-fixos.mjs'

// `battery`: os quadrados com que ficam os projectos com voos feitos (settleDivision). Os
// outros dividem-se em «Blocos», e a sobreposição volta a contar (bateria-ligada.test.mjs)
const CAMPO = quadrado(0, 0, 1200)
const plano = async (
  mode,
  { controlo = 0, sobreposicao = 1, grelha = false, kept = true } = {},
) => {
  const params = {
    ...{ magCalibration: false, manualSpacing: 40 },
    ...{ magControlEvery: controlo, magOverlapLines: sobreposicao },
  }
  const { com } = missao(0, 'none', { grelha: true })
  const p = grelha
    ? { ...com, params: { ...com.params, ...params } }
    : campanha({
        campo: CAMPO,
        params,
        split: { mode, tileSize: 400, maxAreaHa: 25, ...(kept ? { keptCells: true } : {}) },
      })
  return planear(p, { vlosM: 1000 })
}
const avisos = ({ m }, grid = false) =>
  preflightArea({
    ...{ plan: m.planOk, blocks: m.blocks },
    magnetometer: magnetometerInput({
      ...{ sensorType: m.sensor.type, params: m.params, speed: m.speed, spacingM: m.spacingM },
      ...{ plan: m.planOk, blocks: m.blocks, terrainResult: null, toleranceM: 5 },
      ...{ ring: m.ring, splitMode: m.splitUsed.mode, grid },
    }),
  }).filter((i) => i.code.startsWith('mag-flights-unlinked'))
const rotas = ({ m }) => JSON.stringify(m.blocks.map((b) => b.waypoints))
const faz = (code, canSplitBattery = true) =>
  preflightActionsFor({ code }, { missionMode: 'area', canSplitBattery })

describe('sobreposição entre voos onde não tem efeito', () => {
  it('diz onde não entra, e porquê', () => {
    expect(['lines', 'blocks', 'none'].map((m) => overlapUnused(m, false))).toEqual([
      null,
      null,
      null,
    ])
    expect(['battery', 'tiles', 'area'].map((m) => overlapUnused(m, false))).toEqual([
      'kept',
      'cells',
      'area',
    ])
    // com uma grelha importada, a divisão escolhida não conta
    for (const m of ['none', 'lines', 'blocks', 'battery'])
      expect(overlapUnused(m, true)).toBe('grid')
  })

  it.each([
    ['battery', {}],
    ['tiles', {}],
    ['area', {}],
    ['none', { grelha: true }],
  ])('%s: ligá-la não muda uma rota', async (mode, o) => {
    const [com, sem] = [await plano(mode, o), await plano(mode, { ...o, sobreposicao: 0 })]
    expect(com.m.blocks.length).toBeGreaterThan(1)
    expect(rotas(com)).toBe(rotas(sem))
  })

  it.each([
    ['battery', 'mag-flights-unlinked-kept', {}],
    ['tiles', 'mag-flights-unlinked-cells', {}],
    ['area', 'mag-flights-unlinked-area', {}],
    ['none', 'mag-flights-unlinked-grid', { grelha: true }],
    ['lines', 'mag-flights-unlinked', { sobreposicao: 0 }],
  ])('%s: o aviso é %s', async (mode, code, o) => {
    const p = await plano(mode, o)
    const [aviso, ...mais] = avisos(p, Boolean(o.grelha))
    expect(mais).toEqual([])
    expect(aviso).toMatchObject({
      ...{ level: 'warn', code },
      params: { n: p.m.blocks.length, groups: p.m.blocks.length },
    })
  })

  it('o que o aviso manda fazer resolve: controlo por área, «Bateria» com controlo nas células', async () => {
    expect(avisos(await plano('area', { controlo: 5 }))).toEqual([])
    // o botão das células e o do cartão 3 por área: «Bateria», sem os quadrados de antes
    expect(avisos(await plano('battery', { controlo: 5, kept: false }))).toEqual([])
    for (const mode of ['tiles', 'area'])
      expect(splitPatch({ mode, keptCells: true }, { mode: 'battery' }).keptCells).toBeUndefined()
    // e as linhas de controlo não chegam para ligar células
    for (const controlo of [1, 3, 5, 10])
      expect(avisos(await plano('battery', { controlo }))).toHaveLength(1)
    expect(avisos(await plano('none', { controlo: 5, grelha: true }), true)).toHaveLength(1)
  })

  it('as acções: «Bateria» nas células, as linhas de controlo por área, nenhum botão com grelha', () => {
    expect(faz('mag-flights-unlinked-cells')).toEqual([{ do: 'split-battery' }])
    expect(faz('mag-flights-unlinked-kept')).toEqual([{ do: 'split-battery' }])
    expect(faz('mag-flights-unlinked-area')).toMatchObject([
      { do: 'open', place: { card: 'voo', drawer: true } },
    ])
    expect(faz('mag-flights-unlinked-grid', false)).toMatchObject([{ do: 'open' }])
  })

  it('nenhum destes textos manda ligar a sobreposição nem acrescentar só controlo nas células', () => {
    const texto = (code) => DICT[`preflight.${code}`].pt
    for (const c of ['cells', 'kept', 'area', 'grid'])
      expect(texto(`mag-flights-unlinked-${c}`)).not.toMatch(/Active a sobreposição/)
    expect(texto('mag-flights-unlinked-cells')).toMatch(/«Bateria»/)
    // já em «Bateria», manda carregar no botão que refaz a divisão
    expect(texto('mag-flights-unlinked-kept')).toMatch(/«Dividir de novo»/)
    expect(texto('mag-flights-unlinked-area')).toMatch(/linhas de controlo/)
  })
})
