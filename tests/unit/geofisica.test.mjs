/**
 * Modo «Geofísica» (#135): os sensores geofísicos voam-se só nele, e os
 * outros só nos restantes modos. A entrada do menu escolhe um sensor do
 * tipo do modo, e a troca de aeronave mantém o tipo.
 *
 * O que NÃO se verifica aqui: o menu e os painéis (tests/e2e/run.mjs).
 */
import { describe, expect, test } from 'vitest'
import {
  AIRCRAFT,
  PAYLOADS,
  aircraftOfKind,
  droneForAircraft,
  droneOfKind,
  isGeophysical,
  payloadsOfKind,
} from '../../src/data/drones.js'

describe('tipo do sensor', () => {
  test('o magnetómetro é geofísico; câmaras e LiDAR não', () => {
    expect(isGeophysical(PAYLOADS.R3)).toBe(true)
    for (const id of ['P1', 'L3', 'MAPPER_PLUS', 'M3E_WIDE'])
      expect(isGeophysical(PAYLOADS[id])).toBe(false)
    expect(isGeophysical(null)).toBe(false)
  })

  test('as listas de cada modo', () => {
    expect(payloadsOfKind(AIRCRAFT.M300RTK, true)).toEqual(['R3'])
    expect(payloadsOfKind(AIRCRAFT.M300RTK, false)).not.toContain('R3')
    expect(payloadsOfKind(AIRCRAFT.M3E, true)).toEqual([])
    const geo = aircraftOfKind(true).map((a) => a.id)
    expect(geo).toEqual(expect.arrayContaining(['M300RTK', 'M400']))
    expect(geo).not.toContain('M3E')
    expect(aircraftOfKind(false).length).toBe(Object.keys(AIRCRAFT).length)
  })
})

describe('a escolha do modo', () => {
  test('já do tipo pedido: fica a mesma', () => {
    const d = { aircraftId: 'M300RTK', payloadId: 'R3' }
    expect(droneOfKind(d, true)).toBe(d)
  })

  test('para a Geofísica: o R3 na mesma aeronave, ou noutra que o monte', () => {
    expect(droneOfKind({ aircraftId: 'M400', payloadId: 'L3' }, true)).toMatchObject({
      aircraftId: 'M400',
      payloadId: 'R3',
    })
    // o Mavic 3E não monta sensores geofísicos
    const d = droneOfKind({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' }, true)
    expect(isGeophysical(PAYLOADS[d.payloadId])).toBe(true)
    expect(AIRCRAFT[d.aircraftId].payloads).toContain(d.payloadId)
  })

  test('de volta: o último payload que não era geofísico, se a aeronave o monta', () => {
    const d = { aircraftId: 'M400', payloadId: 'R3' }
    expect(droneOfKind(d, false, 'L3')).toMatchObject({ aircraftId: 'M400', payloadId: 'L3' })
    expect(droneOfKind(d, false, 'MAPPER_PLUS').payloadId).toBe(
      payloadsOfKind(AIRCRAFT.M400, false)[0],
    )
  })

  test('para a Geofísica com o lembrado noutra aeronave: vai para essa', () => {
    const d = droneOfKind({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' }, true, 'R3')
    expect(d.payloadId).toBe('R3')
  })

  test('trocar de aeronave mantém o tipo do sensor', () => {
    expect(droneForAircraft({ aircraftId: 'M300RTK', payloadId: 'R3' }, 'M400').payloadId).toBe(
      'R3',
    )
    const back = droneForAircraft({ aircraftId: 'M400', payloadId: 'L3' }, 'M300RTK')
    expect(isGeophysical(PAYLOADS[back.payloadId])).toBe(false)
  })
})
