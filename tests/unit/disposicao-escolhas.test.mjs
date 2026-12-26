// As escolhas do operador na divisao em blocos (a base atribuida a mao e as
// celulas desligadas) guardam-se com a disposicao em que foram feitas (#192):
// reabrir um projecto, mudar de divisao ou recarregar o relevo a meio da
// sessao nao as passa para outro voo nem estraga o ficheiro. Nos hooks
// verdadeiros, com os seus efeitos (tests/lib/sessao.mjs).
import { afterEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { choicesToConfirm, normalizeProject, serializeProject } from '../../src/mission/project.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { followArea, layoutToSave, manualFor } from '../../src/mission/splitChoices.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lat0 = 38.7
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [-8 + x / mLon, lat0 + y / M_PER_DEG_LAT]
const rect = (w, h, x = 0, y = 0) => [em(x, y), em(x + w, y), em(x + w, y + h), em(x, y + h)]

/** Ondas de 70 m: com elas o corte por linhas da mais voos do que em planta. */
const relevo = {
  elevationAt: (lon, lat) => {
    const x = (lon + 8) * mLon
    const y = (lat - lat0) * M_PER_DEG_LAT
    return 300 + 70 * Math.sin((x / 400) * 6.28) * Math.cos((y / 400) * 5)
  },
  bbox: [-9, 37.7, -7, 39.7],
  source: 'file',
  resolutionM: 10,
}
const bases = [
  { id: 'a', label: 'A', point: em(300, 300), radiusM: null },
  { id: 'b', label: 'B', point: em(2200, 1700), radiusM: null },
]
const projecto = (mais = {}) => ({
  version: 2,
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { batteryId: null, usefulMin: 22 },
  params: { altitude: 80, speed: 12, angle: 20 },
  ring: rect(2500, 2000),
  areaOrigin: 'draw',
  bases,
  ...mais,
  split: {
    mode: 'tiles',
    tileSize: 500,
    tileOrientationAuto: true,
    mosaic: 3,
    ...(mais.split ?? {}),
  },
})
const linhas = projecto({
  battery: { batteryId: null, usefulMin: 18 },
  split: { mode: 'lines' },
  terrainFollow: { enabled: true, tolerance: 5 },
})
const outra = (id) => (id === 'a' ? 'b' : 'a')

let sessao = null
const abrir = async (p, opts) => {
  sessao = await abrirSessao(opts)
  await sessao.abrir(p)
  expect(sessao.project.projectError).toBeNull()
  return sessao
}
/** Passa blocos para uma base, como o clique com ela seleccionada. */
const atribuir = async (s, blocos, base) => {
  await s.act(() => s.basesState.setSelectedBaseId(base))
  for (const id of blocos) await s.act(() => s.actions.handleBlockClick(id))
  await s.act(() => s.basesState.setSelectedBaseId(null))
}
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})

/** «Linhas» com relevo, com um em cada tres voos na outra base. */
async function comLinhasAtribuidas() {
  const s = await abrir(linhas, { terrain: relevo })
  const auto = s.bases()
  const ids = Object.keys(auto).map(Number)
  const mudar = ids.filter((id) => id % 3 === 1)
  for (const id of mudar) await atribuir(s, [id], outra(auto[id]))
  const antes = s.bases()
  for (const id of mudar) expect(antes[id]).toBe(outra(auto[id]))
  return { s, antes, chave: s.area.layoutKey, mudar }
}

