// Projectos com celulas desligadas ou bases a mao gravadas so com o numero, sem
// a divisao a que se referem (versoes anteriores): a divisao de entao nao se
// refaz. Abrem com a de agora, sem essas escolhas, e uma nota pede para as fazer
// outra vez (#222). As que trazem a sua divisao ficam como estavam. Nos hooks
// verdadeiros.
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import { afterEach, describe, expect, test } from 'vitest'
import { comDisposicao } from '../lib/disposicao.mjs'
import { abrirSessao } from '../lib/sessao.mjs'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { switchKind } from '../../src/mission/modeMemory.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lat0 = 38.7
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [-8 + x / mLon, lat0 + y / M_PER_DEG_LAT]
const rect = (w, h, x = 0, y = 0) => [em(x, y), em(x + w, y), em(x + w, y + h), em(x, y + h)]
const bases = [
  { id: 'a', label: 'A', point: em(300, 300), radiusM: null },
  { id: 'b', label: 'B', point: em(2200, 1700), radiusM: null },
]
const projecto = (mais = {}) => ({
  version: 2,
  appVersion: '1.6.0',
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { batteryId: null, usefulMin: 22 },
  params: { altitude: 80, speed: 12, angle: 20 },
  ring: rect(2500, 2000),
  areaOrigin: 'draw',
  bases,
  ...mais,
  split: { mode: 'lines', tileOrientationAuto: true, mosaic: 3, ...(mais.split ?? {}) },
})
/** O mesmo, gravado pela 1.6.0. */
const antigo = (mais = {}) => projecto({ ...mais, split: { mosaic: 2, ...(mais.split ?? {}) } })

const valida = new Ajv2020({ allErrors: true }).compile(
  JSON.parse(
    readFileSync(new URL('../../public/schema/project-v3.schema.json', import.meta.url), 'utf8'),
  ),
)
/** Os erros do ficheiro no esquema, ou null. */
const esquema = (f) => (valida(f) ? null : valida.errors)

let sessao = null
const abrir = async (p) => {
  await sessao?.fechar()
  sessao = await abrirSessao()
  await sessao.abrir(p)
  expect(sessao.project.projectError).toBeNull()
  return sessao
}
const modo = (s, mode) => s.act(() => s.geom.setSplitParam('mode', mode))
const avisos = (p) => planMissionFromProject(normalizeProject(p)).warnings
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})

