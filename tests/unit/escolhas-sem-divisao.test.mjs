// Projectos de versoes anteriores com celulas desligadas ou bases a mao
// gravadas so com o numero, sem a divisao a que se referem: as escolhas seguem
// as celulas de entao quando se sabe quais eram, e quando nao se sabe o
// operador e avisado, seja qual for a versao que gravou. Nos hooks verdadeiros.
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import { afterEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { planSplit } from '../../src/mission/batteryPlan.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { switchKind } from '../../src/mission/modeMemory.js'
import { planMissionFromProject, withChoiceLayouts } from '../../src/mission/planFromProject.js'
import {
  MAX_SIDE_M,
  choicesToConfirm,
  normalizeProject,
  serializeProject,
} from '../../src/mission/project.js'
import { adoptLayout, followArea } from '../../src/mission/splitChoices.js'
import { tilePolygonWithSquares } from '../../src/utils/geo.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lat0 = 38.7
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [-8 + x / mLon, lat0 + y / M_PER_DEG_LAT]
const rect = (w, h, x = 0, y = 0) => [em(x, y), em(x + w, y), em(x + w, y + h), em(x, y + h)]
/** O centro de uma celula, em metros. */
const centro = (r) => {
  const m = r.reduce((t, p) => [t[0] + p[0] / r.length, t[1] + p[1] / r.length], [0, 0])
  return [(m[0] + 8) * mLon, (m[1] - lat0) * M_PER_DEG_LAT]
}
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
  split: { mode: 'lines', tileOrientationAuto: true, mosaic: 2, ...(mais.split ?? {}) },
})

const valida = new Ajv2020({ allErrors: true }).compile(
  JSON.parse(
    readFileSync(new URL('../../public/schema/project-v2.schema.json', import.meta.url), 'utf8'),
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
const desligadas = (s) => [...s.geom.disabledTiles].map((i) => centro(s.geom.tiles[i]))
const perto = (a, b, tol = 5) => {
  expect(a).toHaveLength(b.length)
  a.forEach((p, i) => expect(Math.hypot(p[0] - b[i][0], p[1] - b[i][1])).toBeLessThan(tol))
}
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})

// Os centros que a aplicacao 1.6.0 dava as celulas 0, 1, 5 e 6 em «Bateria»
// (o hook useAreaGeometry da etiqueta v1.6.0, montado e corrido a parte).
const ids = [0, 1, 5, 6]
const V160 = {
  // 15 min: o lado (420 m) sai da bateria
  bateria: [
    { battery: { batteryId: null, usefulMin: 15 } },
    [
      [187, 103],
      [678, 43],
      [371, 426],
      [87, 529],
    ],
  ],
  // com margem, a de cada bloco (380 m); a da area toda dava muitos mais
  margem: [
    {
      battery: { batteryId: null, usefulMin: 15 },
      params: { altitude: 80, speed: 12, angle: 20, bufferPct: 10 },
    },
    [
      [245, 48],
      [1509, 45],
      [105, 406],
      [136, 809],
    ],
  ],
  // 22 min: davam mais de 500 m, e o «Lado máx.» de entao mandava
  tecto: [
    {},
    [
      [496, 79],
      [1985, 94],
      [92, 420],
      [184, 1128],
    ],
  ],
}
const ENTAO = V160.bateria[1]
const curta = V160.bateria[0]

