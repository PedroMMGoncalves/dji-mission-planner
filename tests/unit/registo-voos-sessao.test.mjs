/**
 * O voo marcado feito, pelos hooks verdadeiros (tests/lib/sessao.mjs): o plano
 * do painel leva a altura, o espaçamento e o sensor (useAreaMission) até ao
 * registo de voos (useFlightLog, pela operação do dia), e com outros o voo
 * volta a ficar por fazer. As regras em si estão em missao-voada.test.mjs.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { useDayOperation } from '../../src/hooks/useDayOperation.js'
import { checklistStorageKey } from '../../src/components/ChecklistPage.jsx'
import { abrirSessao } from '../lib/sessao.mjs'

const kx = 111320 * Math.cos((38.04 * Math.PI) / 180)
const P = ([x, y]) => [-8.42 + x / kx, 38.04 + y / 110950]
const PROJECTO = {
  app: 'dji-mission-planner',
  version: 2,
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { usefulMin: 28 },
  ring: [
    [0, 0],
    [1200, 0],
    [1200, 800],
    [0, 800],
  ].map(P),
  // o espaçamento à mão: a altura e o sensor não mudam as linhas
  params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
  bases: [{ id: 'a', label: 'A', point: P([600, 400]) }],
}

const NOME = 'registo'
const useDia = ({ area, t }) =>
  useDayOperation({
    missionName: NOME,
    missionMode: 'area',
    area,
    sheets: { fieldSheets: null },
    ops: { perBlockBases: false },
    t,
  })

let s
beforeEach(async () => {
  s = await abrirSessao({ useExtra: useDia })
})
afterEach(() => s.fechar())

const feitos = () => [...s.extra.done]
const rotulos = () => Object.values(s.area.baseLayout.byBlock).map((b) => b.flightLabel)
const linhas = () => JSON.parse(localStorage.getItem(checklistStorageKey(NOME))).voos
const params = (p) => s.act(() => s.setParams((q) => ({ ...q, ...p })))
const sensor = (payloadId) => s.act(() => s.hw.setDrone({ ...s.hw.drone, payloadId }))

/** [o que muda, mudar, repor, o que o registo guarda da missão] */
const MUDANCAS = [
  [
    'a altura',
    () => params({ altitude: 60 }),
    () => params({ altitude: 100 }),
    { altura: 60, espaco: 40, sensor: 'P1' },
  ],
  [
    'o sensor',
    () => sensor('MAPPER_PLUS'),
    () => sensor('P1'),
    { altura: 100, espaco: 40, sensor: 'MAPPER_PLUS' },
  ],
  [
    'o espaçamento das linhas',
    () => params({ manualSpacing: 42 }),
    () => params({ manualSpacing: 40 }),
    { altura: 100, espaco: 42, sensor: 'P1' },
  ],
]

describe.each(['tiles', 'lines'])('divisão %s', (mode) => {
  test.each(MUDANCAS)('mudar %s: o voo por fazer; reposto, feito', async (_, mudar, repor, m) => {
    await s.abrir({ ...PROJECTO, split: { mode, tileSize: 400 } })
    const voos = rotulos()
    expect(voos.length).toBeGreaterThan(1)
    const voo = voos[1]
    expect(feitos()).toEqual([])
    await s.act(() => s.extra.toggle(voo))
    expect(feitos()).toEqual([voo])

    await mudar()
    // os mesmos voos, e o feito passa ao aviso
    expect(rotulos()).toEqual(voos)
    expect(feitos()).toEqual([])
    expect(s.extra.unmatched).toHaveLength(1)
    expect(s.extra.labelOnly).toEqual([])

    await repor()
    expect(feitos()).toEqual([voo])
    expect(s.extra.unmatched).toEqual([])

    // voado também assim: duas linhas, cada uma com a missão dela
    await mudar()
    await s.act(() => s.extra.toggle(voo))
    expect(feitos()).toEqual([voo])
    const missoes = linhas()
      .filter((r) => r.fim)
      .map((r) => r.bloco.missao)
    expect(missoes).toEqual([{ altura: 100, espaco: 40, sensor: 'P1' }, m])
    // desmarcar é só o desta
    await s.act(() => s.extra.toggle(voo))
    expect(feitos()).toEqual([])
    await repor()
    expect(feitos()).toEqual([voo])
  })
})
