/**
 * A marca de um voo feito nunca se perde sem o utilizador saber: o Ctrl+Z e o Ctrl+Y, um
 * relevo novo, a Configuração mudada com outra missão aberta e uma lista que muda com a
 * pergunta à frente. O que se sabe repor fica fixo; o resto pergunta-se, ou diz-se
 * (src/hooks/useFlownGuard.js, src/hooks/useFlownMarks.js).
 */
import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('../../src/utils/demFile.js', () => ({ loadDemFromFile: vi.fn() }))
vi.mock('../../src/utils/terrain.js', async (original) => ({
  ...(await original()),
  loadTerrain: vi.fn(),
}))

import FlownLostNotice from '../../src/components/FlownLostNotice.jsx'
import { useTerrain } from '../../src/hooks/useTerrain.js'
import { NO_GUARD } from '../../src/hooks/useFlownGuard.js'
import { saveStep } from '../../src/mission/autosave.js'
import {
  defaultEquipment,
  resolveMissionBattery,
  updateAircraftEquipment,
} from '../../src/mission/equipment.js'
import { matchFlightLog } from '../../src/mission/flownBlock.js'
import {
  changedLimits,
  flownRowsByKey,
  lostMarks,
  normalizeFlownMarks,
  planLimits,
  rowKey,
  withLimits,
} from '../../src/mission/flownMarks.js'
import { PROJECT_FLOWN_MARKS_MAX } from '../../src/mission/limits/projectFile.js'
import { normalizeProject } from '../../src/mission/project.js'
import { loadDemFromFile } from '../../src/utils/demFile.js'
import { loadTerrain } from '../../src/utils/terrain.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao, browserVazio, emptyContainer } from '../lib/sessao.mjs'
import { abrirModos } from '../lib/sessao-modos.mjs'

const AREA = rect(0, 0, 1200, 800)
const projecto = {
  version: 2,
  missionName: 'sessao',
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { usefulMin: 28 },
  ring: AREA,
  areaOrigin: 'draw',
  params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
  split: { mode: 'tiles', tileSize: 400 },
  bases: [{ id: 'a', label: 'A', point: em(600, 400) }],
}
const passo = (dx, dy) => em(dx, dy).map((v, k) => v - em(0, 0)[k])

let s
afterEach(async () => {
  await s?.fechar()
  s = null
})

describe('o Ctrl+Z e o Ctrl+Y', () => {
  const voos = () => s.dia.log.plan.map((f) => f.label)
  const feitos = () => [...s.dia.done]
  const marcar = async (...ls) => {
    for (const l of ls) await s.act(() => s.dia.mark(l))
  }
  const mover = () => s.act(() => s.geom.handleAreaMove(passo(500, 300)))
  const desfaz = () => s.act(() => s.geom.undoEdit())
  const refaz = () => s.act(() => s.geom.redoEdit())
  const responde = (sim) => s.act(() => s.flown.answer(sim))
  const pilha = () => [s.geom.ring, s.geom.captureGeometry().stack.length, s.geom.redoNext?.token]
  beforeEach(async () => {
    s = await abrirSessao()
    await s.abrir(projecto)
  })

  test('com voos marcados depois da mudança, perguntam antes de os tirar', async () => {
    await mover()
    await marcar(...voos())
    const [antes, marcados] = [pilha(), feitos()]
    await desfaz()
    expect(s.flown.question).toMatchObject({ what: 'undo', labels: marcados })
    // «Cancelar» volta a pôr o passo: a pilha de desfazer fica como estava
    await responde(false)
    expect([pilha(), feitos(), s.flown.question]).toEqual([antes, marcados, null])
    await desfaz()
    await responde(true)
    expect([s.geom.ring, feitos()]).toEqual([AREA, []])
    // e refazer devolve-os, sem perguntar
    await refaz()
    expect([feitos(), s.flown.question]).toEqual([marcados, null])
  })

  test('refazer também', async () => {
    await mover()
    await desfaz()
    await marcar(...voos())
    const [antes, marcados] = [pilha(), feitos()]
    await refaz()
    expect(s.flown.question).toMatchObject({ what: 'redo', labels: marcados })
    await responde(false)
    expect([pilha(), feitos()]).toEqual([antes, marcados])
  })

  test('desfazer o que se acabou de aceitar repõe as marcas e não pergunta', async () => {
    await marcar(...voos())
    const marcados = feitos()
    await mover()
    await responde(true)
    expect(feitos().length).toBeLessThan(marcados.length)
    await desfaz()
    expect([feitos(), s.flown.question]).toEqual([marcados, null])
  })

  test('«Continuar» conta outra vez: uma lista que mudou mostra-se antes de se avançar', async () => {
    const [primeiro, ...outros] = voos()
    await marcar(primeiro)
    await mover()
    expect(s.flown.question.labels).toEqual([primeiro])
    // outro separador marca mais voos com a pergunta aberta
    await marcar(...outros)
    await responde(true)
    expect(s.geom.ring).toEqual(AREA)
    expect(s.flown.question.changed).toBe(true)
    expect(s.flown.question.lost).toBeGreaterThan(1)
    await responde(true)
    expect([s.flown.question, s.geom.ring === AREA]).toEqual([null, false])
    expect(s.geom.ring).not.toEqual(AREA)
  })
})

