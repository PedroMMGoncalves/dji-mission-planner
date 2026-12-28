/**
 * O registo de voos em dia com o plano (syncFlightLog), as linhas de um plano
 * anterior (previousPlanRows) e a chave da checklist de cada missão.
 */
import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { flightLogRows, previousPlanRows, syncFlightLog } from '../../src/data/checklist.js'
import {
  checklistKeys,
  checklistStorageKey,
  STORAGE_KEY,
  storedChecklist,
} from '../../src/data/checklistStore.js'
import { markFlightDone } from '../../src/mission/dayPlan.js'
import { matchFlightLog, planFlights, withFlownMission } from '../../src/mission/flownBlock.js'

const M = 111320
const ll = ([x, y]) => [-8 + x / (M * Math.cos((38 * Math.PI) / 180)), 38 + y / M]
const rect = (x, w, h = 400) =>
  [
    [x, 0],
    [x + w, 0],
    [x + w, h],
    [x, h],
  ].map(ll)

/** Um plano de faixas de `w` m, com o espaçamento dado. */
function planoDe(n, w, spacingM = 50) {
  const blocks = withFlownMission(
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      areaHa: (w * 400) / 1e4,
      timeS: 300,
      cellRing: rect(i * w, w),
      lines: [[ll([i * w + 5, 0]), ll([i * w + 5, 400])]],
    })),
    { altitudeM: 100, spacingM, payloadId: 'P1' },
  )
  const labels = Object.fromEntries(
    blocks.map((b, i) => [b.id, { flight: i + 1, flightLabel: `A-${i + 1}`, transitS: 0 }]),
  )
  return { voos: planFlights(blocks, labels), linhas: flightLogRows(blocks, labels) }
}
const VELHO = planoDe(6, 100, 50)
const NOVO = planoDe(4, 150, 40)
const marcar = (rows, plano, ...quais) =>
  quais.reduce((r, n) => markFlightDone(r, n, '09:00', plano.linhas, plano.voos), rows)

describe('o plano muda depois de haver voos feitos', () => {
  const rows = marcar(null, VELHO, 'A-1', 'A-2')

  test('os feitos ficam como história e o plano de agora aparece uma vez', () => {
    expect(rows).toHaveLength(6)
    const depois = syncFlightLog(rows, NOVO.linhas, NOVO.voos)
    expect(depois.map((l) => [l.n, l.area, l.fim ?? ''])).toEqual([
      ['A-1', '4.0', '09:00'],
      ['A-2', '4.0', '09:00'],
      ['A-1', '6.0', ''],
      ['A-2', '6.0', ''],
      ['A-3', '6.0', ''],
      ['A-4', '6.0', ''],
    ])
    expect(depois[0]).toBe(rows[0])
    expect([...previousPlanRows(depois, NOVO.voos)]).toEqual(rows.slice(0, 2))
    expect(matchFlightLog(depois, NOVO.voos).done.size).toBe(0)
    // repetir, ou importar outra vez, não muda nada
    expect(syncFlightLog(depois, NOVO.linhas, NOVO.voos)).toBe(depois)
    expect(syncFlightLog(depois, NOVO.linhas, NOVO.voos, { add: true })).toBe(depois)
  })

  test('voltar ao plano de antes: os voos feitos voltam a ser os dele', () => {
    const ida = syncFlightLog(rows, NOVO.linhas, NOVO.voos)
    const volta = syncFlightLog(ida, VELHO.linhas, VELHO.voos)
    expect(volta.map((l) => l.n)).toEqual(VELHO.linhas.map((l) => l.n))
    expect([...matchFlightLog(volta, VELHO.voos).done]).toEqual(['A-1', 'A-2'])
    expect(previousPlanRows(volta, VELHO.voos).size).toBe(0)
  })

  test('o que se escreveu numa linha por voar não se perde, e o voo que já não há diz-se', () => {
    const com = rows.map((l) => (l.n === 'A-6' ? { ...l, obs: 'vento' } : l))
    const depois = syncFlightLog(com, NOVO.linhas, NOVO.voos)
    const linha = depois.find((l) => l.obs === 'vento')
    expect(linha).toMatchObject({ n: 'A-6' })
    expect(previousPlanRows(depois, NOVO.voos).has(linha)).toBe(true)
    // a de um voo que ainda há segue o rótulo, com a área de agora
    const a3 = rows.map((l) => (l.n === 'A-3' ? { ...l, obs: 'sombra' } : l))
    expect(
      syncFlightLog(a3, NOVO.linhas, NOVO.voos).filter((l) => l.obs === 'sombra'),
    ).toMatchObject([{ n: 'A-3', area: '6.0' }])
  })

  test('marcar um voo do plano novo dá uma linha a cada voo, e não toca nos antigos', () => {
    const depois = marcar(rows, NOVO, 'A-1')
    expect(depois.filter((l) => l.n === 'A-1').map((l) => l.area)).toEqual(['4.0', '6.0'])
    expect(depois).toHaveLength(6)
    expect([...matchFlightLog(depois, NOVO.voos).done]).toEqual(['A-1'])
  })

  test('outra altura, com os mesmos blocos: cada voo a repetir ganha a sua linha', () => {
    // os outros voos já tinham linha, com a área e o tempo de sempre
    const outra = {
      ...VELHO,
      voos: VELHO.voos.map((v) => ({
        ...v,
        bloco: { ...v.bloco, missao: { ...v.bloco.missao, altura: 60 } },
      })),
    }
    const depois = syncFlightLog(rows, outra.linhas, outra.voos)
    expect(depois.map((l) => [l.n, l.fim ?? ''])).toEqual([
      ['A-1', '09:00'],
      ['A-2', '09:00'],
      ...VELHO.linhas.map((l) => [l.n, '']),
    ])
    expect(syncFlightLog(depois, outra.linhas, outra.voos)).toBe(depois)
    // e com todos feitos, também
    const todos = marcar(null, VELHO, ...VELHO.linhas.map((l) => l.n))
    expect(syncFlightLog(todos, outra.linhas, outra.voos)).toHaveLength(12)
  })

  test('uma linha que o piloto tirou não volta sozinha; «Importar blocos» repõe-na', () => {
    const sem = rows.filter((l) => l.n !== 'A-5')
    expect(syncFlightLog(sem, VELHO.linhas, VELHO.voos)).toBe(sem)
    expect(syncFlightLog(sem, VELHO.linhas, VELHO.voos, { add: true }).map((l) => l.n)).toEqual(
      VELHO.linhas.map((l) => l.n),
    )
  })

  test('sem plano, ou sem registo: nada muda; as linhas à mão ficam', () => {
    expect(syncFlightLog(rows, [], [])).toBe(rows)
    expect(syncFlightLog(null, null)).toEqual([])
    expect(previousPlanRows(null, NOVO.voos).size).toBe(0)
    expect(previousPlanRows(rows, []).size).toBe(0)
    const mao = [{ n: '', obs: 'voo de teste' }, ...rows]
    expect(syncFlightLog(mao, NOVO.linhas, NOVO.voos)[2]).toBe(mao[0])
  })
})