describe('escolhas sem a sua divisão: abre com a de agora, e di-lo', () => {
  const escolhas = {
    'blocos desligados': { disabledTiles: [0, 1, 5] },
    'bases à mão': { blockBase: { 1: 'b', 3: 'b' } },
    'as duas': { disabledTiles: [0, 1, 5], blockBase: { 1: 'b', 3: 'b' } },
  }
  const modos = ['lines', 'none', 'area', 'tiles', 'battery']
  const casos = modos.flatMap((m) =>
    Object.keys(escolhas).flatMap((e) => [undefined, 2, 3].map((g) => [m, e, g])),
  )
  test.each(casos)('«%s», %s, mosaico %s', async (mode, qual, mosaic) => {
    const p = projecto({ split: { mode, mosaic }, ...escolhas[qual] })
    const limpo = await abrir(projecto({ split: { mode } }))
    expect(limpo.project.divisionNote).toBeNull()
    const [tiles, basesDe] = [limpo.geom.tiles, limpo.bases()]
    const s = await abrir(p)
    expect(s.project.divisionNote).toBe('dropped')
    expect(s.project.choicesNote).toBe(false)
    expect(s.geom.tiles).toEqual(tiles)
    expect(s.geom.disabledTiles.size).toBe(0)
    expect(s.area.blockBase).toEqual({})
    expect(s.bases()).toEqual(basesDe)
    expect(avisos(p)).toEqual([{ code: 'division-dropped' }])
    // a nota fica com o projecto ate se dispensar, e entao nao volta
    const f = s.gravado()
    expect(esquema(f)).toBeNull()
    expect(f).toMatchObject({ divisionNote: 'dropped', disabledTiles: [], blockBase: {} })
    const r = await abrir(f)
    expect(r.project.divisionNote).toBe('dropped')
    expect(r.gravado()).toEqual(f)
    await r.act(() => r.project.dismissDivisionNote())
    expect(r.gravado().divisionNote).toBeUndefined()
    const t = await abrir(r.gravado())
    expect(t.project.divisionNote).toBeNull()
    expect(t.gravado()).toEqual(r.gravado())
  })

  test('na «Bateria» antiga os quadrados dão lugar aos blocos de agora, mesmo sem escolhas', async () => {
    const p = antigo({ split: { mode: 'battery' } })
    const agora = await abrir(projecto({ split: { mode: 'battery' } }))
    const { tiles, blockSizes } = agora.geom
    expect(blockSizes).not.toBeNull()
    const s = await abrir(p)
    expect(s.geom.tiles).toEqual(tiles)
    expect(s.project.divisionNote).toBe('redone')
    expect(s.gravado().split.mosaic).toBe(4)
    expect(avisos(p)).toEqual([{ code: 'division-redone' }])
    // fora de uma divisao em celulas, nada mudou
    expect(avisos(antigo())).toEqual([])
  })

  test('a disposição por escolher das versões intermédias (`by`) sai também', () => {
    const um = { key: 't1:x', ring: rect(2500, 2000), cells: [{ id: 1, ring: rect(500, 500) }] }
    const p = projecto({ disabledTiles: [1], disabledTilesLayout: { by: { tiles: um } } })
    expect(esquema(p)).toBeNull()
    const n = normalizeProject(p)
    expect(n.disabledTiles.size).toBe(0)
    expect(n.disabledTilesLayout).toBeUndefined()
    expect(n.divisionNote).toBe('dropped')
  })

  test('só saem as que não trazem a divisão', () => {
    const boa = comDisposicao(projecto({ split: { mode: 'tiles' }, disabledTiles: [1, 2] }))
    const n = normalizeProject({ ...boa, blockBase: { 1: 'b' } })
    expect([...n.disabledTiles]).toEqual([1, 2])
    expect(n.blockBase).toEqual({})
    expect(n.divisionNote).toBe('dropped')
  })

  test('sem área não há divisão nem nota', () => {
    const n = normalizeProject(projecto({ ring: null, disabledTiles: [1] }))
    expect(n.disabledTiles.size).toBe(0)
    expect(n.divisionNote).toBeUndefined()
  })

  test('uma escolha nova grava-se com a nota por dispensar, e volta com ela', async () => {
    const s = await abrir(antigo({ split: { mode: 'tiles' }, disabledTiles: [1] }))
    await s.act(() => s.geom.toggleTile(3))
    const r = await abrir(s.gravado())
    expect([...r.geom.disabledTiles]).toEqual([3])
    expect(r.project.divisionNote).toBe('dropped')
    await r.act(() => r.geom.clearAll())
    expect(r.project.divisionNote).toBeNull()
  })

  test('as células de uma grelha vêm no projecto: as bases são as delas, e ficam', async () => {
    const partes = { cells: [rect(1250, 2000), rect(1250, 2000, 1250)], blockBase: { 2: 'a' } }
    const anchor = { center: em(500, 500), length: 1000, width: 1000, cols: 2, rows: 2 }
    for (const mais of [partes, { areaOrigin: 'anchor', anchor, blockBase: { 2: 'a' } }]) {
      const p = antigo(mais)
      expect(avisos(p)).toEqual([])
      const s = await abrir(p)
      expect(s.area.blockBase).toEqual({ 2: 'a' })
      expect(s.area.manualLost).toBe(0)
      expect(s.project.divisionNote).toBeNull()
      const r = await abrir(s.gravado())
      expect(r.area.blockBase).toEqual({ 2: 'a' })
    }
    // uma ancora de uma so celula nao e uma grelha
    const uma = { areaOrigin: 'anchor', anchor: { ...anchor, cols: 1, rows: 1 } }
    expect(normalizeProject(antigo({ ...uma, blockBase: { 2: 'a' } })).divisionNote).toBe('dropped')
  })
})