const O = em(0, 0)
const onda = (lon, lat) => 200 + 25 * Math.sin((lon - O[0]) * 400) * Math.cos((lat - O[1]) * 350)
/** Um relevo que cobre tudo, com `mais` metros a somar a cada ponto. */
const relevo = (mais = () => 0) => ({
  bbox: [O[0] - 0.05, O[1] - 0.05, O[0] + 0.05, O[1] + 0.05],
  elevationAt: (lon, lat) => onda(lon, lat) + mais(lon, lat),
})
const GLOBAL = relevo()
// árvores de 12 m, em manchas
const MDS = relevo((x, y) =>
  Math.sin((x - O[0]) * 2200) * Math.sin((y - O[1]) * 2700) > 0.3 ? 12 : 0,
)
const EIXO = [em(0, 0), em(900, 80), em(3000, 60)]
const BASES = [
  { id: 'a', label: 'A', point: em(300, 200), radiusM: null },
  { id: 'b', label: 'B', point: em(1900, 100), radiusM: null },
]

/** Uma área e um corredor com seguimento de terreno. */
async function modos(payloadId, split, { params = {}, largura = 1100, bases = BASES } = {}) {
  const ring = rect(0, 0, largura, 800)
  s = await abrirModos({ terrain: GLOBAL })
  await s.act(() => {
    s.hw.setDrone({ aircraftId: 'M400', payloadId })
    s.areaParams.setParams((p) => ({
      ...{ ...p, altitude: 90, frontOverlap: 75, sideOverlap: 65, speed: 8 },
      ...params,
    }))
    s.geom.applyProjectGeometry({
      ...{ ring, holes: [], cells: null, areaOrigin: 'draw' },
      split: { mode: split, tileSize: 300 },
    })
    s.corridor.setCorridorConfig((c) => ({ ...c, centreline: EIXO, split: 'battery' }))
    s.basesState.setBases(bases)
    s.setTerrainFollow((t) => ({ ...t, enabled: true }))
    s.hw.setUsefulMin(14)
  })
}
const contam = () => matchFlightLog(s.day.log.rows, s.day.log.plan).done.size
const MAG = { params: { altitude: 40, spacingMode: 'manual', manualSpacing: 40 } }
/** Linhas compridas da L3, que com as árvores do MDS já não cabem numa bateria. */
const LONGAS = { largura: 1700, bases: [] }
/** Marca os voos da área e espera que o projecto os guarde. */
async function marcarArea() {
  const rows = s.day.log.plan.map((f) => ({ n: f.label, fim: '10:30', bloco: f.bloco }))
  await s.registar(rows)
  await s.espera()
  expect(contam()).toBe(rows.length)
  return rows.length
}