describe('células desligadas, gravadas com a divisão noutro modo', () => {
  test.each(['lines', 'none', 'area'])(
    '«%s», de volta à bateria: as mesmas células, e o aviso',
    async (mode) => {
      const s = await abrir(projecto({ ...curta, split: { mode }, disabledTiles: ids }))
      expect(s.project.choicesNote).toBe(true)
      await modo(s, 'battery')
      expect(s.geom.tiles).toHaveLength(34)
      perto(desligadas(s), ENTAO)
      expect(s.project.choicesNote).toBe(true)
    },
  )

  test.each(Object.entries(V160))('os quadrados da 1.6.0: %s', (_, [mais, centros]) => {
    for (const mode of ['lines', 'battery'])
      for (const split of [{ mode }, { mode, maxSide: 500 }]) {
        const n = normalizeProject(projecto({ ...mais, split, disabledTiles: ids }))
        const aberto = withChoiceLayouts(n, { vlosM: 1000 })
        const { by, cells } = aberto.disabledTilesLayout
        const celulas = by?.battery.cells ?? cells
        perto(
          ids.map((i) => centro(celulas[i].ring)),
          centros,
          1,
        )
        expect(choicesToConfirm(n, aberto)).toBe(mode === 'lines')
      }
  })

  test('com o tecto de 500 m de então, o que não passa inteiro para os de agora diz-se', async () => {
    const s = await abrir(projecto({ split: { mode: 'battery' }, disabledTiles: ids }))
    expect(s.geom.tiles).toHaveLength(22)
    expect(s.geom.disabledGap).not.toBeNull()
  })

  test('sem se saber a conta de então, pede-se para confirmar', () => {
    const pede = (o) => {
      const p = projecto({ ...o, split: { mode: 'battery', ...o.split }, disabledTiles: ids })
      const n = normalizeProject(p)
      return choicesToConfirm(n, withChoiceLayouts(n, { vlosM: 1000 }))
    }
    const margem = V160.margem[0]
    expect(pede(margem)).toBe(false)
    // a margem mudou de regra durante a 1.5.0
    expect(pede({ ...margem, appVersion: '1.5.0' })).toBe(true)
    expect(pede({ appVersion: '1.5.0' })).toBe(false)
    // ate a 1.4.2 (sem versao) os quadrados saiam alguns metros ao lado
    expect(pede({ appVersion: undefined })).toBe(true)
    expect(pede({ appVersion: undefined, split: { mode: 'tiles' } })).toBe(true)
    // sem a marca do mosaico, a grelha anterior
    expect(pede({ split: { mosaic: undefined } })).toBe(true)
  })

  test('de volta à «Quadrícula»: as da quadrícula, e não as da bateria', async () => {
    const split = { mode: 'lines', tileSize: 400 }
    const antes = await abrir(projecto({ split: { ...split, mode: 'tiles' }, disabledTiles: ids }))
    expect(antes.project.choicesNote).toBe(false)
    const eram = desligadas(antes)
    const s = await abrir(projecto({ split, disabledTiles: ids }))
    await modo(s, 'tiles')
    perto(desligadas(s), eram, 1)
  })

  test('gravado antes de lá voltar, e reaberto: continuam a ser as mesmas', async () => {
    const s = await abrir(projecto({ ...curta, disabledTiles: ids }))
    const ficheiro = s.gravado()
    expect(ficheiro.disabledTiles).toEqual(ids)
    // as celulas de entao em cada divisao, so as escolhidas
    const { by } = ficheiro.disabledTilesLayout
    expect(Object.keys(by)).toEqual(['tiles', 'battery'])
    expect(by.battery.cells.map((c) => c.id)).toEqual(ids)
    expect(esquema(ficheiro)).toBeNull()
    expect(ficheiro.split.mosaic).toBe(2)
    const r = await abrir(ficheiro)
    await modo(r, 'battery')
    perto(desligadas(r), ENTAO)
    // e com a divisao ja gravada
    const t = await abrir(r.gravado())
    perto(desligadas(t), ENTAO)
    await modo(t, 'lines')
    const u = await abrir(t.gravado())
    await modo(u, 'battery')
    expect(u.geom.tiles).toHaveLength(34)
    perto(desligadas(u), ENTAO)
  })

  test('mudar o plano ou a área antes de lá voltar não as troca', async () => {
    const s = await abrir(projecto({ ...curta, disabledTiles: ids }))
    await s.act(() => s.setParams((p) => ({ ...p, angle: 65 })))
    await s.act(() => s.geom.handleAreaMove([500 / mLon, 0]))
    const [lon, lat] = s.geom.ring[2]
    await s.act(() => s.geom.handleVertexDrag(2, [lon + 3 / mLon, lat]))
    await modo(s, 'battery')
    // com outro angulo as celulas sao outras: so as que caem nas de entao
    for (const [x, y] of desligadas(s))
      expect(Math.min(...ENTAO.map((p) => Math.hypot(p[0] + 500 - x, p[1] - y)))).toBeLessThan(300)
    expect(s.geom.disabledGap).not.toBeNull()
    await s.act(() => s.setParams((p) => ({ ...p, angle: 20 })))
    expect(s.geom.disabledTiles.size).toBe(4)
  })

  test('comparar as divisões antes de lá voltar usa as células de então', async () => {
    const n = normalizeProject(projecto({ disabledTiles: ids }))
    const aberto = withChoiceLayouts(n, { vlosM: 1000 })
    expect(aberto.disabledTilesLayout.key).toBeNull()
    expect(Object.keys(aberto.disabledTilesLayout.by)).toEqual(['tiles', 'battery'])
    const tileSel = { ...aberto.disabledTilesLayout, disabled: n.disabledTiles }
    const recta = { ...n, split: { ...n.split, mosaic: 3 } }
    const ctx = { vlosM: 1000 }
    const comElas = planSplit(recta, 'battery', { ...ctx, tileSel })
    const jaPassadas = planSplit(recta, 'battery', {
      ...ctx,
      tileSel: { ...aberto.disabledTilesLayout.by.battery, disabled: n.disabledTiles },
    })
    expect(comElas).toEqual(jaPassadas)
  })

  test('na Geofísica: as células são da missão que ficou à espera', async () => {
    const P1 = projecto({ ...curta, split: { mode: 'battery' }, disabledTiles: ids })
    const n = normalizeProject({
      ...P1,
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      params: { altitude: 40, speed: 10, angle: 90, manualSpacing: 50, spacingMode: 'manual' },
      split: { ...P1.split, mode: 'blocks' },
      modeMemory: {
        drone: P1.drone,
        params: P1.params,
        battery: { aircraftId: 'M300RTK', batteryId: null, usefulMin: 15 },
        splitMode: 'battery',
        terrainFollow: { enabled: false, tolerance: 5 },
      },
    })
    const { by } = withChoiceLayouts(n, { vlosM: 1000 }).disabledTilesLayout
    perto(
      ids.map((i) => centro(by.battery.cells[i].ring)),
      ENTAO,
    )
  })

  test('grelha anterior ao mosaico novo: a posição de então, também gravada à espera', async () => {
    // seis celulas da grelha de entao, em serpentina, no canto sudoeste (1000 x 1250 m)
    const canto = [0, 1, 8, 9, 10, 11]
    const velho = projecto({
      params: { altitude: 80, speed: 12, angle: 0 },
      split: { mode: 'none', mosaic: undefined, tileSize: 500, tileOrientation: 0 },
      disabledTiles: canto,
      bases: undefined,
    })
    const entao = tilePolygonWithSquares(velho.ring, 500, 0, null)
    for (const i of canto) {
      const [x, y] = centro(entao[i].slice(0, 4))
      expect(x).toBeLessThan(1000)
      expect(y).toBeLessThan(1250)
    }
    const s = await abrir(velho)
    expect(s.project.choicesNote).toBe(true)
    expect(s.gravado().disabledTilesLayout.by.tiles.cells.map((c) => c.id)).toEqual(canto)
    const r = await abrir(s.gravado())
    await modo(r, 'tiles')
    perto(desligadas(r), [
      [250, 250],
      [750, 250],
      [750, 750],
      [250, 750],
    ])
    expect(r.gravado().split.mosaic).toBe(2)
    expect(r.gravado().disabledTilesLayout).toBeDefined()
  })

  test('sem mosaico possível não há células de então: fica o aviso', async () => {
    const p = projecto({ split: { mode: 'tiles', tileSize: 20 }, disabledTiles: [1] })
    const s = await abrir(p)
    expect(s.geom.tiles).toBeNull()
    expect(s.project.choicesNote).toBe(true)
  })
})

