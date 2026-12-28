/**
 * Um número, um nome: o tempo total e a distância de cada voo são os mesmos nas
 * métricas, no painel do dia, na tabela dos voos, no relatório e no KMZ. O relatório
 * somava os voos sem o tempo no chão com as palavras das métricas (5 h 48 min contra
 * 6 h 20 min) e a distância por voo era só a das linhas (21–27 % abaixo do ficheiro).
 */
import { describe, expect, test } from 'vitest'
import { fmtTime } from '../../src/components/StatsPanel.jsx'
import { translate } from '../../src/i18n.jsx'
import { totalTimeNote } from '../../src/i18n/sets.js'
import { dayFlights } from '../../src/mission/dayPlan.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { withRouteLengths } from '../../src/mission/reliefTimes.js'
import { triggerText } from '../../src/mission/triggerInterval.js'
import { triggerParamValue } from '../../src/utils/exporters.js'
import { routeLengthM } from '../../src/utils/geo.js'
import { mission, rect } from '../lib/missao-com-zonas.mjs'
import { reportProps, reportText } from '../lib/relatorio.mjs'

const t = (key, vars) => translate('pt', key, vars)
const zones = [rect(300, 300, 420, 420)]

describe('tempo total', () => {
  test('o resumo diz o que contou: deslocações, chão e a soma dos voos', () => {
    const blocks = [1, 2].map((id) => ({ id, timeS: 600, overheadS: 210 }))
    const byBlock = { 1: { transitS: 60 }, 2: { transitS: 60 } }
    const r = opsSummary({ blocks, byBlock, groundS: 120, bases: 1 })
    expect(r).toMatchObject({ flownS: 1740, totalS: 1980, groundPerFlightS: 120 })
    expect(totalTimeNote(t, r)).toBe('com deslocações e 2 min no chão por voo')
    const semBase = opsSummary({ blocks: blocks.map((b) => ({ ...b, selfTransitS: 30 })) })
    expect(totalTimeNote(t, semBase)).toBe('com deslocações estimadas (sem base marcada)')
    expect(totalTimeNote(t, opsSummary({ blocks: [{ id: 1, timeS: 9 }] }))).toBe('sem deslocações')
    const imu = opsSummary({ blocks: [{ id: 1, timeS: 9, overheadS: 60 }] })
    expect(totalTimeNote(t, imu)).toBe('com o tempo fora da rota')
    expect(totalTimeNote(t, null)).toBe('')
  })

  test('o relatório mostra o total das métricas, e a soma dos voos com outro nome', () => {
    const props = reportProps(mission({ zones }))
    const texto = reportText(props)
    const { totalS, flownS } = props.ops
    expect(fmtTime(totalS)).not.toBe(fmtTime(flownS))
    expect(texto).toContain(
      `Tempo total ${fmtTime(totalS)} com deslocações e 2 min no chão por voo`,
    )
    expect(texto).toContain(`${fmtTime(flownS)} em bateria (soma dos voos)`)
    expect(texto).not.toContain(`${fmtTime(flownS)} com deslocações`)
  })
})

describe('distância de cada voo', () => {
  for (const [nome, extra] of [
    ['blocos do magnetómetro, com zona e relevo', { zones }],
    ['fotografia sem relevo', { mag: false, tf: false, mode: 'battery', params: {} }],
  ])
    test(`${nome}: é a do KMZ, e soma a distância total`, () => {
      const x = mission(extra)
      const blocks = withRouteLengths(x.m.blocks, x.m.terrainResult)
      expect(blocks.length).toBeGreaterThan(1)
      blocks.forEach((b, i) =>
        expect(b.routeM).toBeCloseTo(routeLengthM(x.flights[i].waypoints), 0),
      )
      const soma = blocks.reduce((s, b) => s + b.routeM, 0)
      expect(soma).toBeCloseTo(x.m.planOk.stats.pathLengthM, 0)
      expect(blocks.every((b) => b.routeM > b.lengthM)).toBe(true)
    })

  test('sem voos não há nada a medir', () => {
    expect(withRouteLengths(null, null)).toBeNull()
  })

  test('o dia leva a distância do voo, e o relatório também a das linhas', () => {
    const props = reportProps(mission({ zones }))
    const [b] = props.blocks
    const [f] = dayFlights(props.baseSheets, props.baseLayout, props.blocks)
    expect(f.routeM).toBe(props.blocks.find((x) => x.id === f.blockId).routeM)
    const texto = reportText(props)
    const km = (m) => (m / 1000).toFixed(2)
    expect(texto).toContain(`${km(b.routeM)} km ${km(b.lengthM)} km de linhas`)
    expect(texto).toContain(`${km(props.stats.pathLengthM)} km`)
  })
})

describe('o que se mostra é o que se escreve', () => {
  test('o disparo por distância corta à décima, como no ficheiro', () => {
    expect(triggerParamValue(5.49)).toBe(5.4)
    expect(triggerText('distance', { intervalM: 5.49 })).toBe('5.4 m')
    expect(triggerText('waypoint', { intervalM: 5.49 })).toBe('5.5 m')
    expect(triggerText('time', { intervalM: 5.49, speed: 5 })).toBe('1.0 s')
    expect(triggerText('time', { intervalM: 5.49, speed: 5, seconds: 2 })).toBe('2.0 s')
    expect(triggerText('time', { intervalM: 5.49 })).toBe('—')
    expect(triggerText('distance', { intervalM: null })).toBe('—')
  })

  test('o relatório da fotografia dá o disparo do ficheiro e explica a soma das áreas', () => {
    const x = mission({ mag: false, tf: false, mode: 'lines' })
    const texto = reportText(reportProps(x))
    // a velocidade baixou para a câmara acompanhar, e é a que o relatório diz (photoPace.js)
    expect(x.m.pace.limited).toBe(false)
    expect(x.m.speed).toBeLessThan(10)
    expect(texto).toContain(`${x.m.speed.toFixed(1)} m/s`)
    expect(texto).not.toContain('10.0 m/s')
    expect(texto).toContain(`a cada ${x.m.pace.stepM.toFixed(1)} m`)
    expect(texto).not.toContain('limite da câmara')
    // com o intervalo da câmara por conhecer, a escrita, e o que ela dá
    const y = mission({
      mag: false,
      tf: false,
      drone: { aircraftId: 'M300RTK', payloadId: 'CUSTOM' },
      params: { frontOverlap: 90 },
    })
    const dela = reportText(reportProps(y))
    expect(y.m.pace.limited).toBe(true)
    expect(dela).toContain(`a cada ${y.m.pace.stepM.toFixed(1)} m (limite da câmara)`)
    expect(dela).toMatch(/\(frontal pedida \d+ %; limite da câmara\)/)
    const soma = x.m.blocks.reduce((s, b) => s + b.areaHa, 0).toFixed(2)
    expect(soma).not.toBe(x.m.planOk.stats.areaHa.toFixed(2))
    expect(texto).toContain(`soma ${soma} ha e não os ${x.m.planOk.stats.areaHa.toFixed(2)} ha`)
  })
})