describe('um relevo novo', () => {
  /** O que useTerrain faz com o relevo que chega; `pedido`: foi o operador a pedi-lo. */
  const chega = async (data, pedido, cancel = vi.fn()) => {
    await s.act(() =>
      s.guard.ask({ terrain: { status: 'ready', data } }, () => s.setData(data), {
        ...{ what: 'relief', quiet: !pedido, cancel },
      }),
    )
    return cancel
  }

  test('pedido pelo operador pergunta, e «Cancelar» fica com o de antes', async () => {
    await modos('L3', 'lines', LONGAS)
    const n = await marcarArea()
    const cancel = await chega(MDS, true)
    const { lost, what } = s.flown.question
    expect([what, lost > 0]).toEqual(['relief', true])
    await s.act(() => s.flown.answer(false))
    expect([cancel.mock.calls.length, contam()]).toEqual([1, n])
    await chega(MDS, true)
    await s.act(() => s.flown.answer(true))
    await s.espera()
    // o que se disse é o que se perde, e não se repete num aviso
    expect([contam(), s.marks.notice]).toEqual([n - lost, null])
  })

  test('chegado sozinho não pergunta: o aviso diz os que se perderam', async () => {
    await modos('L3', 'lines', LONGAS)
    const n = await marcarArea()
    await chega(MDS, false)
    await s.espera()
    expect(s.flown.question).toBeNull()
    expect(s.marks.notice.why).toBe('relief')
    expect(s.marks.notice.flights).toHaveLength(n - contam())
    // fechado, não volta
    await s.act(() => s.marks.dismiss())
    await s.espera()
    expect(s.marks.notice).toBeNull()
  })

  test('marcados ainda sem relevo: quando ele chega sozinho, o aviso diz os que se perderam', async () => {
    await modos('L3', 'lines', LONGAS)
    await s.act(() => {
      s.setData(null)
      s.setStatus('loading')
      s.setEpoch((k) => k + 1)
    })
    await s.espera()
    const n = await marcarArea()
    await s.act(() =>
      s.guard.ask(
        { terrain: { status: 'ready', data: MDS } },
        () => {
          s.setStatus(null)
          s.setData(MDS)
        },
        { what: 'relief', quiet: true },
      ),
    )
    await s.espera()
    expect(contam()).toBeLessThan(n)
    expect(s.marks.notice?.flights).toHaveLength(n - contam())
    await s.act(() => s.marks.dismiss())
    await s.espera()
    expect(s.marks.notice).toBeNull()
  })

  test('o que se sabe fixar fica como se voou', async () => {
    await modos('R3', 'battery', MAG)
    const n = await marcarArea()
    await chega(MDS, false)
    await s.espera()
    expect([contam(), s.flown.question, s.marks.notice]).toEqual([n, null, null])
  })

  test('o corredor compara a rota em planta; um registo anterior, a de sempre', async () => {
    await modos('P1', 'lines')
    await s.act(() => s.abrirModo('corridor'))
    const [voo] = await s.marcar()
    expect(voo.bloco.missao.planta).toBeLessThanOrEqual(voo.bloco.missao.rota)
    const plano = s.voos().map((f) => ({ ...f, bloco: { ...f.bloco } }))
    const com = (missao) => [
      {
        ...voo,
        modo: 'corridor',
        bloco: { ...voo.bloco, missao: { ...voo.bloco.missao, ...missao } },
      },
    ]
    const conta = (missao) => matchFlightLog(com(missao), plano).done.size
    // as subidas de um MDS alongam a rota no ar, e a de baixo é a mesma
    const { rota, planta } = voo.bloco.missao
    expect(conta({ rota: rota * 1.2 })).toBe(1)
    expect(conta({ planta: planta * 1.2 })).toBe(0)
    expect(conta({ planta: undefined })).toBe(1)
    expect(conta({ planta: undefined, rota: rota * 1.2 })).toBe(0)
  })
})