describe('«Linhas» com relevo', () => {
  test('gravar e reabrir: quando o relevo chega, cada atribuicao esta no seu voo', async () => {
    const { s, antes, chave, mudar } = await comLinhasAtribuidas()
    const ficheiro = s.gravado()
    expect(Object.keys(ficheiro.blockBase).map(Number)).toEqual(mudar)
    await s.fechar()

    const r = await abrir(ficheiro)
    // o relevo ainda nao chegou: o corte e outro (senao o teste nao prova nada)
    expect(r.area.blocks.length).toBeGreaterThan(3)
    expect(r.area.layoutKey).not.toBe(chave)
    // e o que se grava entretanto e o que la estava
    expect(r.gravado()).toEqual(ficheiro)
    await r.setTerrain(relevo)
    expect(r.area.layoutKey).toBe(chave)
    expect(r.bases()).toEqual(antes)
    expect(r.area.manualLost).toBe(0)
    expect(r.gravado()).toEqual(ficheiro)
  })

  test('o relevo a recarregar-se a meio da sessao nao muda as atribuicoes nem o ficheiro', async () => {
    const { s, antes, chave } = await comLinhasAtribuidas()
    const ficheiro = s.gravado()
    for (let i = 0; i < 3; i++) {
      await s.setTerrain(null)
      expect(s.area.layoutKey).not.toBe(chave)
      expect(s.gravado()).toEqual(ficheiro)
      await s.setTerrain(relevo)
      expect(s.bases()).toEqual(antes)
    }
  })

  test('um projecto sem a disposicao gravada adopta a primeira, e pede para as confirmar', async () => {
    const { s, mudar } = await comLinhasAtribuidas()
    const { blockBaseLayout, confirmChoices, ...antigo } = s.gravado()
    expect(confirmChoices).toBe(false)
    expect(blockBaseLayout.cells.map((c) => c.id)).toEqual(mudar)
    await s.fechar()
    const r = await abrir(antigo)
    const primeira = r.area.layoutKey
    expect(r.area.blockBase).toEqual(antigo.blockBase)
    // os voos de entao nao se refazem: podem nao ser estes
    expect(r.project.choicesNote).toBe(true)
    expect(s.project.choicesNote).toBe(false)
    await r.setTerrain(relevo)
    expect(r.basesState.blockBaseState.key).toBe(primeira)
  })
})

