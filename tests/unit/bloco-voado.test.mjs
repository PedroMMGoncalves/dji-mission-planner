/**
 * O feito segue o bloco voado e não o rótulo do voo (#191). Desligar um
 * bloco, mudar-lhe a base, mudar as bases ou refazer a divisão renumera os
 * voos; um bloco nunca voado ficava com o «feito» do rótulo. A linha do
 * registo guarda agora o bloco voado (src/mission/flownBlock.js), e na
 * dúvida o voo fica por fazer, com um aviso no painel do dia.
 */
import { describe, expect, test } from 'vitest'
import { flightLogRows, mergeFlightLog, syncFlightLog } from '../../src/data/checklist.js'
import { layoutBlocks } from '../../src/mission/baseLayout.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import { doneLabels, markFlightDone, unmarkFlight } from '../../src/mission/dayPlan.js'
import {
  confirmByLabel,
  editedRow,
  flownBlock,
  leftRow,
  matchFlightLog,
  planFlights,
} from '../../src/mission/flownBlock.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'

const LAT = 39
const LON = -8
const ll = ([x, y]) => [LON + x / (111320 * Math.cos((LAT * Math.PI) / 180)), LAT + y / 110950]
const rect = (x0, y0, x1, y1) =>
  [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(ll)

/* ---- o plano a sério: a reprodução do defeito ---- */
const projecto = {
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { usefulMin: 28 },
  ring: rect(0, 0, 2400, 1600),
  bases: [
    { id: 'b1', label: 'A', point: ll([800, 800]), radiusM: null },
    { id: 'b2', label: 'B', point: ll([2100, 800]), radiusM: null },
  ],
  split: { ...DEFAULT_SPLIT, mode: 'battery' },
  params: { ...DEFAULT_PARAMS, altitude: 100, speed: 10, angle: 90 },
}
function planoDe(n) {
  const r = planMissionFromProject(n, { vlosM: 1000 })
  const layout = layoutBlocks({
    blocks: r.blocks,
    bases: n.bases,
    manual: n.blockBase ?? {},
    vlosM: 1000,
    defaultRadiusM: 100,
    speed: r.speed,
  })
  return {
    blocks: r.blocks,
    order: layout.order,
    flights: planFlights(r.blocks, layout.byBlock),
    rows: flightLogRows(r.blocks, layout.byBlock),
  }
}
const feitos = (rows, p) => {
  const d = doneLabels(rows, p.flights)
  return p.flights.filter((f) => d.has(f.label)).map((f) => f.blockId)
}
const rotulo = (p, id) => p.flights.find((f) => f.blockId === id)?.label
const crescente = (a, b) => a - b
const naOrigem = ([lon, lat]) => Math.abs(lon - LON) < 1e-6 && Math.abs(lat - LAT) < 1e-6
const feito = (f, fim = '10:00') => ({ n: f.label, fim, bloco: f.bloco })

describe('o feito segue o bloco quando os voos se renumeram', () => {
  const antes = planoDe(projecto)
  const voados = antes.order.slice(0, 3)
  let registo = []
  for (const id of voados)
    registo = markFlightDone(registo, rotulo(antes, id), '10:00', antes.rows, antes.flights)

  test('no mesmo plano, os voados', () => {
    expect(antes.order.length).toBeGreaterThan(4)
    expect(feitos(registo, antes).sort(crescente)).toEqual([...voados].sort(crescente))
    // e depois de gravado e lido
    expect(feitos(JSON.parse(JSON.stringify(registo)), antes)).toHaveLength(3)
  })

  test('desligar um bloco voado: nenhum outro fica feito, e o registo dele fica por reconhecer', () => {
    const p = planoDe({ ...projecto, disabledTiles: new Set([voados[0] - 1]) })
    // o defeito: o rótulo do primeiro voo é agora de outro bloco
    expect(p.flights.some((f) => f.label === rotulo(antes, voados[0]))).toBe(true)
    expect(feitos(registo, p).sort(crescente)).toEqual(voados.slice(1).sort(crescente))
    const m = matchFlightLog(registo, p.flights)
    expect(m.unmatched.map((r) => r.n)).toEqual([rotulo(antes, voados[0])])
    expect(m.labelOnly).toEqual([])
    // religado, volta a feito
    expect(feitos(registo, planoDe(projecto))).toHaveLength(3)
  })

  test('mudar um bloco voado de base: continua feito, com o rótulo novo', () => {
    const p = planoDe({ ...projecto, blockBase: { [voados[0]]: 'b2' } })
    expect(rotulo(p, voados[0])).not.toBe(rotulo(antes, voados[0]))
    // o tamanho das células pode mudar com as bases; aqui não muda
    expect(p.blocks).toHaveLength(antes.blocks.length)
    expect(feitos(registo, p).sort(crescente)).toEqual([...voados].sort(crescente))
    expect(matchFlightLog(registo, p.flights).unmatched).toEqual([])
  })

  test('outra área: feito só o que é o mesmo bloco, o resto no aviso', () => {
    // numa grelha de lado fixo, cortar um canto da área só muda a célula dele
    const grelha = { ...projecto, split: { ...DEFAULT_SPLIT, mode: 'tiles' } }
    const a = planoDe(grelha)
    const canto = a.flights.find((f) => f.bloco.contorno.some((p) => naOrigem(p)))
    const outros = a.flights.filter((f) => f !== canto).slice(0, 2)
    const rows = [canto, ...outros].map((f) => feito(f))
    expect(feitos(rows, a)).toHaveLength(3)
    const cortada = [
      [120, 0],
      [2400, 0],
      [2400, 1600],
      [0, 1600],
      [0, 120],
    ].map(ll)
    const p = planoDe({ ...grelha, ring: cortada })
    const m = matchFlightLog(rows, p.flights)
    expect(m.unmatched).toEqual([rows[0]])
    expect([...m.flightOf.keys()]).toEqual(rows.slice(1))
    for (const [r, f] of m.flightOf) expect(f.bloco.contorno).toEqual(r.bloco.contorno)
    expect(m.done.size).toBe(2)
  })

  test('outra divisão: nenhum bloco é o mesmo, e ficam todos no aviso', () => {
    const p = planoDe({ ...projecto, ring: rect(-400, 0, 2400, 1600) })
    const m = matchFlightLog(registo, p.flights)
    expect(m.done.size).toBe(0)
    expect(m.unmatched).toHaveLength(3)
  })
})

/* ---- os casos, com blocos feitos à mão ---- */
const celula = (id, ...r) => ({ id, areaHa: 10, timeS: 600, cellRing: rect(...r) })
const voos = (blocks, labels) =>
  planFlights(blocks, Object.fromEntries(blocks.map((b, i) => [b.id, { flightLabel: labels[i] }])))
const A = celula(1, 0, 0, 400, 400)
const B = celula(2, 400, 0, 800, 400)
const C = celula(3, 800, 0, 1200, 400)
const plano = voos([A, B, C], ['A-1', 'A-2', 'A-3'])
const linhas = (p) => p.map((f) => ({ n: f.label, area: '10.0', previsto: '10', duracao: '' }))

describe('o mesmo bloco', () => {
  const novo = (...blocks) => voos(blocks, ['Z-1', 'Z-2', 'Z-3'])
  const done = (rows, p) => [...doneLabels(rows, p)]

  test('a divisão refeita: um bloco que o voado só cobre em parte fica por fazer', () => {
    const rows = [feito(plano[0])]
    expect(done(rows, novo(celula(1, 0, 0, 400, 400)))).toEqual(['Z-1'])
    // um acerto de poucos metros é o mesmo bloco
    expect(done(rows, novo(celula(1, 0, 0, 403, 400)))).toEqual(['Z-1'])
    // mais 5 %, metade, o dobro, o vizinho do mesmo tamanho: não
    for (const r of [
      [0, 0, 420, 400],
      [200, 0, 600, 400],
      [0, 0, 800, 400],
      [0, 0, 200, 400],
      [400, 0, 800, 400],
    ])
      expect(done(rows, novo(celula(1, ...r)))).toEqual([])
  })

  test('dois blocos voados não fazem um bloco novo', () => {
    const rows = [feito(plano[0]), feito(plano[1])]
    const p = novo(celula(1, 0, 0, 800, 400))
    expect(done(rows, p)).toEqual([])
    expect(matchFlightLog(rows, p).unmatched).toEqual(rows)
  })

  test('um buraco que deixa de o ser: há terreno por voar', () => {
    const furo = { ...A, cellHoles: [rect(100, 100, 200, 200)] }
    const [f] = voos([furo], ['A-1'])
    expect(done([feito(f)], novo(furo))).toEqual(['Z-1'])
    expect(done([feito(f)], novo(A))).toEqual([])
  })

  test('voos por linhas com o mesmo contorno: contam a direcção, o comprimento e a grelha nadir', () => {
    const emX = [0, 100, 200, 300, 400].map((y) => [ll([0, y]), ll([400, y])])
    const emY = [0, 100, 200, 300, 400].map((x) => [ll([x, 0]), ll([x, 400])])
    const porLinhas = (id, lines, extra = {}) => ({ id, lines, waypoints: lines.flat(), ...extra })
    const [x] = voos([porLinhas(1, emX)], ['A-1'])
    expect(x.bloco.linhas).toMatchObject({ rumo: 90, nadir: false })
    expect(Math.abs(x.bloco.linhas.m - 2000)).toBeLessThan(5)
    const p = novo(porLinhas(1, emY), porLinhas(2, emX))
    expect(done([feito(x)], p)).toEqual(['Z-2'])
    expect(done([feito(x)], novo(porLinhas(1, emX, { nadirLineLocal: 0 })))).toEqual([])
    expect(done([feito(x)], novo(porLinhas(1, [emX[0], emX[4]])))).toEqual([])
    // uma célula com o mesmo contorno não é o mesmo voo
    expect(done([feito(x)], novo(A))).toEqual([])
    // iguais em tudo: o id; sem ele, na dúvida nenhum
    expect(done([feito(x)], novo(porLinhas(2, emX), porLinhas(1, emX)))).toEqual(['Z-2'])
    expect(done([feito(x)], novo(porLinhas(2, emX), porLinhas(3, emX)))).toEqual([])
  })

  test('um bloco gravado sem contorno, ou estragado, não é bloco nenhum', () => {
    for (const bloco of [
      { voo: 'A-1' },
      { voo: 'A-1', contorno: 'x' },
      { voo: 'A-1', contorno: [[0, 0]] },
      'x',
    ])
      expect(done([{ n: 'A-1', fim: '10:00', bloco }], plano)).toEqual([])
    expect(flownBlock(null, 'A-1').contorno).toEqual([])
  })
})

describe('marcar e desmarcar com os voos renumerados', () => {
  // o bloco 1, já voado, foi desligado: o 2 é agora o A-1
  const renumerado = voos([B, C], ['A-1', 'A-2'])
  const voado = { ...feito(plano[0]), obs: 'vento' }

  test('marcar o voo novo com o rótulo do antigo dá-lhe uma linha sua', () => {
    const rows = markFlightDone([voado], 'A-1', '11:00', linhas(renumerado), renumerado)
    expect(rows[0]).toBe(voado)
    expect(rows.map((r) => [r.n, r.fim ?? ''])).toEqual([
      ['A-1', '10:00'],
      ['A-1', '11:00'],
      ['A-2', ''],
    ])
    expect(rows[1].bloco).toEqual(renumerado[0].bloco)
    expect([...doneLabels(rows, renumerado)]).toEqual(['A-1'])
    // no plano antigo os dois são reconhecidos
    expect([...doneLabels(rows, plano)]).toEqual(['A-1', 'A-2'])
  })

  test('desmarcar apaga só a hora do bloco, e a linha toma o rótulo actual', () => {
    const rows = [voado, { ...feito(plano[1]), baterias: 'B1' }]
    const after = unmarkFlight(rows, 'A-1', renumerado)
    expect(after[0]).toBe(voado)
    expect(after[1]).toMatchObject({ n: 'A-1', fim: '', baterias: 'B1' })
    expect(doneLabels(after, renumerado).size).toBe(0)
    // marcar outra vez usa essa linha
    const again = markFlightDone(after, 'A-1', '12:00', linhas(renumerado), renumerado)
    expect(again).toHaveLength(2)
    expect(again[1]).toMatchObject({ n: 'A-1', fim: '12:00', baterias: 'B1' })
  })

  test('importar blocos do plano: as linhas dos voos por fazer, não a do bloco feito', () => {
    const p = voos([A, B, C], ['B-3', 'A-1', 'A-2'])
    // o bloco 1 (hoje B-3) está feito na linha A-1: falta a do A-1 de hoje
    const rows = syncFlightLog([voado], linhas(p), p, { add: true })
    expect(rows).toHaveLength(3)
    expect(rows.filter((l) => l !== voado).map((l) => l.n)).toEqual(['A-1', 'A-2'])
  })
})

describe('registos só com o rótulo', () => {
  const antigos = [
    { n: 'A-1', fim: '09:00', obs: 'ok' },
    { n: 'X-9', fim: '09:30' },
    { n: 'A-2', fim: '' },
    { n: '', fim: '08:00' },
  ]

  test('não contam como feitos; dizem-se à parte os que têm um voo com o rótulo', () => {
    const m = matchFlightLog(antigos, plano)
    expect(m.done.size).toBe(0)
    expect(m.labelOnly).toEqual([antigos[0]])
    expect(m.unmatched).toEqual([antigos[1]])
  })

  test('confirmar pelos rótulos dá-lhes o bloco, sem mudar o que está escrito', () => {
    const rows = confirmByLabel(antigos, plano)
    expect([...doneLabels(rows, plano)]).toEqual(['A-1'])
    expect(rows[0]).toEqual({ ...antigos[0], bloco: plano[0].bloco })
    expect(rows.slice(1)).toEqual(antigos.slice(1))
    expect(confirmByLabel(rows, plano)).toBe(rows)
    expect(confirmByLabel(null, plano)).toEqual([])
  })

  test('marcar em vez de confirmar: outra linha, com a hora de agora; a antiga fica', () => {
    const rows = markFlightDone(antigos, 'A-1', '11:00', linhas(plano), plano)
    expect(rows).toEqual(expect.arrayContaining([antigos[0], antigos[1]]))
    expect(rows.filter((r) => r.n === 'A-1').map((r) => r.fim)).toEqual(['09:00', '11:00'])
    expect([...doneLabels(rows, plano)]).toEqual(['A-1'])
  })
})

describe('a linha escrita à mão na checklist', () => {
  test('a hora escrita grava o bloco do voo com esse rótulo', () => {
    let r = { n: 'A-2', fim: '' }
    for (const v of ['1', '10', '10:4', '10:42']) r = editedRow(r, 'fim', v, plano)
    expect(r).toEqual({ n: 'A-2', fim: '10:42', bloco: plano[1].bloco })
    expect(editedRow({ n: 'X-9', fim: '' }, 'fim', '10:00', plano)).toEqual({
      n: 'X-9',
      fim: '10:00',
    })
    expect(editedRow(r, 'obs', 'sol', plano).bloco).toBe(r.bloco)
  })

  test('corrigir a hora, mesmo apagando-a primeiro, não muda o bloco', () => {
    const outro = voos([B, C], ['A-1', 'A-2'])
    const antes = feito(plano[0])
    let r = editedRow(antes, 'fim', '', outro, antes)
    r = editedRow(r, 'fim', '10:05', outro, antes)
    expect(leftRow(r, 'fim', outro, antes)).toBe(r)
    expect(r.bloco).toBe(antes.bloco)
    expect(doneLabels([r], outro).size).toBe(0)
  })

  test('apagar a hora devolve a linha ao plano, com o rótulo actual do bloco', () => {
    const outro = voos([A, B, C], ['B-3', 'A-1', 'A-2'])
    const antes = feito(plano[0])
    const r = leftRow(editedRow(antes, 'fim', '', outro, antes), 'fim', outro, antes)
    expect(r).toMatchObject({ n: 'B-3', fim: '' })
  })

  test('mudar o rótulo de uma linha feita: o voo desse rótulo, ou nenhum', () => {
    const antes = feito(plano[0])
    const meio = editedRow(antes, 'n', 'A-', plano, antes)
    expect(doneLabels([meio], plano).size).toBe(0)
    const r = leftRow(editedRow(meio, 'n', 'A-3', plano, antes), 'n', plano, antes)
    expect([...doneLabels([r], plano)]).toEqual(['A-3'])
    // reposto, continua a ser do seu bloco
    expect([...doneLabels([editedRow(meio, 'n', 'A-1', plano, antes)], plano)]).toEqual(['A-1'])
    // sair da célula sem mudar nada não confirma um registo antigo
    const antigo = { n: 'A-1', fim: '09:00' }
    expect(leftRow(antigo, 'n', plano, antigo)).toBe(antigo)
    expect(leftRow(antigo, 'fim', plano, antigo)).toBe(antigo)
  })
})

describe('a fusão com a checklist aberta noutro separador', () => {
  const renumerado = voos([B, C], ['A-1', 'A-2'])

  test('a marca traz o bloco voado', () => {
    const base = linhas(plano)
    const gravado = markFlightDone(base, 'A-2', '10:42', base, plano)
    const junto = mergeFlightLog(base, gravado, base)
    expect([...doneLabels(junto, plano)]).toEqual(['A-2'])
    expect(mergeFlightLog(junto, gravado, base)).toBe(junto)
  })

  test('dois voos com o mesmo rótulo e blocos diferentes ficam os dois', () => {
    const base = [feito(plano[0])]
    const gravado = markFlightDone(base, 'A-1', '11:00', linhas(renumerado), renumerado)
    const junto = mergeFlightLog(base, gravado, base)
    expect(junto.map((r) => [r.n, r.fim ?? ''])).toEqual([
      ['A-1', '10:00'],
      ['A-1', '11:00'],
      ['A-2', ''],
    ])
    expect(mergeFlightLog(junto, gravado, base)).toBe(junto)
  })

  test('desmarcar um voo renumerado e confirmar um registo antigo passam para a página', () => {
    const base = [feito(plano[1])]
    const desmarcado = unmarkFlight(base, 'A-1', renumerado)
    expect(mergeFlightLog(base, desmarcado, base)[0]).toMatchObject({ n: 'A-1', fim: '' })
    const antigo = [{ n: 'A-1', fim: '09:00' }]
    const junto = mergeFlightLog(antigo, confirmByLabel(antigo, plano), antigo)
    expect([...doneLabels(junto, plano)]).toEqual(['A-1'])
  })
})
