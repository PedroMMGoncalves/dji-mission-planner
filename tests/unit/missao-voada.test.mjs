/**
 * Feito é o voo da MESMA missão, e não só da mesma área: com outras linhas,
 * outra altura ou outro sensor, o voo volta a ficar por fazer
 * (src/mission/flownBlock.js). Um voo de uma só linha, cujo invólucro não tem
 * área, reconhece-se pelo traço. O que os registos anteriores não gravaram
 * não se compara. E os limiares, com um caso de cada lado.
 */
import { describe, expect, test } from 'vitest'
import { flightLogRows, mergeFlightLog, syncFlightLog } from '../../src/data/checklist.js'
import { doneLabels, markFlightDone, unmarkFlight } from '../../src/mission/dayPlan.js'
import { layoutBlocks } from '../../src/mission/baseLayout.js'
import { DEFAULT_PARAMS, DEFAULT_SPLIT } from '../../src/mission/defaults.js'
import {
  SAME_BLOCK_MIN_FRACTION,
  confirmByLabel,
  matchFlightLog,
  planFlights,
  withFlownMission,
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

function planoDe(n) {
  const r = planMissionFromProject(n, { vlosM: 1000 })
  const layout = layoutBlocks({
    blocks: r.blocks,
    bases: n.bases,
    manual: {},
    vlosM: 1000,
    defaultRadiusM: 100,
    speed: r.speed,
  })
  // como useAreaMission
  const blocks = withFlownMission(r.blocks, {
    altitudeM: r.params.altitude,
    spacingM: r.spacingM,
    payloadId: n.drone.payloadId,
    sensor: r.sensor,
  })
  return {
    flights: planFlights(blocks, layout.byBlock),
    rows: flightLogRows(blocks, layout.byBlock),
  }
}
/** Todos os voos marcados, um a um, e o registo gravado e lido. */
const todosFeitos = (p) =>
  JSON.parse(
    JSON.stringify(
      p.flights.reduce((r, f) => markFlightDone(r, f.label, '10:00', p.rows, p.flights), []),
    ),
  )
const feito = (f, fim = '10:00') => ({ n: f.label, fim, bloco: f.bloco })
const nFeitos = (rows, p) => doneLabels(rows, p.flights).size

/** Uma linha como se gravava antes: sem a missão, e nas células sem as linhas. */
function antiga(row) {
  const { celula, missao: _m, linhas, ...bloco } = row.bloco
  if (celula) return { ...row, bloco }
  const { rumos: _r, ...l } = linhas
  return { ...row, bloco: { ...bloco, linhas: l } }
}

const grelha = {
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { usefulMin: 28 },
  ring: rect(0, 0, 1500, 800),
  bases: [{ id: 'b1', label: 'A', point: ll([700, 400]), radiusM: null }],
  split: { ...DEFAULT_SPLIT, mode: 'tiles' },
  params: { ...DEFAULT_PARAMS, altitude: 100, speed: 10, angle: 90, sideOverlap: 70 },
}
const com = (params, n = grelha) => ({ ...n, params: { ...n.params, ...params } })

describe('células: a mesma área com outra missão fica por fazer', () => {
  const antes = planoDe(grelha)
  const rows = todosFeitos(antes)
  const total = antes.flights.length

  test('a mesma missão continua feita', () => {
    expect(total).toBeGreaterThan(5)
    expect(nFeitos(rows, planoDe(grelha))).toBe(total)
    // o que não muda as linhas, a altura nem o sensor não conta
    expect(nFeitos(rows, planoDe(com({ frontOverlap: 60, speed: 8 })))).toBe(total)
  })

  const mudancas = {
    'a altura': com({ altitude: 50 }),
    'a sobreposição lateral': com({ sideOverlap: 85 }),
    'uma sobreposição próxima, com o mesmo número de linhas': com({ sideOverlap: 72 }),
    'a dupla grelha': com({ crosshatch: true }),
    'o sensor': { ...grelha, drone: { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' } },
  }
  for (const [nome, n] of Object.entries(mudancas))
    test(`mudar ${nome}: todos por fazer, no aviso; reposto, feitos`, () => {
      const p = planoDe(n)
      // as células são as mesmas: só a missão mudou
      expect(p.flights.map((f) => f.bloco.contorno)).toEqual(
        antes.flights.map((f) => f.bloco.contorno),
      )
      const m = matchFlightLog(rows, p.flights)
      expect(m.done.size).toBe(0)
      expect(m.unmatched).toHaveLength(total)
      expect(m.labelOnly).toEqual([])
      expect(nFeitos(rows, planoDe(grelha))).toBe(total)
      // e uma linha gravada antes desta regra continua a contar pela área
      expect(nFeitos(rows.map(antiga), p)).toBe(total)
    })

  test('só a altura, ou só o sensor, com o espaçamento à mão', () => {
    const n = com({ spacingMode: 'manual', manualSpacing: 30 })
    for (const mode of ['tiles', 'lines']) {
      const m = { ...n, split: { ...n.split, mode } }
      const p = planoDe(m)
      const r = todosFeitos(p)
      expect(nFeitos(r, p)).toBe(p.flights.length)
      const outraAltura = planoDe(com({ altitude: 60 }, m))
      expect(nFeitos(r, outraAltura)).toBe(0)
      expect(nFeitos(r.map(antiga), outraAltura)).toBe(p.flights.length)
      const outroSensor = { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' }
      const q = planoDe({ ...m, drone: outroSensor })
      expect(nFeitos(r, q)).toBe(0)
      expect(nFeitos(r.map(antiga), q)).toBe(p.flights.length)
    }
  })

  test('voado às duas alturas: duas linhas, também na fusão com a checklist', () => {
    const p = planoDe(com({ altitude: 50, spacingMode: 'manual', manualSpacing: 30 }))
    const q = planoDe(com({ altitude: 100, spacingMode: 'manual', manualSpacing: 30 }))
    const label = p.flights[0].label
    const base = markFlightDone(p.rows, label, '10:00', p.rows, p.flights)
    const gravado = markFlightDone(base, label, '11:00', q.rows, q.flights)
    const junto = mergeFlightLog(base, gravado, base)
    expect(junto.filter((r) => r.n === label && r.fim).map((r) => r.fim)).toEqual([
      '10:00',
      '11:00',
    ])
    for (const x of [p, q]) expect([...doneLabels(junto, x.flights)]).toEqual([label])
    expect(mergeFlightLog(junto, gravado, base)).toBe(junto)
  })
})

describe('a fusão de um registo anterior com o voo marcado outra vez', () => {
  const linhasDe = { ...grelha, split: { ...DEFAULT_SPLIT, mode: 'lines' } }
  for (const [nome, n] of [
    ['células', grelha],
    ['voos por linhas', linhasDe],
  ]) {
    const p = planoDe(n)
    const label = p.flights[0].label
    const base = todosFeitos(p).map(antiga)
    const remarcar = (rows, hora) =>
      JSON.parse(
        JSON.stringify(
          markFlightDone(unmarkFlight(rows, label, p.flights), label, hora, p.rows, p.flights),
        ),
      )
    const doVoo = (rows) => rows.filter((r) => r.n === label)

    test(`${nome}: a linha que ganhou a missão toma o lugar da antiga`, () => {
      // a mesma hora: remarcado no mesmo minuto
      for (const hora of ['11:00', '10:00']) {
        const gravado = remarcar(base, hora)
        const junto = mergeFlightLog(base, gravado, base)
        expect(junto).toHaveLength(base.length)
        expect(doVoo(junto).map((r) => r.fim)).toEqual([hora])
        expect(doVoo(junto)[0].bloco).toEqual(p.flights[0].bloco)
        expect(mergeFlightLog(junto, gravado, base)).toBe(junto)
        expect(nFeitos(junto, p)).toBe(p.flights.length)
      }
    })

    test(`${nome}: uma hora corrigida à mão na página fica`, () => {
      const local = base.map((r) => (r.n === label ? { ...r, fim: '10:07' } : r))
      const junto = mergeFlightLog(local, remarcar(base, '11:00'), base)
      expect(doVoo(junto).map((r) => r.fim)).toEqual(['10:07'])
    })

    test(`${nome}: a antiga ainda gravada ao lado da nova são duas linhas`, () => {
      const nova = doVoo(remarcar(base, '11:00'))[0]
      for (const gravado of [
        [...base, nova],
        [nova, ...base],
      ]) {
        const junto = mergeFlightLog(base, gravado, base)
        expect(doVoo(junto).map((r) => r.fim)).toEqual(['10:00', '11:00'])
        expect(mergeFlightLog(junto, gravado, base)).toBe(junto)
      }
    })

    test(`${nome}: duas missões do mesmo bloco, as duas gravadas, são duas linhas`, () => {
      const actual = [feito(p.flights[0])]
      const { bloco } = actual[0]
      const outra = { ...bloco, missao: { ...bloco.missao, altura: 60 } }
      const gravado = [...actual, { ...actual[0], fim: '11:00', bloco: outra }]
      for (const g of [gravado, gravado.slice(1)]) {
        const junto = mergeFlightLog(actual, g, actual)
        expect(junto.map((r) => [r.fim, r.bloco.missao.altura])).toEqual([
          ['10:00', 100],
          ['11:00', 60],
        ])
        expect(mergeFlightLog(junto, g, actual)).toBe(junto)
      }
    })
  }
})

describe('um registo estragado não é bloco nenhum, e nunca dá erro', () => {
  const maus = [
    null,
    NaN,
    Infinity,
    -1,
    0,
    5,
    'x',
    '',
    true,
    [],
    {},
    { toString: 1, valueOf: 1 },
    [null],
    [1],
    [{}],
    [[]],
    [['a', 'b']],
    [[NaN, 1]],
    [[null, null]],
    [
      [1, 2],
      [1, 2],
    ],
  ]
  /** Os caminhos de todos os campos, a qualquer profundidade. */
  const caminhos = (o, pre = []) =>
    o && typeof o === 'object'
      ? Object.keys(o).flatMap((k) => [[...pre, k], ...caminhos(o[k], [...pre, k])])
      : []
  const comValor = (row, path, v) => {
    const r = JSON.parse(JSON.stringify(row))
    let o = r
    for (const k of path.slice(0, -1)) o = o[k]
    o[path.at(-1)] = v
    return r
  }
  const furo = [rect(100, 100, 200, 200)]
  const quadrado = {
    lines: [[ll([10, 0]), ll([10, 400])]],
    cellRing: rect(0, 0, 400, 400),
    cellHoles: furo,
  }
  const linha = [ll([600, 0]), ll([600, 400])]
  const flights = planFlights(
    withFlownMission(
      [
        { id: 1, ...quadrado },
        { id: 2, lines: [linha], waypoints: linha },
      ],
      { altitudeM: 100, spacingM: 30, payloadId: 'P1' },
    ),
  )
  const plano = flights.map((f) => ({ n: f.label }))
  const rows = flights.map((f) => feito(f))

  for (const [i, nome] of ['uma célula', 'um voo por linhas'].entries())
    test(`cada campo de ${nome}, com ${maus.length} valores`, () => {
      const paths = caminhos(rows[i])
      for (const p of ['bloco.linhas.rumos.0.1', 'bloco.missao.altura', 'bloco.contorno.0.0'])
        expect(paths.map((x) => x.join('.'))).toContain(p)
      for (const path of paths)
        for (const mau of maus) {
          const r = rows.map((x, j) => (j === i ? comValor(x, path, mau) : x))
          const caso = `${path.join('.')} = ${JSON.stringify(mau)}`
          expect(() => {
            const m = matchFlightLog(r, flights)
            // a outra linha não é afectada
            expect(m.flightOf.has(r[1 - i])).toBe(true)
            const { label } = flights[i]
            const marcado = markFlightDone(r, label, '12:00', plano, flights)
            unmarkFlight(marcado, label, flights)
            confirmByLabel(r, flights)
            syncFlightLog(r, plano, flights, { add: true })
            mergeFlightLog(rows, r, rows)
            mergeFlightLog(r, rows, r)
          }, caso).not.toThrow()
        }
    })

  test('um campo com outra coisa: o voo fica por fazer', () => {
    for (const [path, mau] of [
      ['id', 'x'],
      ['contorno.0', null],
      ['buracos', 5],
      ['buracos.0', [null]],
      ['celula', 'x'],
      ['linhas', null],
      ['linhas', []],
      ['linhas.m', '400'],
      ['linhas.nadir', null],
      ['linhas.rumos', null],
      ['linhas.rumos', [null]],
      ['linhas.rumos', [1]],
      ['linhas.rumos', [{}]],
      ['linhas.rumos.0.0', NaN],
      ['missao', null],
      ['missao', 'x'],
      ['missao', {}],
      ['missao.altura', '100'],
      ['missao.sensor', 3],
    ]) {
      const r = comValor(rows[0], ['bloco', ...path.split('.')], mau)
      const m = matchFlightLog([r], flights)
      expect(m.done.size, `${path} = ${JSON.stringify(mau)}`).toBe(0)
      expect(m.unmatched).toEqual([r])
    }
    expect(doneLabels(rows, flights).size).toBe(2)
  })
})

describe('um voo de uma só linha', () => {
  // três quilómetros por 150 m, com 8 min: um voo por linha
  const estreita = {
    ...grelha,
    ring: rect(0, 0, 3000, 150),
    battery: { usefulMin: 8 },
    split: { ...DEFAULT_SPLIT, mode: 'lines' },
  }

  test('marca-se, reconhece-se e desmarca-se, sem linhas a mais no registo', () => {
    const p = planoDe(estreita)
    expect(p.flights.length).toBeGreaterThan(3)
    for (const f of p.flights) expect(f.bloco.contorno).toHaveLength(2)
    const rows = todosFeitos(p)
    expect(rows).toHaveLength(p.flights.length)
    const m = matchFlightLog(rows, p.flights)
    expect(m.unmatched).toEqual([])
    // cada linha é o seu voo, e não o da linha ao lado
    for (const [r, f] of m.flightOf) expect(f.label).toBe(r.n)
    expect(m.flightOf.size).toBe(p.flights.length)
    // só um: os vizinhos ficam por fazer
    expect([...doneLabels([rows[1]], p.flights)]).toEqual([rows[1].n])
    // as linhas gravadas antes também se reconhecem
    expect(nFeitos(rows.map(antiga), p)).toBe(p.flights.length)
    expect(nFeitos(unmarkFlight(rows, rows[0].n, p.flights), p)).toBe(p.flights.length - 1)
  })
})

/* ---- os limiares, um caso de cada lado ---- */
const voo = (b, missao = {}) =>
  planFlights(
    withFlownMission([{ id: 1, ...b }], {
      altitudeM: 100,
      spacingM: 30,
      payloadId: 'P1',
      ...missao,
    }),
  )
const eMesmo = (a, b) =>
  doneLabels([{ n: a[0].label, fim: '10:00', bloco: a[0].bloco }], b).size === 1

describe('os limiares', () => {
  test('a área: 98 % em comum', () => {
    const cel = (w) => voo({ cellRing: rect(0, 0, w, 400) })
    expect(SAME_BLOCK_MIN_FRACTION).toBe(0.98)
    for (const [w, same] of [
      [400 * 0.982, true],
      [400 * 0.978, false],
      [400 / 0.982, true],
      [400 / 0.978, false],
    ])
      expect(eMesmo(cel(400), cel(w)), `${w} m`).toBe(same)
    // do mesmo tamanho, mas ao lado
    expect(eMesmo(cel(400), voo({ cellRing: rect(7, 0, 407, 400) }))).toBe(true)
    expect(eMesmo(cel(400), voo({ cellRing: rect(9, 0, 409, 400) }))).toBe(false)
  })

  // o contorno fica o mesmo: só mudam as linhas
  const lado = (graus, m = 300, n = 5) => {
    const a = (graus * Math.PI) / 180
    return Array.from({ length: n }, (_, i) => [
      ll([50 + i * 10, 20]),
      ll([50 + i * 10 + m * Math.sin(a), 20 + m * Math.cos(a)]),
    ])
  }
  const tipos = {
    'uma célula': (lines) => voo({ cellRing: rect(0, 0, 400, 400), lines }),
    'um voo por linhas': (lines) => voo({ waypoints: rect(0, 0, 400, 400), lines }),
  }
  for (const [nome, de] of Object.entries(tipos)) {
    test(`a direcção em ${nome}: ±5°`, () => {
      for (const [g, same] of [
        [24.8, true],
        [25.2, false],
        [15.2, true],
        [14.8, false],
        [200, true], // ao contrário é a mesma linha
      ])
        expect(eMesmo(de(lado(20)), de(lado(g))), `${g}°`).toBe(same)
      // de um lado e do outro do norte
      expect(eMesmo(de(lado(2)), de(lado(178)))).toBe(true)
      expect(eMesmo(de(lado(3)), de(lado(177)))).toBe(false)
    })

    test(`o comprimento em ${nome}: ±2 %`, () => {
      for (const [m, same] of [
        [300 * 0.982, true],
        [300 * 0.978, false],
        [300 / 0.982, true],
        [300 / 0.978, false],
      ])
        expect(eMesmo(de(lado(20)), de(lado(20, m))), `${m} m`).toBe(same)
    })

    test(`a dupla grelha em ${nome}: a ordem das grelhas não conta, a falta de uma sim`, () => {
      const [x, y] = [lado(0), lado(90)]
      expect(eMesmo(de([...x, ...y]), de([...y, ...x]))).toBe(true)
      expect(eMesmo(de([...x, ...y]), de(lado(0, 300, 10)))).toBe(false)
    })
  }

  test('a altura, o espaçamento e o sensor', () => {
    const b = { cellRing: rect(0, 0, 400, 400), lines: lado(0) }
    const mesmo = (missao, de = {}) => eMesmo(voo(b, de), voo(b, missao))
    expect(mesmo({ altitudeM: 100.04 })).toBe(true)
    expect(mesmo({ altitudeM: 100.1 })).toBe(false)
    expect(mesmo({ spacingM: 30.5 })).toBe(true)
    expect(mesmo({ spacingM: 30.7 })).toBe(false)
    expect(mesmo({ payloadId: 'L3' })).toBe(false)
    // dois sensores personalizados só se distinguem pela óptica
    const custom = (focalLength) => ({
      payloadId: 'CUSTOM',
      sensor: { type: 'camera', focalLength },
    })
    expect(mesmo(custom(24), custom(24))).toBe(true)
    expect(mesmo(custom(35), custom(24))).toBe(false)
  })

  test('uma só linha: 98 % do comprimento, a menos de meio metro', () => {
    const linha = (x0, y0, x1, y1) => {
      const l = [ll([x0, y0]), ll([x1, y1])]
      return voo({ lines: [l], waypoints: l })
    }
    const a = linha(0, 0, 1000, 0)
    for (const [r, same] of [
      [[1000, 0, 0, 0], true], // ao contrário
      [[0, 0.4, 1000, 0.4], true],
      [[0, 0.6, 1000, 0.6], false],
      [[0, 0, 1000, 0.6], false],
      [[18, 0, 1018, 0], true],
      [[22, 0, 1022, 0], false],
      [[0, 0, 982, 0], true],
      [[0, 0, 978, 0], false],
    ])
      expect(eMesmo(a, linha(...r)), r.join(' ')).toBe(same)
    // uma linha na diagonal, com os pontos do meio: o arredondamento dá-lhe área
    const meio = [0, 0.3, 0.7, 1].map((k) => ll([900 * k, 700 * k]))
    const d = voo({ lines: [meio], waypoints: meio })
    expect(eMesmo(d, linha(0, 0, 900, 700))).toBe(true)
    // duas linhas a um metro uma da outra já são uma área
    const duas = rect(0, 0, 1000, 1)
    expect(eMesmo(a, voo({ lines: [duas.slice(0, 2), duas.slice(2)], waypoints: duas }))).toBe(
      false,
    )
  })
})