describe('gravadas com a sua divisão', () => {
  const quais = [0, 1, 5]
  test.each([
    ['ângulo', { angle: 65 }],
    ['altitude', { altitude: 50 }],
    ['velocidade', { speed: 6 }],
  ])('mudar %s antes de gravar: ao voltar, o mesmo que sem reabrir', async (_, mudar) => {
    for (const cell of ['battery', 'tiles']) {
      const s = await abrir(comDisposicao(projecto({ disabledTiles: quais }), cell))
      expect(s.project.divisionNote).toBeNull()
      await s.act(() => s.setParams((p) => ({ ...p, ...mudar })))
      const f = s.gravado()
      await modo(s, cell)
      const [naSessao, falta] = [[...s.geom.disabledTiles], s.geom.disabledGap]
      expect(naSessao.length).toBeGreaterThan(0)
      const r = await abrir(f)
      await modo(r, cell)
      expect([...r.geom.disabledTiles]).toEqual(naSessao)
      expect(r.geom.disabledGap).toEqual(falta)
    }
  })

  test('na «Bateria» com os quadrados de uma versão intermédia, passam por sobreposição', async () => {
    const mao = { mode: 'battery', tileOrientationAuto: false, tileOrientation: 0 }
    const p = comDisposicao(projecto({ split: mao, disabledTiles: [0, 1, 2, 3, 4, 5] }))
    const s = await abrir({ ...p, split: { mode: 'battery', mosaic: 2 } })
    expect(s.geom.disabledTiles.size).toBeGreaterThan(0)
    expect(s.project.divisionNote).toBe('redone')
  })

  test('um número que a divisão não tem: ficam os outros, e o que falta diz-se', async () => {
    const p = comDisposicao(projecto({ split: { mode: 'battery' }, disabledTiles: [0, 5] }))
    const s = await abrir({ ...p, disabledTiles: [0, 5, 400] })
    expect([...s.geom.disabledTiles]).toEqual([0, 5])
    expect(s.geom.disabledGap.takenM2).toBe(0)
    expect(s.geom.disabledGap.backM2).toBeGreaterThan(1e4)
    expect(s.gravado().disabledTiles).toEqual([0, 5])
    await s.act(() => s.geom.dismissDisabledGap())
    expect(s.geom.disabledGap).toBeNull()
    for (const mode of ['battery', 'lines']) {
      const b = comDisposicao(projecto({ split: { mode }, blockBase: { 1: 'b' } }))
      const r = await abrir({ ...b, blockBase: { 1: 'b', 99: 'b' } })
      expect(r.area.manualLost).toBe(1)
      expect(r.gravado().blockBaseLayout.cells.map((c) => c.id)).toEqual([1])
    }
  })
})