describe('mosaico', () => {
  const desligar = async (s, ids) => {
    for (const i of ids) await s.act(() => s.geom.toggleTile(i))
  }
  const modo = (s, mode) => s.act(() => s.geom.setSplitParam('mode', mode))

  test('gravar noutra divisao e reabrir: desligam-se as mesmas celulas que sem gravar', async () => {
    const s = await abrir(projecto({ split: { tileSize: 250 } }))
    await desligar(s, [2, 3, 4, 5, 22, 23, 24, 25])
    await modo(s, 'lines')
    const ficheiro = s.gravado()
    await s.act(() => s.geom.applySettings({ mode: 'tiles', tileSize: 125 }, () => {}))
    const naSessao = [...s.geom.disabledTiles]
    expect(naSessao.length).toBeGreaterThan(8)
    await s.fechar()

    const r = await abrir(ficheiro)
    await r.act(() => r.geom.applySettings({ mode: 'tiles', tileSize: 125 }, () => {}))
    expect([...r.geom.disabledTiles]).toEqual(naSessao)
  })

  test('com a divisao em «Nenhuma» gravam-se as escolhas, e voltam ao reabrir', async () => {
    const s = await abrir(projecto())
    await atribuir(s, [1, 2], 'b')
    await desligar(s, [7])
    const antes = s.bases()
    await modo(s, 'none')
    expect(s.area.blocks).toBeNull()
    const ficheiro = s.gravado()
    expect(ficheiro.blockBase).toEqual({ 1: 'b', 2: 'b' })
    expect(ficheiro.disabledTiles).toEqual([7])
    await s.fechar()
    const r = await abrir(ficheiro)
    await modo(r, 'tiles')
    expect(r.bases()).toEqual(antes)
    expect([...r.geom.disabledTiles]).toEqual([7])
  })

  test('mudar de angulo varias vezes e voltar: as escolhas de partida, sem erro acumulado', async () => {
    const s = await abrir(projecto())
    await atribuir(s, [1, 2, 6], 'b')
    await desligar(s, [12, 13])
    const antes = s.bases()
    const angulo = (angle) => s.act(() => s.setParams((p) => ({ ...p, angle })))
    for (const a of [35, 50, 65, 80]) await angulo(a)
    expect(s.bases()).not.toEqual(antes)
    await angulo(20)
    expect(s.bases()).toEqual(antes)
    expect([...s.geom.disabledTiles]).toEqual([12, 13])
    expect(s.area.manualLost).toBe(0)
  })

  test('a area movida e depois editada leva as escolhas; substituida por outra, deita-as fora', async () => {
    const s = await abrir(projecto())
    await atribuir(s, [1, 2], 'b')
    await desligar(s, [12])
    await s.act(() => s.geom.handleAreaMove([0.05, 0.03]))
    expect([...s.geom.disabledTiles]).toEqual([12])
    expect(s.area.blockBase).toEqual({ 1: 'b', 2: 'b' })
    // ja noutro sitio, um vertice arrastado
    const [lon, lat] = s.geom.ring[2]
    await s.act(() => s.geom.handleVertexDrag(2, [lon + 0.002, lat + 0.002]))
    expect(s.geom.disabledTiles.size).toBe(1)
    expect(new Set(Object.values(s.area.blockBase))).toEqual(new Set(['b']))
    expect(s.area.manualLost).toBe(0)
    // o Ctrl+Z, duas vezes: a area e as escolhas de partida
    await s.act(() => s.geom.undoEdit())
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.ring).toEqual(rect(2500, 2000))
    expect([...s.geom.disabledTiles]).toEqual([12])
    expect(s.area.blockBase).toEqual({ 1: 'b', 2: 'b' })

    const longe = [...rect(2500, 2000, 9000, 0), em(8000, 1000)]
    await s.act(() =>
      s.geom.handleImportFile({
        name: 'outra.geojson',
        text: async () => JSON.stringify({ type: 'Polygon', coordinates: [[...longe, longe[0]]] }),
      }),
    )
    await s.act(() => {})
    expect(s.geom.ring).toHaveLength(5)
    expect(s.geom.disabledTiles.size).toBe(0)
    expect(s.area.blockBase).toEqual({})
    expect(s.area.manualLost).toBe(2)
    expect(s.gravado()).toMatchObject({ blockBase: {}, disabledTiles: [] })
    expect(s.gravado().blockBaseLayout).toBeUndefined()
  })

  test('blocos maiores: as celulas desligadas somam-se, e o que nao passa inteiro diz-se (#193)', async () => {
    const s = await abrir(projecto({ split: { tileSize: 250 } }))
    const lado = (v) => s.act(() => s.geom.setSplitParam('tileSize', v))
    // todas menos as da metade de cima
    const meio = em(0, 1000)[1]
    const baixo = s.geom.tiles.map((r, i) => [r, i]).filter(([r]) => r.every((p) => p[1] < meio))
    await desligar(
      s,
      baixo.map(([, i]) => i),
    )
    expect(s.geom.disabledGap).toBeNull()
    const voos = s.area.blocks.length
    await lado(500)
    expect(s.geom.disabledTiles.size).toBeGreaterThan(0)
    const { backM2, takenM2 } = s.geom.disabledGap
    expect(backM2 + takenM2).toBeGreaterThan(1e4)
    await s.act(() => s.geom.dismissDisabledGap())
    expect(s.geom.disabledGap).toBeNull()
    expect(s.geom.disabledTiles.size).toBeGreaterThan(0)
    await lado(250)
    expect(s.geom.disabledGap).toBeNull()
    expect(s.area.blocks.length).toBe(voos)
    // uma escolha nova no mosaico de agora: deixa de haver o que dizer
    await lado(1000)
    expect(s.geom.disabledGap).not.toBeNull()
    await s.act(() => s.geom.toggleTile(0))
    expect(s.geom.disabledGap).toBeNull()
  })

  test('as que nao passaram contam-se em cada divisao, ate se dispensar o aviso', async () => {
    const s = await abrir(projecto({ split: { tileSize: 250 } }))
    await atribuir(s, [1], 'b')
    const lado = (v) => s.act(() => s.geom.setSplitParam('tileSize', v))
    await lado(1000)
    expect(s.area.manualLost).toBe(1)
    await s.act(() => s.actions.dismissManualLost())
    expect(s.area.manualLost).toBe(0)
    // dispensar o aviso nao apaga a escolha
    await lado(250)
    expect(s.area.blockBase).toEqual({ 1: 'b' })
    expect(s.area.manualLost).toBe(0)
  })
})

