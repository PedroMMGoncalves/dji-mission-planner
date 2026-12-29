/**
 * A «Bateria» do magnetómetro no painel, pelos hooks verdadeiros: os voos são os de
 * planFromProject, e um projecto anterior abre com a divisão que os voos feitos deixam,
 * também quando só o browser os sabe e depois de recarregar a página.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checklistStorageKey } from '../../src/data/checklistStore.js'
import { DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { flightGroups, lineTable } from '../../src/mission/magnetometer.js'
import { PROJECT_STORAGE_KEY, normalizeProject } from '../../src/mission/project.js'
import { storeChecklist } from '../../src/hooks/useFlightLog.js'
import { P, campanha, planear } from '../lib/medir-voos-fixos.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

let s
beforeEach(async () => {
  s = await abrirSessao()
})
afterEach(async () => {
  await s.fechar()
  storeChecklist('sessao', {})
})

const missao = (split, params = {}) => campanha({ missionName: 'sessao', split, params })
/** Como a versão anterior o gravou. */
const antigo = (params) => {
  const { split, ...resto } = JSON.parse(JSON.stringify(missao({ mode: 'battery' }, params)))
  return { version: 3, ...resto, split: { ...DEFAULT_SPLIT, ...split, mosaic: 3 } }
}
const cortes = () => s.area.blocks.map((b) => b.lines)
const rotulos = () => s.area.blocks.map((b) => s.area.baseLayout.byBlock[b.id].flightLabel)
const grupos = (plan, blocks) => flightGroups(lineTable(plan, { blocks, overshootM: 0 })).length
const FEITO = { voos: [{ n: 'A-1', fim: '10:00' }] }

describe('«Bateria» com o magnetómetro, no painel', () => {
  it('dá os voos de planFromProject, e a área edita-se pelos vértices', async () => {
    await s.abrir({ version: 3, ...missao({ mode: 'battery', mosaic: 4 }) })
    expect(s.geom.split.mode).toBe('battery')
    expect(s.geom.splitUsed.mode).toBe('blocks')
    expect(s.geom.verticesEditable).toBe(true)
    const { m } = await planear(normalizeProject(s.gravado()))
    expect(cortes()).toEqual(m.blocks.map((b) => b.lines))
    expect(s.gravado().split.mode).toBe('battery')
  })

  it('leva a figura de calibração e as linhas nos dois sentidos, com os voos ligados', async () => {
    await s.abrir({
      version: 3,
      ...missao({ mode: 'battery', mosaic: 4 }, { magReciprocal: true, magControlEvery: 5 }),
    })
    const { blocks, plan } = s.area
    expect(blocks.filter((b) => b.calibrationOnly)).toHaveLength(1)
    const linhas = lineTable(plan, { blocks, overshootM: 0 }).map((l) => l.type)
    expect(linhas.filter((x) => x === 'reciprocal')).toHaveLength(2)
    expect(grupos(plan, blocks)).toBe(1)
    const codigos = s.preflight().map((i) => i.code)
    expect(codigos.filter((c) => /^mag-(flights-unlinked|cal-cells|reciprocal-m)/.test(c))).toEqual(
      [],
    )
  })

  it('com a área em duas partes por ligar, o preflight di-lo', async () => {
    // duas metades com uma zona a não levantar pelo meio, de lado a lado
    const campo = [
      [0, 0],
      [1400, 0],
      [1400, 1000],
      [0, 1000],
    ]
    const faixa = [
      [-50, 400],
      [1450, 400],
      [1450, 600],
      [-50, 600],
    ].map(P)
    await s.abrir({
      version: 3,
      ...missao({ mode: 'battery', mosaic: 4 }, { magCalibration: false, angle: 90 }),
      ring: campo.map(P),
      holes: [faixa],
    })
    const n = grupos(s.area.plan, s.area.blocks)
    const avisos = s.preflight().filter((i) => /^mag-flights-unlinked/.test(i.code))
    expect(avisos.length > 0).toBe(n > 1)
  })
})

describe('um projecto anterior, no painel', () => {
  it('com os voos feitos só no browser fica com os quadrados, e recarrega igual', async () => {
    storeChecklist('sessao', FEITO)
    await s.abrir(antigo())
    expect(s.geom.split.keptCells).toBe(true)
    expect(s.geom.splitUsed.mode).toBe('battery')
    expect(s.project.divisionNote ?? null).toBeNull()
    const [linhas, nomes] = [cortes(), rotulos()]
    expect(linhas.length).toBeGreaterThan(1)

    // recarregar: a gravação automática, desta versão ou da anterior, e a mesma checklist
    const chave = checklistStorageKey('sessao', (k) => localStorage.getItem(k))
    const registo = { [chave]: localStorage.getItem(chave) }
    for (const p of [s.gravado(), antigo()]) {
      await s.fechar()
      s = await abrirSessao({ stored: { ...registo, [PROJECT_STORAGE_KEY]: JSON.stringify(p) } })
      expect(cortes()).toEqual(linhas)
      expect(rotulos()).toEqual(nomes)
    }
    // e sem ela, a gravação da versão anterior abre com os voos ligados
    await s.fechar()
    s = await abrirSessao({ stored: { [PROJECT_STORAGE_KEY]: JSON.stringify(antigo()) } })
    expect(s.geom.splitUsed.mode).toBe('blocks')
    expect(s.project.divisionNote).toBe('linked')
  })

  it('sem voos feitos abre com os voos ligados, e diz-se', async () => {
    await s.abrir(antigo())
    expect(s.geom.splitUsed.mode).toBe('blocks')
    expect(s.project.divisionNote).toBe('linked')
    expect(grupos(s.area.plan, s.area.blocks)).toBe(1)
  })

  it('«Dividir de novo» pergunta, liga os voos, e o Ctrl+Z repõe os quadrados', async () => {
    storeChecklist('sessao', FEITO)
    await s.abrir(antigo())
    const linhas = cortes()
    // dois voos feitos deste plano, com o bloco que o registo guarda
    const voos = s.area.blocks.filter((b) => !b.calibrationOnly).slice(0, 2)
    for (const b of voos) await s.act(() => s.dia.mark(s.area.baseLayout.byBlock[b.id].flightLabel))
    await s.act(() => s.geom.linkFlights())
    expect(s.flown.question).toBeTruthy()
    await s.act(() => s.flown.answer(true))
    expect(s.geom.splitUsed.mode).toBe('blocks')
    expect(cortes()).not.toEqual(linhas)
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.split.keptCells).toBe(true)
    expect(cortes()).toEqual(linhas)
  })

  it('escolher outra divisão e voltar a «Bateria» já é a de agora', async () => {
    storeChecklist('sessao', FEITO)
    await s.abrir(antigo())
    await s.act(() => s.geom.setSplitParam('mode', 'lines'))
    await s.act(() => s.geom.setSplitParam('mode', 'battery'))
    expect(s.geom.splitUsed.mode).toBe('blocks')
  })
})