describe('a chave da checklist', () => {
  const guardar = (o) => (k) => (k in o ? JSON.stringify(o[k]) : null)

  test('um nome simples fica com a chave que já tinha', () => {
    expect(checklistStorageKey('lousal-norte')).toBe(`${STORAGE_KEY}:lousal-norte`)
  })

  test('nomes sem letras latinas, ou que se simplificam no mesmo, têm chaves diferentes', () => {
    const nomes = [
      '日本',
      '中国',
      '...',
      '',
      'Évora',
      'evora',
      'Evora',
      'a b',
      'a-b',
      'a_b',
      'missao',
    ]
    expect(new Set(nomes.map(checklistStorageKey)).size).toBe(nomes.length)
    // o mesmo nome escrito com o acento separado é a mesma missão
    expect(checklistStorageKey('E\u0301vora')).toBe(checklistStorageKey(' Évora '))
  })

  test('propriedade: duas missões só têm a mesma chave se o nome é o mesmo', () => {
    const nome = fc.string({ unit: 'binary', maxLength: 80 })
    const igual = (s) => s.trim().normalize('NFC')
    fc.assert(
      fc.property(nome, nome, (a, b) => {
        fc.pre(igual(a) !== igual(b))
        expect(checklistStorageKey(a)).not.toBe(checklistStorageKey(b))
      }),
    )
  })

  test('a checklist gravada com a chave antiga lê-se, se for desta missão', () => {
    const antiga = { missionName: 'Évora Sul', voos: [{ n: 'A-1' }] }
    const store = guardar({ [`${STORAGE_KEY}:evora-sul`]: antiga })
    expect(storedChecklist('Évora Sul', store)).toMatchObject({
      data: antiga,
      from: `${STORAGE_KEY}:evora-sul`,
    })
    expect(checklistKeys('Évora Sul', store)).toEqual([
      checklistStorageKey('Évora Sul'),
      `${STORAGE_KEY}:evora-sul`,
    ])
    expect(storedChecklist('Evora Sul', store)).toMatchObject({
      data: null,
      other: { name: 'Évora Sul' },
    })
    // sem nome gravado numa chave com ele, não se sabe de quem é: pergunta-se
    expect(
      storedChecklist('日本', guardar({ [`${STORAGE_KEY}:missao`]: { voos: [] } })).other,
    ).toMatchObject({ name: 'missao' })
    expect(storedChecklist('x', guardar({ [STORAGE_KEY]: { missionName: 5 } })).data).toEqual({
      missionName: 5,
    })
  })
})
