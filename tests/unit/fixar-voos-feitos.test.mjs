/**
 * Uma mudança a meio da campanha que refaz o corte, pelos hooks verdadeiros: os voos feitos
 * ficam fixos sem se perguntar, o resto divide-se de novo, e o Ctrl+Z, o ficheiro, a
 * gravação e «Dividir tudo de novo» levam-nos consigo. As linhas medem-se em
 * voos-fixos.test.mjs; os gestos, em tests/e2e/cenarios/voos-feitos-fixos.mjs.
 */
import JSZip from 'jszip'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  flightLabelsOf,
  flownNow,
  noFlyInput,
} from '../../src/mission/areaPipeline/preflightInput.js'
import { preflightFor } from '../../src/mission/preflightFor.js'
import { P, campanha, metros, quadrado } from '../lib/medir-voos-fixos.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

let s
beforeEach(async () => {
  s = await abrirSessao()
})
afterEach(() => s.fechar())

const FEITOS = ['B-8', 'B-9', 'A-3']
const voos = () => s.dia.log.plan.map((f) => f.label).sort()
const feitos = () => [...s.dia.done].sort()
const contorno = (label) => s.dia.log.plan.find((f) => f.label === label).bloco.contorno
const fixos = () => s.area.fixed?.flights.map((f) => f.label).sort() ?? []
const pergunta = () => s.flown.question && [s.flown.question.total, s.flown.question.lost]
const aMeio = async (mais = {}) => {
  await s.abrir({ version: 2, ...campanha(), ...mais })
  expect(s.project.projectError).toBeNull()
  for (const l of FEITOS) await s.act(() => s.dia.mark(l))
  expect(feitos()).toEqual([...FEITOS].sort())
}
const zona = async (x, y, lado = 80) => {
  await s.act(() => s.geom.zones.startZone())
  await s.act(() => s.geom.zones.setZoneShape('polygon'))
  for (const p of quadrado(x, y, lado)) await s.act(() => s.geom.handleAreaClick(P(p)))
  await s.act(() => s.geom.handleFinishDraw())
  await s.act(() => s.geom.zones.setZoneNoFly(0, true))
}
/** O preflight da área, com as zonas verificadas; `flown`: o que flownNow deu. */
const itensDe = (flown) =>
  preflightFor('area', {
    ...{ plan: s.area.plan, blocks: flown?.blocks ?? s.area.blocks, zones: s.area.zones },
    noFly: noFlyInput(s.geom.noFly, {
      isArea: true,
      waypoints: s.area.blocks.flatMap((b) => b.waypoints),
      breaks: cortes(s.area.blocks),
      baseOf: () => null,
      sensor: s.hw.sensor,
      overshootM: s.params.overshoot,
      flightOfIndex: null,
      transits: s.area.transits,
      labels: flightLabelsOf(s.area.baseLayout),
      flown,
    }),
  })
const cortes = (blocks) => {
  let n = 0
  return blocks.slice(0, -1).map((b) => (n += b.waypoints.length))
}
/** Os nomes dos ficheiros que uma exportação descarrega. */
const exportar = async (sel) => {
  const guardados = []
  vi.stubGlobal('URL', { createObjectURL: (b) => guardados.push(b) && 'x', revokeObjectURL() {} })
  const a = { click() {}, remove() {} }
  vi.stubGlobal('document', {
    // a gravação automática, se calhar a meio, escreve aqui
    documentElement: { dataset: {} },
    createElement: () => a,
    body: { appendChild() {}, removeChild() {} },
  })
  try {
    await s.act(() => s.area.handleExportFlights(sel))
    await s.exportacao()
  } finally {
    vi.unstubAllGlobals()
  }
  const zip = await JSZip.loadAsync(await guardados[0].arrayBuffer())
  return Object.keys(zip.files).filter((f) => f.endsWith('.kmz'))
}