describe('bases à mão nos modos cujos voos não se refazem', () => {
  const blockBase = { 1: 'b', 3: 'b', 5: 'b' }

  test('«Linhas»: avisa, e volta a avisar até o operador dispensar', async () => {
    const s = await abrir(projecto({ blockBase }))
    expect(s.project.projectVersion).toBeNull() // a mesma versao dos dois lados
    expect(s.project.choicesNote).toBe(true)
    // a gravacao automatica ja leva a divisao que adoptaram, e leva o pedido
    const ficheiro = s.gravado()
    expect(ficheiro.blockBaseLayout).toBeDefined()
    expect(ficheiro.confirmChoices).toBe(true)
    const r = await abrir(ficheiro)
    expect(r.project.choicesNote).toBe(true)
    await r.act(() => r.project.dismissChoicesNote())
    expect(r.gravado().confirmChoices).toBe(false)
    const t = await abrir(r.gravado())
    expect(t.project.choicesNote).toBe(false)
    expect(t.area.blockBase).toEqual(blockBase)
  })

  test('«Blocos» do magnetómetro: avisa', async () => {
    const s = await abrir(
      projecto({
        drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
        params: { altitude: 40, speed: 10, angle: 20, manualSpacing: 50, spacingMode: 'manual' },
        split: { mode: 'blocks' },
        blockBase,
      }),
    )
    expect(s.area.blocks.length).toBeGreaterThan(5)
    expect(s.project.choicesNote).toBe(true)
  })

  test('«Nenhuma»: de volta à bateria, ficam nos quadrados de então', async () => {
    const bateria = await abrir(projecto({ split: { mode: 'battery' }, blockBase }))
    expect(bateria.project.choicesNote).toBe(false)
    const eram = bateria.bases()
    const s = await abrir(projecto({ split: { mode: 'none' }, blockBase }))
    expect(s.project.choicesNote).toBe(true)
    await modo(s, 'battery')
    expect(s.bases()).toEqual(eram)
  })
})