describe('a Configuração mudada com outra missão aberta', () => {
  /** Abre-se outra vez a missão, com a Configuração de `muda`. */
  const reabre = async (muda) => {
    await s.act(() => {
      s.hw.setEquipment(muda)
      s.setEpoch((n) => n + 1)
    })
    await s.espera()
  }
  const vlos = (m) => (e) => updateAircraftEquipment(e, 'M400', { vlosM: m })

  test('os voos que se sabe fixar ficam como se voaram', async () => {
    await modos('R3', 'battery', MAG)
    const n = await marcarArea()
    await reabre(vlos(300))
    expect([contam(), s.marks.notice]).toEqual([n, null])
    expect(s.area.fixed.flights).toHaveLength(n)
  })

  test('guardar logo a seguir a marcar: a lista já leva o voo', async () => {
    await modos('L3', 'battery')
    await s.registar(s.day.log.plan.map((f) => ({ n: f.label, fim: '10:30', bloco: f.bloco })))
    await s.act(() => s.flown.marks.now())
    expect(s.flownMarks.flights).toHaveLength(contam())
  })

  test('os outros dizem-se, com o valor que mudou e o botão que o repõe', async () => {
    await modos('L3', 'battery')
    const n = await marcarArea()
    const antes = s.flownMarks
    expect(antes.flights).toHaveLength(n)
    const era = s.hw.vlosM
    await reabre(vlos(300))
    expect(contam()).toBeLessThan(n)
    expect(s.marks.notice).toMatchObject({
      why: 'limits',
      back: { vlosM: era },
      now: { vlosM: 300 },
    })
    // por resolver, o projecto continua a sabê-lo: o aviso volta ao reabrir
    expect(s.flownMarks.limits.vlosM).toBe(era)
    expect(s.flownMarks.flights).toEqual(expect.arrayContaining(antes.flights))
    await s.act(() => s.marks.restore())
    await s.espera()
    expect([s.hw.vlosM, contam(), s.marks.notice]).toEqual([era, n, null])
  })

  test('perdidos todos: o que se aceitou não se repete, e o aviso fechado não volta', async () => {
    const PEQUENO = { largura: 1700, bases: [BASES[0]] }
    // aceite na pergunta
    await modos('L3', 'battery', PEQUENO)
    await marcarArea()
    await s.act(() => s.painel.hw.setEquipment(vlos(300)(s.hw.equipment)))
    expect(s.flown.question.lost).toBe(s.flown.question.total)
    await s.act(() => s.flown.answer(true))
    await s.espera()
    await s.espera()
    expect([contam(), s.marks.notice]).toEqual([0, null])
    await reabre(vlos(300))
    expect(s.marks.notice).toBeNull()
    await s.fechar()
    // mudada fora da missão: diz-se, e fecha-se de vez
    await modos('L3', 'battery', PEQUENO)
    const n = await marcarArea()
    await reabre(vlos(300))
    expect(s.marks.notice.flights).toHaveLength(n)
    await s.act(() => s.marks.dismiss())
    await s.espera()
    expect(s.marks.notice).toBeNull()
    await reabre(vlos(300))
    expect(s.marks.notice).toBeNull()
  })

  test('um relevo importado que não está: diz-se qual', async () => {
    await modos('L3', 'lines', LONGAS)
    const n = await marcarArea()
    await s.act(() => {
      s.setData(MDS)
      s.setMissingDem('serra.tif')
      s.setEpoch((k) => k + 1)
    })
    await s.espera()
    expect(contam()).toBeLessThan(n)
    expect(s.marks.notice).toMatchObject({ why: 'dem', dem: 'serra.tif' })
    // importado outra vez, contam todos e o aviso sai
    await s.act(() => {
      s.setData(GLOBAL)
      s.setMissingDem(null)
    })
    await s.espera()
    expect([contam(), s.marks.notice]).toEqual([n, null])
  })
})

