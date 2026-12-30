/**
 * O que as frases dos cartões dizem: um número não se separa da sua unidade, sem mudar o
 * texto; e o passo entre fotografias por waypoint é o dos pontos do plano.
 */
import { describe, expect, test } from 'vitest'
import { PAYLOADS } from '../../src/data/drones.js'
import { unitParts } from '../../src/i18n/format.js'
import { flownPhotoSteps } from '../../src/mission/photoPace.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import { rect } from '../lib/limiares.mjs'

describe('número e unidade', () => {
  const juntos = (texto) => {
    const partes = unitParts(texto)
    expect(partes.join('')).toBe(texto)
    return partes.filter((_, i) => i % 2)
  }
  test('cada unidade dos cartões, também num intervalo', () => {
    expect(
      juntos('À altura pedida, 24.6 m entre linhas (63 % lateral). Média de 521 pts/m², a 10 m/s.'),
    ).toEqual(['24.6 m', '63 %', '521 pts/m²', '10 m/s'])
    expect(juntos('150–180 m · 2.05 cm/px · 350 kHz · 12.50 ha · 5 voos de 9–12 min')).toEqual([
      '150–180 m',
      '2.05 cm/px',
      '350 kHz',
      '12.50 ha',
      '9–12 min',
    ])
  })
  test('uma palavra não é uma unidade', () => {
    expect(juntos('2 mais, 3 segundos, 5 minutos, 80/70, 4 haver')).toEqual([])
    expect(juntos('sem números')).toEqual([])
  })
})

describe('o passo entre fotografias por waypoint', () => {
  const planear = (params, split = { mode: 'none' }) =>
    planMissionFromProject(
      normalizeProject({
        version: 2,
        missionName: 'm',
        drone: { aircraftId: 'M400', payloadId: PAYLOADS.P1.id },
        ring: rect(0, 0, 500, 250),
        params: {
          angle: 90,
          overshoot: 0,
          altitude: 80,
          triggerMode: 'waypoint',
          intervalMode: 'manual',
          manualIntervalM: 200,
          ...params,
        },
        split,
        battery: { batteryId: 'x', usefulMin: 30 },
      }),
      { vlosM: 3000 },
    )
  test('500 m com 200 m pedidos: três passos iguais, e não 200 m', () => {
    const { minM, maxM } = flownPhotoSteps([planear({}).planOk])
    expect(minM).toBeCloseTo(500 / 3, 0)
    expect(maxM).toBeCloseTo(500 / 3, 0)
  })
  test('por distância, ou sem plano, não há pontos de fotografia', () => {
    expect(flownPhotoSteps([planear({ triggerMode: 'distance' }).planOk])).toBeNull()
    expect(flownPhotoSteps([null])).toBeNull()
  })
})
