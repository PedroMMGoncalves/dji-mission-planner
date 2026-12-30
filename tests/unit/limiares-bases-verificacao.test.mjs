/**
 * SITE_FINE_TRIES na fronteira (src/mission/limits/bases.js): quantos sítios a proposta
 * verifica com a bacia fina para um voo com aviso (#269). As bacias são as verdadeiras;
 * só o veredicto dos sítios novos é trocado, para nenhum servir.
 */
import { expect, test } from 'vitest'
import { computeZones } from '../../src/mission/baseLayout.js'
import { createSightCheck } from '../../src/mission/baseSight.js'
import { createBaseProposalRun } from '../../src/mission/baseProposal.js'
import { SITE_FINE_TRIES } from '../../src/mission/limits/bases.js'
import { em, paraM, rect } from '../lib/limiares.mjs'

const asked = new Set()
const allow = { from: Infinity }
const sightCheck = (ctx) => {
  const check = createSightCheck(ctx)
  return {
    ...check,
    of: (job) => {
      if (job?.baseId !== 'site') return check.of(job)
      asked.add(job.key)
      return asked.size >= allow.from ? check.of(job) : { hidden: 1, radioOnly: 0, fail: 1 }
    },
  }
}

// uma crista em x = 200 m, entre a base e o voo
const elevationAt = (lon, lat) =>
  100 + 95 * Math.exp(-((paraM([lon, lat])[0] - 200) ** 2) / (2 * 25 ** 2))
const bases = [{ id: 'b1', label: 'A', point: em(-100, 150), radiusM: null }]
const propose = () => {
  asked.clear()
  const ring = rect(300, 0, 300, 300)
  const run = createBaseProposalRun({
    blocks: [{ id: 1, cellRing: ring, waypoints: ring }],
    bases,
    zones: computeZones(bases, { elevationAt, radiusM: 100, maxReliefM: 10 }),
    vlosM: 1000,
    altitudeM: 100,
    terrain: { elevationAt },
    sightCheck,
  })
  run.step(() => false)
  return run.result()
}

test('SITE_FINE_TRIES: ao terceiro sítio recusado, o voo fica com a base que tem', () => {
  expect(SITE_FINE_TRIES).toBe(3)
  allow.from = SITE_FINE_TRIES + 1
  const kept = propose()
  expect(kept).toMatchObject({ added: 0, stillWarned: 1 })
  expect(kept.blockBase).toEqual({})
  expect(asked.size).toBe(SITE_FINE_TRIES)
  // o terceiro ainda serve
  allow.from = SITE_FINE_TRIES
  expect(propose()).toMatchObject({ added: 1, stillWarned: 0 })
  expect(asked.size).toBe(SITE_FINE_TRIES)
})