describe('o ficheiro', () => {
  const s0 = {
    split: { mode: 'tiles', tileSize: 500 },
    ring: rect(2500, 2000),
    areaOrigin: 'draw',
    bases,
    blockBase: { 1: 'b' },
    disabledTiles: new Set([3]),
  }
  const cells = Array.from({ length: 5 }, (_, i) => ({ id: i, ring: rect(500, 500, i * 500) }))
  const layout = { key: 'chave', ring: s0.ring, cells }
  const gravar = (st) => JSON.parse(JSON.stringify(serializeProject(st)))
  const cheio = gravar({ ...s0, blockBaseLayout: layout, disabledTilesLayout: layout })

  test('leva so as celulas com escolhas, e volta igual', () => {
    expect(cheio.blockBaseLayout).toEqual({ ...layout, cells: [cells[1]] })
    expect(cheio.disabledTilesLayout).toEqual({ ...layout, cells: [cells[3]] })
    const n = normalizeProject(cheio)
    expect(n.blockBaseLayout).toEqual(cheio.blockBaseLayout)
    expect(n.disabledTilesLayout).toEqual(cheio.disabledTilesLayout)
    // sem escolhas, ou sem disposicao ainda, nao ha nada a gravar
    expect(layoutToSave(layout, [])).toBeUndefined()
    expect(layoutToSave({ ...layout, key: null }, [1])).toBeUndefined()
    expect(layoutToSave(null, [1])).toBeUndefined()
    expect(layoutToSave(layout, [99])).toBeUndefined()
  })

  test('uma disposicao estragada nao se aproveita: as escolhas ficam e o projecto abre como antes', () => {
    const boa = cheio.blockBaseLayout
    const estragadas = [
      null,
      'x',
      [],
      {},
      { ...boa, key: 7 },
      { ...boa, key: '' },
      { ...boa, ring: [em(0, 0), em(1, 0)] },
      { ...boa, ring: [em(0, 0), em(1, 0), [null, 38]] },
      { ...boa, cells: null },
      { ...boa, cells: {} },
      { ...boa, cells: [] },
      { ...boa, cells: [null] },
      { ...boa, cells: [{ ...cells[1], id: '1' }] },
      { ...boa, cells: [{ ...cells[1], id: -1 }] },
      { ...boa, cells: [{ id: 1, ring: 'x' }] },
      { ...boa, cells: [{ id: 1, ring: [em(0, 0)] }] },
      { ...boa, cells: [{ id: 1, ring: [em(0, 0), ['a', 'b'], em(1, 1)] }] },
      { ...boa, cells: [cells[1], cells[1]] },
      { ...boa, cells: [cells[2]] },
    ]
    for (const mau of estragadas) {
      const n = normalizeProject({ ...cheio, blockBaseLayout: mau, disabledTilesLayout: mau })
      const que = JSON.stringify(mau)
      expect(n.blockBaseLayout, que).toBeUndefined()
      expect(n.disabledTilesLayout, que).toBeUndefined()
      expect(n.blockBase, que).toEqual({ 1: 'b' })
      expect([...n.disabledTiles], que).toEqual([3])
    }
    // com ela, vai-se tambem a resposta do operador: pergunta-se outra vez
    const respondido = { ...cheio, confirmChoices: false }
    expect(normalizeProject(respondido).confirmChoices).toBe(false)
    const mau = { ...boa, key: '' }
    expect(normalizeProject({ ...respondido, blockBaseLayout: mau }).confirmChoices).toBeUndefined()
    // um voo de uma so linha tem por contorno um segmento
    const linha = { ...boa, cells: [{ id: 1, ring: [em(0, 0), em(900, 0)] }] }
    expect(normalizeProject({ ...cheio, blockBaseLayout: linha }).blockBaseLayout).toEqual(linha)
  })

  test('o plano a partir do projecto passa as celulas desligadas para o mosaico de agora', async () => {
    const s = await abrir(projecto({ split: { tileSize: 500 } }))
    await s.act(() => s.geom.toggleTile(3))
    await s.act(() => s.geom.setSplitParam('tileSize', 250))
    const p = planMissionFromProject(normalizeProject(s.gravado()))
    expect(p.mosaic.cells.length).toBe(s.geom.tiles.length)
    expect(p.blocks.map((b) => b.id)).toEqual(s.area.blocks.map((b) => b.id))
    expect(p.blocks.length).toBeLessThan(p.mosaic.cells.length)
  })
})