describe('uma mudança que refaz o corte', () => {
  test('uma base movida: os feitos ficam, com o rótulo e o contorno, sem pergunta', async () => {
    await aMeio()
    const antes = FEITOS.map(contorno)
    await s.act(() => s.actions.handleBaseDrag('b', P([1250, 500])))
    expect(pergunta()).toBeNull()
    expect(feitos()).toEqual([...FEITOS].sort())
    expect(FEITOS.map(contorno)).toEqual(antes)
  })
  test('outra bateria: fixos, diz-se quantos, e o Ctrl+Z e o Ctrl+Y levam-nos', async () => {
    await aMeio()
    const [plano, antes] = [voos(), FEITOS.map(contorno)]
    await s.act(() => s.painel.hw.setUsefulMin(20))
    expect(pergunta()).toBeNull()
    expect([fixos(), feitos()]).toEqual([[...FEITOS].sort(), [...FEITOS].sort()])
    expect(s.flown.note).toEqual({ n: 3 })
    expect(FEITOS.map(contorno)).toEqual(antes)
    const depois = voos()
    expect(depois).not.toEqual(plano)
    await s.act(() => s.geom.undoEdit())
    expect([voos(), fixos(), feitos(), s.flown.note]).toEqual([plano, [], [...FEITOS].sort(), null])
    await s.act(() => s.geom.redoEdit())
    expect([voos(), fixos(), feitos()]).toEqual([depois, [...FEITOS].sort(), [...FEITOS].sort()])
  })
  test('uma que não mexe no corte não fixa nada', async () => {
    await aMeio()
    await s.act(() => s.painel.setSafety({ ...s.safety, rcLost: 'land' }))
    expect([pergunta(), fixos(), s.flown.note]).toEqual([null, [], null])
  })
  test('outra altura pergunta, como sempre, e não fixa', async () => {
    await aMeio()
    await s.act(() => s.painel.areaParams.setParam('altitude', 20))
    expect(pergunta()).toEqual([3, 3])
    await s.act(() => s.flown.answer(false))
    expect([s.params.altitude, feitos()]).toEqual([15, [...FEITOS].sort()])
  })
})

describe('depois de fixos', () => {
  const mudar = () => s.act(() => s.painel.hw.setUsefulMin(20))

  test('gravam-se, e o ficheiro abre com o mesmo plano', async () => {
    await aMeio()
    await mudar()
    const [plano, ficheiro] = [voos(), s.gravado()]
    expect(ficheiro.split.fixedFlights.flights).toHaveLength(3)
    await s.abrir(ficheiro)
    expect(s.project.projectError).toBeNull()
    expect([voos(), fixos(), feitos()]).toEqual([plano, [...FEITOS].sort(), [...FEITOS].sort()])
  })
  test('um projecto sem voos fixos não ganha o campo', async () => {
    await aMeio()
    expect(s.gravado().split).not.toHaveProperty('fixedFlights')
  })
  test('voos fixos estragados: a área divide-se inteira e diz-se o que se corrigiu', async () => {
    await aMeio()
    await mudar()
    const f = s.gravado()
    f.split.fixedFlights.flights[0].lines = [[1, 2]]
    await s.abrir(f)
    expect([s.project.projectError, fixos()]).toEqual([null, []])
  })
  test('um voo novo feito junta-se aos fixos na mudança seguinte', async () => {
    await aMeio()
    await mudar()
    const novo = voos().find((v) => !FEITOS.includes(v) && v !== 'A-1')
    await s.act(() => s.dia.mark(novo))
    await s.act(() => s.painel.hw.setUsefulMin(24))
    expect(pergunta()).toBeNull()
    expect(fixos()).toEqual([...FEITOS, novo].sort())
    expect(feitos()).toEqual([...FEITOS, novo].sort())
  })
  test('sem a marca, fica o mesmo bloco até à mudança seguinte que refaça o corte', async () => {
    await aMeio()
    await mudar()
    const bloco = contorno('A-3')
    await s.act(() => s.dia.toggle('A-3'))
    expect(feitos()).toEqual(['B-8', 'B-9'])
    expect(contorno('A-3')).toEqual(bloco)
    await s.act(() => s.painel.setSafety({ ...s.safety, rcLost: 'land' }))
    expect(fixos()).toContain('A-3')
    await s.act(() => s.painel.hw.setUsefulMin(24))
    expect(pergunta()).toBeNull()
    expect(fixos()).toEqual(['B-8', 'B-9'])
  })
  test('«Dividir o resto de novo»: o voo sem marca volta a chão por dividir, os outros ficam', async () => {
    await aMeio()
    await mudar()
    await s.act(() => s.dia.toggle('A-3'))
    await s.act(() => s.geom.divideRest(s.area.freeze(s.dia.done)))
    expect([pergunta(), fixos(), feitos()]).toEqual([null, ['B-8', 'B-9'], ['B-8', 'B-9']])
    await s.act(() => s.geom.undoEdit())
    expect(fixos()).toEqual([...FEITOS].sort())
  })
  test('sem marca nenhuma, a mudança seguinte divide a área inteira', async () => {
    await aMeio()
    await mudar()
    for (const l of FEITOS) await s.act(() => s.dia.toggle(l))
    await s.act(() => s.painel.hw.setUsefulMin(24))
    expect([pergunta(), fixos()]).toEqual([null, []])
    expect(s.gravado().split).not.toHaveProperty('fixedFlights')
  })
  test('«Dividir tudo de novo» pergunta, e o Ctrl+Z repõe', async () => {
    await aMeio()
    await mudar()
    const plano = voos()
    await s.act(() => s.geom.divideAgain())
    const [total, lost] = pergunta()
    expect(total).toBe(3)
    expect(lost).toBeGreaterThan(0)
    await s.act(() => s.flown.answer(false))
    expect([voos(), fixos()]).toEqual([plano, [...FEITOS].sort()])
    await s.act(() => s.geom.divideAgain())
    await s.act(() => s.flown.answer(true))
    expect([fixos(), feitos().length]).toEqual([[], 3 - lost])
    await s.act(() => s.geom.undoEdit())
    expect([voos(), fixos(), feitos()]).toEqual([plano, [...FEITOS].sort(), [...FEITOS].sort()])
  })
})