describe('dispensar, gravar e reabrir', () => {
  const escolhas = {
    'blocos desligados': { disabledTiles: [0, 1, 5] },
    'bases à mão': { blockBase: { 1: 'b', 3: 'b' } },
    'as duas': { disabledTiles: [0, 1, 5], blockBase: { 1: 'b', 3: 'b' } },
    'uma base num voo que não há': { blockBase: { 1: 'b', 99: 'b' } },
    'um bloco que não há': { disabledTiles: [0, 1, 400] },
  }
  const modos = ['lines', 'none', 'area', 'tiles', 'battery']
  const casos = modos.flatMap((m) => Object.keys(escolhas).map((e) => [m, e]))
  test.each(casos)('«%s», %s: o aviso não volta', async (mode, qual) => {
    // (sem dizer de que mosaico sao, pede-se sempre)
    const params = { altitude: 80, speed: 12, angle: 0 }
    const p = projecto({ params, split: { mode, mosaic: undefined }, ...escolhas[qual] })
    const s = await abrir(p)
    expect(s.project.choicesNote).toBe(true)
    const antes = await abrir(s.gravado())
    expect(antes.project.choicesNote).toBe(true)
    await antes.act(() => antes.project.dismissChoicesNote())
    const f = antes.gravado()
    expect(f.confirmChoices).toBe(false)
    expect(esquema(f)).toBeNull()
    const r = await abrir(f)
    expect(r.project.choicesNote).toBe(false)
    const g = r.gravado()
    expect(g).toEqual(f)
  })

  test.each([
    ['ângulo', { angle: 65 }],
    ['altitude', { altitude: 50 }],
    ['velocidade', { speed: 6 }],
  ])('mudar %s antes de gravar: ao voltar, o mesmo que sem reabrir', async (_, mudar) => {
    for (const cell of ['battery', 'tiles']) {
      const s = await abrir(projecto({ ...curta, disabledTiles: ids }))
      await s.act(() => s.project.dismissChoicesNote())
      await s.act(() => s.setParams((p) => ({ ...p, ...mudar })))
      const f = s.gravado()
      await modo(s, cell)
      const [naSessao, falta] = [[...s.geom.disabledTiles], s.geom.disabledGap]
      const r = await abrir(f)
      await modo(r, cell)
      expect([...r.geom.disabledTiles]).toEqual(naSessao)
      expect(r.geom.disabledGap).toEqual(falta)
      expect(r.project.choicesNote).toBe(false)
    }
  })
})

describe('números que a divisão não tem', () => {
  test('ficam os outros, com a sua divisão, e o que falta diz-se', async () => {
    const p = projecto({ ...curta, split: { mode: 'battery' }, disabledTiles: [0, 5, 400] })
    const s = await abrir(p)
    expect([...s.geom.disabledTiles]).toEqual([0, 5])
    perto(desligadas(s), [ENTAO[0], ENTAO[2]])
    // uma celula do tamanho medio das 34
    expect(s.geom.disabledGap.takenM2).toBe(0)
    expect(s.geom.disabledGap.backM2 / (5e6 / 34)).toBeCloseTo(1, 1)
    expect(s.project.choicesNote).toBe(true)
    const f = s.gravado()
    expect(f.disabledTiles).toEqual([0, 5])
    expect(f.disabledTilesLayout.cells.map((c) => c.id)).toEqual([0, 5])
    // dispensado, nao volta ao mudar de mosaico
    await s.act(() => s.geom.dismissDisabledGap())
    expect(s.geom.disabledGap).toBeNull()
    await s.act(() => s.setParams((q) => ({ ...q, altitude: 79.99 })))
    expect(s.geom.disabledGap?.backM2 ?? 0).toBeLessThan(5e6 / 34)
    // numa disposicao gravada a que falta uma celula, o mesmo
    const meia = { ...f, disabledTiles: [0, 5, 7] }
    const r = await abrir(meia)
    expect([...r.geom.disabledTiles]).toEqual([0, 5])
    expect(r.geom.disabledGap.backM2).toBeGreaterThan(1e4)
  })

  test('as bases à mão: contam-se nas que não passaram', async () => {
    for (const mode of ['battery', 'lines']) {
      const s = await abrir(projecto({ split: { mode }, blockBase: { 1: 'b', 99: 'b' } }))
      expect(s.area.manualLost).toBe(1)
      expect(s.project.choicesNote).toBe(true)
      expect(s.gravado().blockBaseLayout.cells.map((c) => c.id)).toEqual([1])
    }
  })
})

