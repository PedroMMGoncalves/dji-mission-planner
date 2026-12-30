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

  // as versões anteriores não punham em células nem a figura nem as linhas nos dois sentidos
  const GRELHA = [0, 700].map((x) =>
    [
      [x, 0],
      [x + 700, 0],
      [x + 700, 900],
      [x, 900],
    ].map(P),
  )
  const grelha = {
    ring: [
      [0, 0],
      [1400, 0],
      [1400, 900],
      [0, 900],
    ].map(P),
    cells: GRELHA,
  }
  const deAntes = (split, params, mais) => {
    const p = antigo(params)
    return { ...p, ...mais, split: { ...p.split, ...split }, checklist: FEITO }
  }
  it.each([
    ['«Bateria»', { mode: 'battery' }, {}],
    ['«Quadrícula»', { mode: 'tiles', tileSize: 400 }, {}],
    ['uma grelha importada', { mode: 'none' }, grelha],
  ])('%s: abre com os mesmos voos, linhas, rótulos e bases', async (_, split, mais) => {
    const bases = () => s.area.blocks.map((b) => s.area.baseLayout.byBlock[b.id].baseId)
    const tudo = () => ({ linhas: cortes(), nomes: rotulos(), bases: bases() })
    const sem = { magCalibration: false, magReciprocal: false }
    storeChecklist('sessao', FEITO)
    await s.abrir(deAntes(split, sem, mais))
    const voado = tudo()
    expect(voado.linhas.length).toBeGreaterThan(1)
    await s.abrir(deAntes(split, { magReciprocal: true }, mais))
    expect(s.geom.split.keptCells).toBe(true)
    expect(tudo()).toEqual(voado)
    expect(s.preflight().map((i) => i.code)).toEqual(
      expect.arrayContaining(['mag-cal-kept', 'mag-reciprocal-kept']),
    )
    // marcar e desmarcar um voo não muda o plano, nem reabrir o que se gravou
    const [nome] = voado.nomes
    await s.act(() => s.dia.mark(nome))
    expect(tudo()).toEqual(voado)
    await s.abrir({ ...s.gravado(), checklist: undefined })
    expect(tudo()).toEqual(voado)
    // «Dividir de novo» inclui-os
    await s.act(() => s.geom.linkFlights())
    if (s.flown.question) await s.act(() => s.flown.answer(true))
    expect(s.geom.split.keptCells).toBeUndefined()
    expect(s.area.blocks.filter((b) => b.calibrationOnly)).toHaveLength(1)
    const { plan, blocks } = s.area
    const tipos = lineTable(plan, { blocks, overshootM: 0 }).map((l) => l.type)
    expect(tipos.filter((x) => x === 'reciprocal')).toHaveLength(2)
    const codigos = s.preflight().map((i) => i.code)
    expect(codigos).not.toContain('mag-cal-kept')
    expect(codigos).not.toContain('mag-reciprocal-kept')
  })

  it('«Quadrícula» sem voos feitos inclui-os como agora, sem falar de voos ligados', async () => {
    const p = deAntes({ mode: 'tiles', tileSize: 400 }, { magReciprocal: true }, {})
    await s.abrir({ ...p, checklist: undefined })
    expect(s.geom.split.keptCells).toBeUndefined()
    expect(s.area.blocks.filter((b) => b.calibrationOnly)).toHaveLength(1)
    expect(s.project.divisionNote ?? null).toBeNull()
  })

  it('o Ctrl+Z de uma base não desfaz a divisão que se escolheu depois', async () => {
    storeChecklist('sessao', FEITO)
    await s.abrir(antigo())
    const { id, point } = s.basesState.bases[0]
    await s.act(() => s.actions.handleBaseDrag(id, P([100, 100])))
    await s.act(() => s.geom.setSplitParam('mode', 'lines'))
    await s.act(() => s.geom.setSplitParam('mode', 'battery'))
    const linhas = cortes()
    await s.act(() => s.geom.undoEdit())
    expect(s.basesState.bases[0].point).toEqual(point)
    expect(s.geom.split.keptCells).toBeUndefined()
    expect(s.geom.splitUsed.mode).toBe('blocks')
    expect(cortes()).toHaveLength(linhas.length)
  })

  it('apagar a área e desfazer repõe as células de antes', async () => {
    storeChecklist('sessao', FEITO)
    await s.abrir(antigo())
    const linhas = cortes()
    await s.act(() => s.geom.clearAll())
    if (s.flown.question) await s.act(() => s.flown.answer(true))
    expect(s.geom.split.keptCells).toBeUndefined()
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.split.keptCells).toBe(true)
    expect(cortes()).toEqual(linhas)
    await s.act(() => s.geom.redoEdit())
    expect(s.geom.split.keptCells).toBeUndefined()
  })

  it('escolher outra divisão e voltar a «Bateria» já é a de agora', async () => {
    storeChecklist('sessao', FEITO)
    await s.abrir(antigo())
    await s.act(() => s.geom.setSplitParam('mode', 'lines'))
    await s.act(() => s.geom.setSplitParam('mode', 'battery'))
    expect(s.geom.splitUsed.mode).toBe('blocks')
  })
})