describe('useTerrain pergunta por quem o chama', () => {
  const CAIXA = [-8.42, 38.05, -8.4, 38.07]
  const bbox = [-8.5, 38, -8.3, 38.2]
  const cotas = { bbox, elevationAt: () => 200 }
  const geom = { ring: [CAIXA.slice(0, 2), [-8.4, 38.05], [-8.4, 38.07]], ringBbox: CAIXA }
  let root
  let t
  let pedidos
  beforeEach(async () => {
    browserVazio()
    loadTerrain.mockReset().mockResolvedValue({ ...cotas })
    loadDemFromFile
      .mockReset()
      .mockResolvedValue({ ...cotas, source: 'file', label: 'm.tif', fileBbox: bbox })
    pedidos = []
    // a resposta fica para o teste, salvo no que ninguém pediu
    const guard = {
      ...NO_GUARD,
      ask: (change, go, o) => (o.quiet ? go(false) : pedidos.push({ change, go, ...o })),
    }
    const App = () => {
      t = useTerrain({ geom, ringValid: true, guard })
      return null
    }
    const { createRoot } = await import('react-dom/client')
    root = createRoot(emptyContainer())
    await act(async () => root.render(createElement(App)))
    await act(() => new Promise((ok) => setTimeout(ok, 20)))
  })
  afterEach(() => act(async () => root.unmount()))
  const importar = () => act(() => t.handleImportDem(new File(['x'], 'm.tif')))

  test('o que se descarrega sozinho entra; o importado espera, e «Cancelar» repõe o de antes', async () => {
    expect([t.terrain.status, pedidos.length]).toEqual(['ready', 0])
    await importar()
    expect([pedidos.length, t.terrain.status]).toEqual([1, 'loading'])
    act(() => pedidos[0].cancel())
    expect([t.terrain.status, t.terrain.data.source, t.demFileLabel]).toEqual([
      ...['ready', undefined, null],
    ])
  })

  test('voltar ao relevo global também, e «Cancelar» devolve o ficheiro', async () => {
    await importar()
    act(() => pedidos[0].go(false))
    expect(t.terrain.data.source).toBe('file')
    await act(() => t.handleLoadTerrain())
    expect(pedidos).toHaveLength(2)
    act(() => pedidos[1].cancel())
    expect([t.terrain.data.source, t.demFileLabel]).toEqual(['file', 'm.tif'])
  })
})