describe('sem escolhas, não há o que confirmar', () => {
  const nova = () => {
    const longe = rect(900, 900, 20000)
    return {
      name: 'outra.geojson',
      text: async () => JSON.stringify({ type: 'Polygon', coordinates: [[...longe, longe[0]]] }),
    }
  }
  test('a área substituída cala o aviso, e um Ctrl+Z repõe-no com as escolhas', async () => {
    const s = await abrir(projecto({ blockBase: { 1: 'b' }, disabledTiles: [1] }))
    expect(s.project.choicesNote).toBe(true)
    await s.act(() => s.geom.handleImportFile(nova()))
    await s.act(() => {})
    expect(s.area.blockBase).toEqual({})
    expect(s.project.choicesNote).toBe(false)
    expect(s.gravado().confirmChoices).toBeUndefined()
    await s.act(() => s.geom.undoEdit())
    expect(s.gravado().blockBase).toEqual({ 1: 'b' })
    expect(s.project.choicesNote).toBe(true)
    // respondido, nem o Ctrl+Z o traz
    await s.act(() => s.project.dismissChoicesNote())
    await s.act(() => s.geom.handleImportFile(nova()))
    await s.act(() => s.geom.undoEdit())
    expect(s.project.choicesNote).toBe(false)
  })

  test('uma escolha feita depois é do operador', async () => {
    const s = await abrir(
      projecto({ split: { mode: 'tiles', mosaic: undefined }, disabledTiles: [1] }),
    )
    expect(s.project.choicesNote).toBe(true)
    await s.act(() => s.geom.restoreAllTiles())
    expect(s.project.choicesNote).toBe(false)
    await s.act(() => s.geom.toggleTile(3))
    expect(s.project.choicesNote).toBe(false)
    expect(s.gravado().confirmChoices).toBe(false)
  })

  test('retiradas as bases, também', async () => {
    const s = await abrir(projecto({ blockBase: { 1: 'b' } }))
    await s.act(() => s.actions.removeBaseById('b'))
    expect(s.project.choicesNote).toBe(false)
  })
})

describe('choicesToConfirm em cada divisão', () => {
  const layout = { key: 'k', ring: rect(10, 10), cells: [] }
  const n = (mode, o = {}, mosaic = 3) => ({
    split: { mode, mosaic },
    ring: rect(1000, 1000),
    disabledTiles: new Set(),
    blockBase: {},
    ...o,
  })
  test.each(['lines', 'none', 'area', 'blocks'])('%s', (mode) => {
    expect(choicesToConfirm(n(mode, { blockBase: { 2: 'a' } }))).toBe(true)
    expect(choicesToConfirm(n(mode, { disabledTiles: new Set([1]) }))).toBe(true)
    expect(choicesToConfirm(n(mode, { disabledTiles: new Set([1]) }, 2))).toBe(true)
    expect(choicesToConfirm(n(mode))).toBe(false)
    const com = { blockBase: { 2: 'a' }, blockBaseLayout: layout }
    expect(choicesToConfirm(n(mode, com))).toBe(false)
    expect(choicesToConfirm(n(mode, { ...com, confirmChoices: true }))).toBe(true)
    // uma das duas escolhas sem divisao basta
    expect(choicesToConfirm(n(mode, { ...com, disabledTiles: new Set([1]) }))).toBe(true)
  })

  test('quadrados: só quando não se refizeram', () => {
    const p = n('tiles', { disabledTiles: new Set([1]), blockBase: { 2: 'a' } })
    expect(choicesToConfirm(p)).toBe(false)
    expect(choicesToConfirm(p, p)).toBe(true)
    const feito = { ...p, disabledTilesLayout: layout, blockBaseLayout: layout }
    expect(choicesToConfirm(p, feito)).toBe(false)
    expect(choicesToConfirm(p, { ...feito, blockBaseLayout: undefined })).toBe(true)
  })

  test('as células de uma grelha vêm no projecto: as bases são as delas', () => {
    const partes = { cells: [rect(500, 1000), rect(500, 1000, 500)], blockBase: { 2: 'a' } }
    expect(choicesToConfirm(n('lines', partes))).toBe(false)
    const anchor = { center: em(500, 500), length: 1000, width: 1000, cols: 2, rows: 2 }
    const daAncora = { areaOrigin: 'anchor', anchor, blockBase: { 2: 'a' } }
    expect(choicesToConfirm(n('lines', daAncora))).toBe(false)
    const umSo = { ...daAncora, anchor: { ...anchor, cols: 1, rows: 1 } }
    expect(choicesToConfirm(n('lines', umSo))).toBe(true)
  })

  test('a resposta só se grava com escolhas a que se refira', () => {
    const base = { split: { mode: 'lines' }, bases, confirmChoices: true }
    const g = (o) => JSON.parse(JSON.stringify(serializeProject({ ...base, ...o })))
    expect(g({ blockBase: { 1: 'a' } }).confirmChoices).toBe(true)
    expect(g({ blockBase: {} }).confirmChoices).toBeUndefined()
    const lido = (o) => normalizeProject({ version: 2, bases, ...o }).confirmChoices
    expect(lido({ confirmChoices: true, blockBase: { 1: 'a' } })).toBe(true)
    expect(lido({ confirmChoices: true })).toBeUndefined()
    expect(lido({ confirmChoices: false, blockBase: { 1: 'a' } })).toBe(false)
    // sem se dizer (outra ferramenta a gravar), fica por decidir ao abrir
    expect(g({ blockBase: { 1: 'a' }, confirmChoices: undefined }).confirmChoices).toBeUndefined()
    expect(lido({ confirmChoices: 'sim', blockBase: { 1: 'a' } })).toBeUndefined()
  })
})