describe('zonas desenhadas', () => {
  test('em chão por voar: não pergunta, e os feitos ficam', async () => {
    await aMeio()
    await zona(700, 700)
    expect([pergunta(), feitos(), fixos()]).toEqual([null, [...FEITOS].sort(), [...FEITOS].sort()])
  })
  test('por cima de um voo feito: continua feito', async () => {
    await aMeio()
    const [x, y] = contorno('B-9').reduce(([a, b], p) => [a + p[0], b + p[1]], [0, 0])
    const n = contorno('B-9').length
    const c = metros([x / n, y / n])
    await zona(c[0] - 40, c[1] - 40)
    expect([pergunta(), feitos()]).toEqual([null, [...FEITOS].sort()])

    // o preflight di-lo sem impedir, e só os outros voos saem nos ficheiros
    const agora = flownNow({
      ...{ blocks: s.area.blocks, waypoints: null, breaks: null, transits: s.area.transits },
      ...{ ring: s.geom.ring, zones: s.geom.noFly, done: s.dia.done },
      labels: flightLabelsOf(s.area.baseLayout),
    })
    expect(agora.overZone).toEqual(['B-9'])
    expect(agora.blocks).toHaveLength(voos().length - FEITOS.length)
    const itens = (flown) => itensDe(flown).filter((i) => i.code.startsWith('nofly'))
    expect(itens(null).some((i) => i.level === 'block')).toBe(true)
    expect(itens(agora).filter((i) => i.level === 'block')).toEqual([])
    expect(itens(agora)).toContainEqual({
      ...{ level: 'info', code: 'nofly-flown' },
      params: expect.objectContaining({ flights: 'B-9' }),
    })

    await s.act(() => s.area.leaveOut(agora.ids))
    const nomes = await exportar({ kind: 'all' })
    expect(nomes).toHaveLength(voos().length - 1)
    expect(nomes.some((f) => /B-9/.test(f))).toBe(false)
    const b9 = s.area.blocks.find((b) => b.id === [...agora.ids][0])
    await s.act(() => s.area.handleExportFlights({ kind: 'flight', blockId: b9.id }))
    await expect(s.exportacao()).rejects.toMatchObject({ code: 'flight-over-zone', detail: 'B-9' })
  })
  test('o contorno passa a deixar parte de um voo feito de fora: diz-se, e continua feito', async () => {
    await aMeio()
    const xs = contorno('B-9').map((p) => metros(p))
    const [x0, x1] = [Math.min(...xs.map((p) => p[0])), Math.max(...xs.map((p) => p[0]))]
    const [y0, y1] = [Math.min(...xs.map((p) => p[1])), Math.max(...xs.map((p) => p[1]))]
    const flown = (ring) =>
      flownNow({
        ...{ blocks: s.area.blocks, waypoints: null, breaks: null, transits: null },
        ...{ ring, zones: null, done: s.dia.done, labels: flightLabelsOf(s.area.baseLayout) },
      })
    await s.act(() => s.painel.hw.setUsefulMin(20))
    expect(flown(s.geom.ring).outside).toEqual([])
    const meio = [
      [x0 - 9, y0 - 9],
      [(x0 + x1) / 2, y0 - 9],
      [(x0 + x1) / 2, (y0 + y1) / 2],
      [x0 - 9, (y0 + y1) / 2],
    ].map(P)
    expect(flown(meio).outside).toContain('B-9')
    expect(
      preflightFor('area', { plan: s.area.plan, blocks: s.area.blocks, flownOutside: ['B-9'] }),
    ).toContainEqual({ level: 'info', code: 'flown-outside', params: { flights: 'B-9' } })
  })
})
