// Uma divisao em celulas que nao da nenhum voo (todas desligadas, celulas a
// mais ou um erro do mosaico) bloqueia a exportacao, com a causa; antes saia a
// area inteira num so voo, sem bloqueio (#194). No motor sem interface e nos
// hooks verdadeiros (tests/lib/sessao.mjs).
import { afterEach, describe, expect, test } from 'vitest'
import { comDisposicao } from '../lib/disposicao.mjs'
import { abrirSessao } from '../lib/sessao.mjs'
import { translate } from '../../src/i18n.jsx'
import { planErrorText } from '../../src/mission/planError.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { hasBlockers, preflightArea } from '../../src/mission/preflight.js'
import { preflightAction } from '../../src/mission/preflightActions.js'
import { normalizeProject } from '../../src/mission/project.js'
import { cellSplitError } from '../../src/mission/splitChoices.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const em = (x, y) => [-8 + x / metersPerDegLon(38.7), 38.7 + y / M_PER_DEG_LAT]
const projecto = (split, mais = {}) => ({
  version: 2,
  drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
  battery: { batteryId: null, usefulMin: 25 },
  params: { altitude: 100, speed: 10, angle: 0 },
  ring: [em(0, 0), em(1000, 0), em(1000, 1000), em(0, 1000)],
  areaOrigin: 'draw',
  bases: [{ id: 'a', label: 'A', point: em(500, 500), radiusM: null }],
  split: { mosaic: 3, ...split },
  ...mais,
})
const quadricula = { mode: 'tiles', tileSize: 500 }
const semVoos = [
  [
    'todas desligadas',
    comDisposicao(projecto(quadricula, { disabledTiles: [0, 1, 2, 3] })),
    'cells-all-off',
  ],
  [
    'a unica desligada',
    // (uma area que cabe inteira no alcance visual do M3E, 500 m)
    comDisposicao(
      projecto(
        { mode: 'tiles', tileSize: 1000 },
        { disabledTiles: [0], ring: [em(0, 0), em(500, 0), em(500, 500), em(0, 500)] },
      ),
    ),
    'cells-all-off',
  ],
  [
    'celulas a mais',
    projecto(
      { mode: 'tiles', tileSize: 50 },
      { ring: [em(0, 0), em(2000, 0), em(2000, 2000), em(0, 2000)] },
    ),
    'cells-too-many',
  ],
  ['um lado que nao serve', projecto({ mode: 'tiles', tileSize: 5 }), 'cells-failed'],
]

let sessao = null
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})

describe('sem nenhuma celula para voar', () => {
  test.each(semVoos)(
    '%s: o plano a partir do projecto diz porque, e nao planeia a area inteira',
    (_n, p, error) => {
      // um lado fora do campo corrige-se ao abrir: aqui o motor recebe-o tal como esta
      const n = normalizeProject(p)
      const r = planMissionFromProject({
        ...n,
        split: { ...n.split, tileSize: p.split.tileSize },
      })
      expect(r.planError).toBe(error)
      expect(r.planOk).toBeNull()
      expect(r.blocks).toBeNull()
    },
  )

  test.each(semVoos)('%s: a sessao bloqueia, e exportar nao escreve nada', async (_n, p, error) => {
    sessao = await abrirSessao()
    await sessao.abrir(p)
    await sessao.act(() => sessao.geom.setSplitParam('tileSize', p.split.tileSize))
    const items = sessao.preflight()
    expect(items.map((i) => [i.level, i.code])).toEqual([['block', error]])
    expect(hasBlockers(items)).toBe(true)
    expect(sessao.area.canExportKMZ).toBe(false)
    await sessao.act(() => {
      sessao.area.handleExportKMZ()
      sessao.area.handleExportFlights({ kind: 'all' })
      sessao.area.handleExportFlights({ kind: 'flight', blockId: 1 })
    })
    expect(sessao.downloads).toBe(0)
    // nem fica nada de que se tirem as folhas de voo
    expect(sessao.area.planOk).toBeNull()
    expect(sessao.area.blocks).toBeNull()
    expect(sessao.area.flightFiles).toEqual([])
  })

  test('por bateria com a unica celula desligada, o mesmo; e «Reactivar todas» resolve', async () => {
    sessao = await abrirSessao()
    const lado = 150
    await sessao.abrir(
      comDisposicao(
        projecto(
          { mode: 'battery' },
          { ring: [em(0, 0), em(lado, 0), em(lado, lado), em(0, lado)], disabledTiles: [0] },
        ),
      ),
    )
    expect(sessao.geom.tiles).toHaveLength(1)
    const [item] = sessao.preflight()
    expect(item.code).toBe('cells-all-off')
    expect(preflightAction(item, { missionMode: 'area' })).toEqual({ do: 'restore-cells' })
    await sessao.act(() => sessao.geom.restoreAllTiles())
    expect(sessao.area.canExportKMZ).toBe(true)
    expect(sessao.area.blocks).toHaveLength(1)
    // o Ctrl+Z volta ao bloqueio, com a celula desligada
    await sessao.act(() => sessao.geom.undoEdit())
    expect(sessao.preflight()[0].code).toBe('cells-all-off')
  })

  test('com uma celula activa ou sem divisao em celulas, nada muda', () => {
    const uma = planMissionFromProject(
      normalizeProject(comDisposicao(projecto(quadricula, { disabledTiles: [0, 1, 2] }))),
    )
    expect(uma.planError).toBeNull()
    expect(uma.blocks.map((b) => b.id)).toEqual([4])
    // as celulas desligadas da quadricula nao contam sem ela
    const inteira = planMissionFromProject(
      normalizeProject({
        ...comDisposicao(projecto(quadricula, { disabledTiles: [0, 1, 2, 3] })),
        split: { mode: 'none', mosaic: 3 },
      }),
    )
    expect(inteira.planOk).not.toBeNull()
    expect(cellSplitError({})).toBeNull()
    expect(cellSplitError({ gridCells: [[]], mosaic: { error: 'invalid' } })).toBeNull()
  })
})

describe('as mensagens', () => {
  test('cada causa com o seu texto e o seu botao, nas duas linguas, sem codigo nem {variaveis}', () => {
    for (const [, , error] of semVoos)
      for (const lang of ['pt', 'en']) {
        const [item] = preflightArea({ plan: { error, count: 552 } })
        const said = translate(lang, `preflight.${item.code}`, item.params)
        const card = planErrorText('area', { error }, (k, v) => translate(lang, k, v))
        for (const text of [said, card]) {
          expect(text).not.toContain(error)
          expect(text).not.toMatch(/[{}]/)
        }
        if (error === 'cells-too-many') expect(said).toContain('552')
      }
    for (const code of ['cells-too-many', 'cells-failed'])
      expect(preflightAction({ code }, { missionMode: 'area' })).toMatchObject({
        do: 'open',
        place: { card: 'divisao' },
      })
    // sem a contagem, a frase continua inteira
    expect(preflightArea({ plan: { error: 'cells-too-many' } })[0].params.n).toBe('>800')
  })
})
