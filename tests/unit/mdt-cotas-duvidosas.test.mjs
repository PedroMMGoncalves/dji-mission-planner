/**
 * Um MDT com cotas que não parecem certas (src/mission/demCheck.js) pergunta antes de se usar
 * (src/hooks/useTerrain.js) e deixa um aviso no preflight.
 */
import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/utils/demFile.js', () => ({ loadDemFromFile: vi.fn() }))
vi.mock('../../src/utils/terrain.js', async (original) => ({
  ...(await original()),
  loadTerrain: vi.fn(),
}))

import { useTerrain } from '../../src/hooks/useTerrain.js'
import { demDoubt } from '../../src/mission/demCheck.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { loadDemFromFile } from '../../src/utils/demFile.js'
import { loadTerrain } from '../../src/utils/terrain.js'
import { browserVazio, emptyContainer } from '../lib/sessao.mjs'

const CAIXA = [-8.42, 38.05, -8.4, 38.07]
const serra = (lon, lat) => 200 + 3000 * (lon + 8.42) + 2000 * (lat - 38.05)
const com = (f) => ({ elevationAt: f })
const vezes = (k, mais = 0) => com((x, y) => serra(x, y) * k + mais)

describe('demDoubt', () => {
  it('as mesmas cotas, com o ruído de um relevo global, não levantam dúvida', () => {
    const ruido = com((x, y) => serra(x, y) + 12 * Math.sin(x * 9000) + 8)
    expect(demDoubt(com(serra), ruido, CAIXA)).toBeNull()
    // a altura do elipsóide, 55 m acima, também não: as alturas são diferenças
    expect(demDoubt(vezes(1, 55), com(serra), CAIXA)).toBeNull()
  })
  it('centímetros, pés e um desvio grande', () => {
    expect(demDoubt(vezes(100), com(serra), CAIXA)).toMatchObject({ kind: 'offset' })
    expect(demDoubt(vezes(1 / 0.3048), com(serra), CAIXA)).toMatchObject({ kind: 'offset' })
    expect(demDoubt(vezes(1, -300), com(serra), CAIXA).m).toBeCloseTo(-300, 6)
  })
  it('um sítio baixo em pés vê-se pelo desnível; uma pedreira nova, não', () => {
    const baixo = (x, y) => 5 + 1500 * (x + 8.42) + 300 * (y - 38.05)
    const pes = com((x, y) => baixo(x, y) / 0.3048)
    const d = demDoubt(pes, com(baixo), CAIXA)
    expect(d).toMatchObject({ kind: 'relief' })
    expect(d.ratio).toBeCloseTo(3.28, 2)
    const cava = com(
      (x, y) => baixo(x, y) - 60 * Math.max(0, 1 - Math.hypot(x + 8.41, y - 38.06) * 150),
    )
    expect(demDoubt(cava, com(baixo), CAIXA)).toBeNull()
  })
  it('sem relevo global, ou com ele a zero, contam os limites do sítio', () => {
    for (const g of [null, com(() => 0), com(() => null)]) {
      expect(demDoubt(vezes(1), g, CAIXA)).toBeNull()
      expect(demDoubt(vezes(100), g, CAIXA)).toMatchObject({ kind: 'range' })
    }
    // a mesma cota existe nos Alpes
    expect(
      demDoubt(
        com(() => 4000),
        null,
        [7, 46, 7.1, 46.1],
      ),
    ).toBeNull()
    expect(
      demDoubt(
        com(() => 4000),
        null,
        CAIXA,
      ),
    ).toMatchObject({ kind: 'range' })
  })
  it('um ficheiro sem cotas na caixa não diz nada', () => {
    expect(
      demDoubt(
        com(() => null),
        com(serra),
        CAIXA,
      ),
    ).toBeNull()
  })
})

describe('importar um MDT', () => {
  const bbox = [-8.5, 38, -8.3, 38.2]
  const ring = [
    [CAIXA[0], CAIXA[1]],
    [CAIXA[2], CAIXA[1]],
    [CAIXA[2], CAIXA[3]],
  ]
  const geom = { ring, ringBbox: CAIXA }
  const mdt = (k) => ({ source: 'file', label: 'm.tif', bbox, fileBbox: bbox, ...vezes(k) })
  const ficheiro = new File(['x'], 'm.tif')
  const abrir = async () => {
    const { createRoot } = await import('react-dom/client')
    const r = { current: null }
    const App = () => {
      r.current = useTerrain({ geom, ringValid: true })
      return null
    }
    root = createRoot(emptyContainer())
    await act(async () => root.render(createElement(App)))
    // o relevo global da área, que se descarrega sozinho
    await act(() => new Promise((ok) => setTimeout(ok, 20)))
    expect(r.current.terrain.status).toBe('ready')
    return r
  }
  let root
  afterEach(() => act(async () => root.unmount()))
  beforeEach(() => {
    browserVazio()
    loadTerrain.mockReset().mockResolvedValue({ bbox, ...com(serra) })
    loadDemFromFile.mockReset()
  })

  it('com cotas certas entra sem perguntar', async () => {
    const r = await abrir()
    loadDemFromFile.mockResolvedValue(mdt(1))
    await act(() => r.current.handleImportDem(ficheiro))
    expect(r.current.demQuestion).toBeNull()
    expect(r.current.terrain).toMatchObject({ status: 'ready', data: { source: 'file' } })
    expect(r.current.terrain.data.doubt).toBeUndefined()
  })

  it('com cotas a mais pergunta: «Não usar» devolve o relevo de antes', async () => {
    const r = await abrir()
    loadDemFromFile.mockResolvedValue(mdt(100))
    await act(() => r.current.handleImportDem(ficheiro))
    expect(r.current.demQuestion).toMatchObject({ name: 'm.tif', doubt: { kind: 'offset' } })
    // enquanto não se responde, não há relevo com que exportar
    expect(r.current.terrain.status).toBe('loading')
    act(() => r.current.demQuestion.answer(false))
    expect(r.current.demQuestion).toBeNull()
    expect(r.current.terrain.status).toBe('ready')
    expect(r.current.terrain.data.source).toBeUndefined()
    expect(r.current.demFileLabel).toBeNull()
  })

  it('«Usar mesmo assim» fica com a dúvida', async () => {
    const r = await abrir()
    loadDemFromFile.mockResolvedValue(mdt(100))
    await act(() => r.current.handleImportDem(ficheiro))
    act(() => r.current.demQuestion.answer(true))
    expect(r.current.terrain.data).toMatchObject({ source: 'file', doubt: { kind: 'offset' } })
    expect(r.current.demFileLabel).toBe('m.tif')
  })

  it('sem relevo global para comparar, valem os limites do sítio', async () => {
    const r = await abrir()
    loadTerrain.mockRejectedValue(new Error('sem rede'))
    loadDemFromFile.mockResolvedValue(mdt(100))
    await act(() => r.current.handleImportDem(ficheiro))
    expect(r.current.demQuestion).not.toBeNull()
  })
})

it('o preflight avisa enquanto o MDT duvidoso estiver em uso', () => {
  const plan = { waypoints: [], lines: [], error: null }
  const doubt = { kind: 'offset', m: 19800, own: 20000, global: 200 }
  const c = { plan, terrainRoute: { covered: true, status: 'ready', source: 'file', doubt } }
  const it = preflightArea(c).find((i) => i.code === 'terrain-doubt-offset')
  expect(it).toMatchObject({ level: 'warn', params: { m: 19800, own: 20000, global: 200 } })
})
