/**
 * Numa grelha de blocos cada célula é um voo, e a «Divisão em voos» não conta: os avisos de um
 * voo grande de mais não podem mandar mudá-la. Dizem o que resolve ali (células mais pequenas,
 * ou só o contorno da área com a «Bateria») e levam à área, também em tabela.
 */
import { afterEach, describe, expect, test } from 'vitest'
import DICT from '../../src/i18n/dict.preflight.js'
import { layoutBlocks } from '../../src/mission/baseLayout.js'
import { preflightAction } from '../../src/mission/preflightActions.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { P } from '../lib/medir-voos-fixos.mjs'
import { abrirModos } from '../lib/sessao-modos.mjs'

const celula = (x, w, h) => [P([x, 0]), P([x + w, 0]), P([x + w, h]), P([x, h])]
const voo = (id, y) => ({
  ...{ id, timeS: 3000 },
  waypoints: [P([0, y]), P([2500, y]), P([2500, y + 50]), P([0, y + 50])],
})
const blocks = [voo(1, 0), voo(2, 100)]
const base = { id: 'ba', label: 'A', point: P([0, 0]), radiusM: null }
const itens = (grid, bases = []) =>
  preflightArea({
    ...{ plan: { waypoints: blocks.flatMap((b) => b.waypoints) }, blocks, grid },
    ...{ photoMode: 'distance', terrainFollow: { enabled: false, tolerance: 5 } },
    ...{ speed: 10, batteryMin: 30, reservePct: 0, vlosM: 1000, zoneRadiusM: 100 },
    basePoint: bases[0]?.point ?? null,
    baseLayout: bases.length
      ? layoutBlocks({ blocks, bases, manual: {}, vlosM: 1000, defaultRadiusM: 100 })
      : null,
  })
const codigos = (l) => [...new Set(l.map((i) => i.code))]
const CASOS = [
  ['vlos-no-base', []],
  ['battery-block', []],
  ['block-vlos-split', [base]],
]

let s
afterEach(async () => {
  await s?.fechar()
  s = null
})

describe('voo grande de mais numa grelha de blocos', () => {
  test.each(CASOS)('%s: um só aviso, com o conselho da grelha', (code, bases) => {
    const [sem, com] = [itens(false, bases), itens(true, bases)]
    expect(codigos(sem)).toContain(code)
    expect(codigos(sem)).not.toContain(`${code}-grid`)
    expect(codigos(com)).toContain(`${code}-grid`)
    expect(codigos(com)).not.toContain(code)
    // muda o conselho, e não o que se mede
    const dados = (l, c) =>
      l.filter((i) => i.code === c).map(({ level, params }) => [level, params])
    expect(dados(com, `${code}-grid`)).toEqual(dados(sem, code))
  })

  test.each(CASOS)('%s: o botão leva à área, mesmo com folga a propor', (code) => {
    const c = { missionMode: 'area', canBlockSlack: true, canProposeBases: true }
    expect(preflightAction({ code: `${code}-grid`, params: {} }, c)).toMatchObject({
      ...{ do: 'open', place: { card: 'area' } },
    })
  })

  test('nenhum texto manda usar a quadrícula nem mudar a divisão', () => {
    const chaves = Object.keys(DICT).filter((k) =>
      /\.(vlos-no-base|battery-block|block-vlos-split)-grid(One)?$/.test(k),
    )
    expect(chaves.length).toBeGreaterThanOrEqual(4)
    for (const k of chaves.filter((x) => !/\.(group|worst)\./.test(x))) {
      expect(DICT[k].pt, k).toMatch(/células mais pequenas/)
      expect(DICT[k].en, k).toMatch(/smaller cells/)
      expect(DICT[k].pt, k).not.toMatch(/Quadrícula|Mude a divisão|Divida a missão/)
      expect(DICT[k].en, k).not.toMatch(/Tiles|Change the split|Split the mission/)
    }
  })

  test('na aplicação, com uma grelha importada', async () => {
    s = await abrirModos()
    const cells = [celula(0, 2400, 900), celula(2500, 2400, 900)]
    await s.act(() => {
      s.hw.setDrone({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' })
      s.geom.applyProjectGeometry({
        ...{ ring: celula(0, 4900, 900), holes: [], cells, areaOrigin: 'import' },
      })
    })
    await s.act(() => {})
    const vistos = codigos(s.preflight)
    expect(vistos).toContain('vlos-no-base-grid')
    expect(vistos).not.toContain('vlos-no-base')
  })
})