// As versoes intermedias refaziam a divisao de entao e gravavam as escolhas com
// ela, por confirmar: essas mantem-se, com o pedido
describe('escolhas por confirmar (`confirmChoices`)', () => {
  const pedido = (mais, mode) => ({
    ...comDisposicao(projecto({ ...mais, split: { mode } })),
    confirmChoices: true,
  })
  const nova = () => {
    const longe = rect(900, 900, 20000)
    return {
      name: 'outra.geojson',
      text: async () => JSON.stringify({ type: 'Polygon', coordinates: [[...longe, longe[0]]] }),
    }
  }

  test('pede até o operador responder', async () => {
    const p = pedido({ blockBase: { 1: 'b', 3: 'b' } }, 'lines')
    expect(avisos(p)).toEqual([{ code: 'choices-unconfirmed' }])
    const s = await abrir(p)
    expect(s.project.choicesNote).toBe(true)
    expect(s.gravado().confirmChoices).toBe(true)
    await s.act(() => s.project.dismissChoicesNote())
    expect(s.gravado().confirmChoices).toBeUndefined()
    const t = await abrir(s.gravado())
    expect(t.project.choicesNote).toBe(false)
    expect(t.area.blockBase).toEqual({ 1: 'b', 3: 'b' })
  })

  test('a área substituída cala o aviso, e um Ctrl+Z repõe-no com as escolhas', async () => {
    const s = await abrir(pedido({ blockBase: { 1: 'b' }, disabledTiles: [1] }, 'tiles'))
    expect(s.project.choicesNote).toBe(true)
    await s.act(() => s.geom.handleImportFile(nova()))
    // as bases ficam a mais de 5 km da area nova: ficam onde estao
    await s.act(() => s.importCheck.question.answer('yes'))
    expect(s.area.blockBase).toEqual({})
    expect(s.project.choicesNote).toBe(false)
    expect(s.gravado().confirmChoices).toBeUndefined()
    await s.act(() => s.geom.undoEdit())
    expect(s.gravado().blockBase).toEqual({ 1: 'b' })
    expect(s.project.choicesNote).toBe(true)
    // respondido, nem o Ctrl+Z o traz
    await s.act(() => s.project.dismissChoicesNote())
    await s.act(() => s.geom.handleImportFile(nova()))
    await s.act(() => s.importCheck.question.answer('yes'))
    await s.act(() => s.geom.undoEdit())
    expect(s.project.choicesNote).toBe(false)
  })

  test('uma escolha feita depois é do operador', async () => {
    const s = await abrir(pedido({ disabledTiles: [1] }, 'tiles'))
    expect(s.project.choicesNote).toBe(true)
    await s.act(() => s.geom.restoreAllTiles())
    expect(s.project.choicesNote).toBe(false)
    await s.act(() => s.geom.toggleTile(3))
    expect(s.project.choicesNote).toBe(false)
    expect(s.gravado().confirmChoices).toBeUndefined()
  })

  test('retiradas as bases, também', async () => {
    const s = await abrir(pedido({ blockBase: { 1: 'b' } }, 'lines'))
    expect(s.project.choicesNote).toBe(true)
    await s.act(() => s.actions.removeBaseById('b'))
    expect(s.project.choicesNote).toBe(false)
  })

  test('só se grava e só se lê com escolhas a que se refira', () => {
    const base = { split: { mode: 'lines' }, bases, confirmChoices: true }
    const g = (o) => JSON.parse(JSON.stringify(serializeProject({ ...base, ...o })))
    expect(g({ blockBase: { 1: 'a' } }).confirmChoices).toBe(true)
    expect(g({ blockBase: {} }).confirmChoices).toBeUndefined()
    const com = pedido({ blockBase: { 1: 'b' } }, 'lines')
    expect(normalizeProject(com).confirmChoices).toBe(true)
    expect(normalizeProject({ ...com, blockBase: {} }).confirmChoices).toBeUndefined()
    for (const outra of [false, 'sim'])
      expect(normalizeProject({ ...com, confirmChoices: outra }).confirmChoices).toBeUndefined()
  })
})

describe('o ficheiro lido', () => {
  test('sem «linhas de controlo a cada», vale a omissão do painel; gravado, o que lá está', () => {
    const R3 = { drone: { aircraftId: 'M300RTK', payloadId: 'R3' } }
    const de = (params) => planMissionFromProject(normalizeProject(projecto({ ...R3, params })))
    expect(de({ altitude: 40 }).params.magControlEvery).toBe(DEFAULT_PARAMS.magControlEvery)
    expect(DEFAULT_PARAMS.magControlEvery).toBe(5)
    expect(de({ altitude: 40, magControlEvery: 8 }).params.magControlEvery).toBe(8)
  })

  test('a bateria do outro lado vai e volta, e o esquema aceita-a', () => {
    const agora = {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1', rtk: true },
      params: DEFAULT_PARAMS,
      splitMode: 'battery',
      terrainFollow: { enabled: false, tolerance: 5 },
      battery: { aircraftId: 'M300RTK', batteryId: 'tb60', usefulMin: 21 },
      areaRing: rect(2500, 2000),
    }
    const { memory } = switchKind(agora, true, null)
    const estado = normalizeProject(projecto())
    const g = JSON.parse(JSON.stringify(serializeProject({ ...estado, modeMemory: memory })))
    expect(esquema(g)).toBeNull()
    expect(normalizeProject(g).modeMemory.battery).toEqual(agora.battery)
    const lida = (battery) =>
      normalizeProject({ ...g, modeMemory: { ...g.modeMemory, battery } }).modeMemory.battery
    expect(lida({ batteryId: ' ', usefulMin: null })).toEqual({
      aircraftId: 'M300RTK',
      batteryId: null,
      usefulMin: null,
    })
    // um tempo util fora do intervalo segue o do equipamento
    expect(lida({ batteryId: 7, usefulMin: 9e9 }).usefulMin).toBeNull()
    expect(lida('x')).toBeUndefined()
  })
})