describe('splitChoices: disposições por escolher', () => {
  const ring = rect(1000, 1000)
  const l = (key) => ({ key, ring, cells: [{ id: 0, ring: rect(500, 500) }] })
  const st = { key: null, cells: null, ring: null, by: { tiles: l('t'), battery: l('b') }, map: {} }

  test('adoptLayout: a de então nesse modo, senão a de agora', () => {
    const now = { key: 'agora', ring, cells: [] }
    expect(adoptLayout(st, 'battery', now)).toEqual({ ...l('b'), map: {} })
    expect(adoptLayout(st, 'lines', now)).toEqual({ ...now, map: {} })
  })

  test('followArea: seguem a área movida, e deitam-se fora com ela substituída', () => {
    expect(followArea(st, ring)).toBe(st)
    const movida = followArea(st, rect(1000, 1000, 300))
    expect(movida.key).toBeNull()
    expect(centro(movida.by.tiles.cells[0].ring)[0]).toBeCloseTo(550, 3)
    expect(followArea(st, [em(9000, 0), em(9900, 0), em(9000, 900)])).toBeNull()
  })
})

describe('o ficheiro lido', () => {
  test('o lado máximo fica no limite do painel, e o plano sai em tempo útil', () => {
    const de = (maxSide) =>
      normalizeProject(projecto({ split: { mode: 'battery', mosaic: 3, maxSide } }))
    expect(de(1e300).split.maxSide).toBe(MAX_SIDE_M)
    expect(de(MAX_SIDE_M).split.maxSide).toBe(MAX_SIDE_M)
    expect(de(700).split.maxSide).toBe(700)
    expect(de(1e300)).toEqual(de(MAX_SIDE_M))
    expect(planMissionFromProject(de(1e300)).planError).toBeNull()
  })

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
    const estado = normalizeProject(projecto({ blockBase: { 1: 'b' } }))
    const g = JSON.parse(
      JSON.stringify(
        serializeProject({
          ...estado,
          modeMemory: memory,
          confirmChoices: true,
          blockBase: { 1: 'b' },
        }),
      ),
    )
    expect(esquema(g)).toBeNull()
    expect(normalizeProject(g).modeMemory.battery).toEqual(agora.battery)
    const lida = (battery) =>
      normalizeProject({ ...g, modeMemory: { ...g.modeMemory, battery } }).modeMemory.battery
    expect(lida({ batteryId: ' ', usefulMin: null })).toEqual({
      aircraftId: 'M300RTK',
      batteryId: null,
      usefulMin: null,
    })
    expect(lida({ batteryId: 7, usefulMin: 9e9 }).usefulMin).toBe(120)
    expect(lida('x')).toBeUndefined()
  })
})