describe('o que o projecto guarda', () => {
  const row = (n, mais = {}) => ({ n, fim: '10:30', bloco: { id: 1, contorno: [[0, 0]] }, ...mais })
  const limits = planLimits(defaultEquipment(), 'M400')

  test('só contam as linhas com hora e bloco; uma corrigida à mão não se perdeu', () => {
    const [a, b] = [row('1'), row('2')]
    const rows = flownRowsByKey([a, b, row('3', { fim: '' }), { n: '4', fim: '11:00' }])
    expect([...rows.values()]).toEqual([a, b])
    expect(lostMarks([rowKey(a), rowKey(b), rowKey(row('9'))], rows, new Set([a]))).toEqual([
      rowKey(b),
    ])
  })

  test('o mesmo bloco voado a duas alturas são duas linhas', () => {
    const voado = (altura) => ({ voo: '1', bloco: { id: 1, contorno: AREA, missao: { altura } } })
    expect(rowKey(voado(100))).not.toBe(rowKey(voado(60)))
    expect(rowKey(voado(100))).toBe(rowKey(voado(100)))
  })

  test('os valores que mudaram, um a um e juntos, e a Configuração com eles', () => {
    const now = { ...limits, vlosM: 300, zoneRadiusM: 60 }
    expect(changedLimits(limits, now)).toEqual([
      { vlosM: limits.vlosM },
      { zoneRadiusM: limits.zoneRadiusM },
      { vlosM: limits.vlosM, zoneRadiusM: limits.zoneRadiusM },
    ])
    expect(planLimits(withLimits(defaultEquipment(), 'M400', now), 'M400')).toEqual(now)
  })

  test('um campo que não se lê abre como um projecto que não o traz', () => {
    const bom = { flights: ['a', 'b'], limits }
    expect(normalizeFlownMarks({ ...bom, flights: ['a', 'b', 'a'] })).toEqual(bom)
    // vazia lê-se: há voos feitos e nenhum conta
    expect(normalizeFlownMarks({ ...bom, flights: [] })).toEqual({ ...bom, flights: [] })
    for (const mau of [
      ...[null, 7, {}, { ...bom, flights: [3] }, { flights: ['a'] }],
      { ...bom, limits: { ...limits, vlosM: 1e9 } },
      { ...bom, flights: Array.from({ length: PROJECT_FLOWN_MARKS_MAX + 1 }, (_, i) => `${i}`) },
    ])
      expect(normalizeFlownMarks(mau)).toBeNull()
  })

  // com o tempo útil acertado numa M3E, ir à Geofísica (M300 RTK), voltar e reabrir passava-o a essa
  test('a bateria lembrada de outra aeronave continua a ser dela ao reabrir', async () => {
    s = await abrirModos()
    await s.act(() => s.hw.setDrone({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' }))
    await s.act(() => s.hw.setUsefulMin(12))
    await s.act(() => s.abrirModo('geo'))
    const { batteryMin } = s.hw
    await s.act(() => s.abrirModo('area'))
    const { drone, battery } = s.modeMemory
    expect(drone.aircraftId).toBe('M300RTK')
    const { modeMemory } = normalizeProject({ version: 3, modeMemory: s.modeMemory })
    const min = (escolha) => resolveMissionBattery(s.hw.equipment, 'M300RTK', escolha).usefulMin
    expect([min(battery), min(modeMemory.battery)]).toEqual([batteryMin, batteryMin])
  })

  test('dois separadores que só diferem nas marcas não estão em conflito', () => {
    const corpo = (altitude, flights) =>
      JSON.stringify({ params: { altitude }, flownMarks: { flights, limits } })
    const la = { body: corpo(80, ['a']), raw: 'outro' }
    expect(saveStep(corpo(80, ['a', 'b']), 'meu', la)).toBe('write')
    expect(saveStep(corpo(90, ['a', 'b']), 'meu', la)).toBe('conflict')
  })
})

test('o aviso diz os voos, o valor que mudou e o que o repõe', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { LangContext } = await import('../../src/i18n.jsx')
  const ler = (notice) =>
    renderToStaticMarkup(
      createElement(
        LangContext.Provider,
        { value: 'pt' },
        createElement(FlownLostNotice, { notice, dismiss() {}, restore() {}, onLoadTerrain() {} }),
      ),
    )
      .split('<')
      .map((x) => x.slice(x.indexOf('>') + 1))
      .join('')
  const flights = [
    { mode: 'area', label: '3' },
    { mode: 'area', label: '4' },
  ]
  const texto = ler({ flights, why: 'limits', back: { vlosM: 1000 }, now: { vlosM: 300 } })
  expect(texto).toContain('2 voos feitos deixaram de contar')
  expect(texto).toContain('era 1000 m e agora é 300 m')
  expect(texto).toContain('Repor 1000 m')
  expect(ler({ flights, why: 'dem', dem: 'serra.tif' })).toContain('«serra.tif»')
  // muitos: os primeiros, e o resto a pedido
  const muitos = Array.from({ length: 10 }, (_, i) => ({ mode: 'area', label: `A-${i + 1}` }))
  expect(ler({ flights: muitos, why: 'dem', dem: 'serra.tif' })).toContain('Ver os 10')
  expect(texto).not.toContain('Ver os')
})
