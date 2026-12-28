/**
 * Os retornos pedidos na L3 ficam guardados: uma taxa de impulsos que não os dá baixa os que
 * se voam, e eles voltam quando a taxa os permite outra vez.
 */
import { describe, expect, test } from 'vitest'
import { PAYLOADS, keptAcquisition, lidarAcquisition } from '../../src/data/drones.js'
import { normalizeProject } from '../../src/mission/project.js'

const l3 = PAYLOADS.L3
/** Muda a aquisição como o painel (useHardware) e devolve o guardado e o que se voa. */
const muda = (guardado, patch) => {
  const kept = { ...guardado, ...keptAcquisition(l3, { ...guardado, ...patch }) }
  return { kept, voa: lidarAcquisition(l3, kept) }
}

describe('retornos pedidos', () => {
  test('sobem a taxa e descem: ficam como estavam, também na omissão', () => {
    for (const inicio of [{}, { returns: 16 }, { returns: 8 }]) {
      const antes = lidarAcquisition(l3, inicio)
      const alta = muda(inicio, { rateKhz: 2000 })
      expect(alta.voa.returns).toBe(4)
      const volta = muda(alta.kept, { rateKhz: antes.rateKhz })
      expect(volta.voa).toEqual(antes)
    }
  })
  test('os retornos escolhidos à taxa alta passam a ser os pedidos', () => {
    const alta = muda({ returns: 16 }, { rateKhz: 1000 })
    expect(alta.voa.returns).toBe(8)
    const escolhido = muda(alta.kept, { returns: 4 })
    expect(muda(escolhido.kept, { rateKhz: 350 }).voa.returns).toBe(4)
  })
  test('um número que o sensor não tem não se guarda', () => {
    expect(keptAcquisition(l3, { returns: 7 }).returns).toBe(4)
    expect(keptAcquisition(PAYLOADS.MAPPER_PLUS, {})).toBeNull()
  })
  test('um projecto guarda-os e lê-os sem os dar por corrigidos', () => {
    const tuning = { L3: { rateKhz: 2000, returns: 16 } }
    const n = normalizeProject({
      version: 2,
      drone: { aircraftId: 'M400', payloadId: 'L3' },
      payloadTuning: tuning,
    })
    expect(n.payloadTuning).toEqual(tuning)
    expect(n.correctedValues ?? []).toEqual([])
    expect(lidarAcquisition(l3, n.payloadTuning.L3).returns).toBe(4)
  })
})