describe('splitChoices', () => {
  test('followArea: a mesma referencia quando nao ha nada a mudar', () => {
    const ring = rect(1000, 1000)
    const l = { key: 'k', ring, cells: [{ id: 1, ring: rect(500, 500) }] }
    expect(followArea(l, ring)).toBe(l)
    expect(followArea(l, null)).toBe(l)
    expect(followArea({ ...l, key: null }, rect(5, 5))).toMatchObject({ key: null })
    // o mesmo contorno relido de um ficheiro: as celulas nao mudam
    const igual = followArea(l, rect(1000, 1000))
    expect(igual.cells).toBe(l.cells)
    // substituida
    expect(followArea(l, [em(9000, 0), em(9900, 0), em(9000, 900)])).toBeNull()
    // movida sem celulas guardadas
    const { cells: _c, ...semCelulas } = l
    expect(followArea(semCelulas, rect(1000, 1000, 50)).cells).toEqual([])
  })

  test('manualFor: sem atribuicoes nem contagem, um mapa vazio', () => {
    const now = { key: 'k', ring: rect(10, 10), cells: [] }
    expect(manualFor({ key: null, ring: null, cells: null, map: undefined }, now)).toEqual({
      map: {},
      lost: 0,
    })
    expect(
      manualFor({ key: 'k', ring: null, cells: null, map: { 1: 'a' } }, { ...now, key: '' }),
    ).toEqual({ map: {}, lost: 0 })
  })
})

describe('choicesToConfirm: escolhas gravadas sem a sua divisao (#201)', () => {
  const layout = { key: 'k', ring: rect(10, 10), cells: [] }
  const n = (o) => ({
    split: { mode: 'battery', mosaic: 3 },
    ring: rect(1000, 1000),
    disabledTiles: new Set(),
    blockBase: {},
    ...o,
  })
  test('avisa so com blocos rectangulares e escolhas sem disposicao', () => {
    expect(choicesToConfirm(n({ disabledTiles: new Set([1]) }))).toBe(true)
    expect(choicesToConfirm(n({ blockBase: { 2: 'a' } }))).toBe(true)
    expect(choicesToConfirm(n({}))).toBe(false)
    expect(choicesToConfirm(n({ disabledTiles: new Set([1]), disabledTilesLayout: layout }))).toBe(
      false,
    )
    expect(choicesToConfirm(n({ blockBase: { 2: 'a' }, blockBaseLayout: layout }))).toBe(false)
    const quadrados = { mode: 'battery', mosaic: 2 }
    expect(choicesToConfirm(n({ split: quadrados, blockBase: { 2: 'a' } }))).toBe(false)
    expect(choicesToConfirm(null)).toBe(false)
  })
})
