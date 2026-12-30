/**
 * O aviso do tecto do sensor (`agl-cap`) traz a altura que o tira, verificada com o plano: com o
 * relevo, baixar os metros que sobram não chega sempre.
 */
import { describe, expect, test } from 'vitest'
import { PAYLOADS, aglCapWarning } from '../../src/data/drones.js'
import { heightUnderCap } from '../../src/mission/heightUnderCap.js'
import { checkStepM, routeClearance } from '../../src/mission/clearance.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { preflightActionsFor } from '../../src/mission/preflightActions.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lat0 = 38
const em = (x, y) => [-8 + x / metersPerDegLon(lat0), lat0 + y / M_PER_DEG_LAT]
// colinas de ±40 m com 500 m de comprimento de onda
const terrain = {
  elevationAt: (lon, lat) =>
    300 +
    40 * Math.sin(((lon + 8) * metersPerDegLon(lat0) * 2 * Math.PI) / 500) +
    15 * Math.sin(((lat - lat0) * M_PER_DEG_LAT * 2 * Math.PI) / 300),
  resolutionM: 10,
}
const payload = PAYLOADS.MAPPER_PLUS
const projecto = (altitude, tolerance = 5) => ({
  drone: { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' },
  ring: [em(0, 0), em(700, 0), em(700, 500), em(0, 500)],
  bases: [{ id: 'a', label: 'A', point: em(-30, -30), radiusM: null }],
  params: { altitude, sideOverlap: 50, speed: 8, angle: 90 },
  terrainFollow: { enabled: true, tolerance, simplify: true },
})
const ctx = { zoneRadiusM: 30, vlosM: 1000, zones: null, terrain }
/** O aviso medido na rota que se voa a esta altura. */
const aviso = (altitude, tolerance = 5) => {
  const m = planMissionFromProject(projecto(altitude, tolerance), ctx)
  const tops = (m.terrainResult.blocks3 ?? [m.terrainResult]).map(
    (f) =>
      routeClearance(f.waypoints, {
        elevationAt: terrain.elevationAt,
        refElev: f.refElev ?? m.terrainResult.refElev,
        stepM: checkStepM(terrain.resolutionM),
        maxSamples: 200000,
      }).maxM,
  )
  return aglCapWarning(payload, altitude, {
    terrainFollowActive: true,
    toleranceM: tolerance,
    routeMaxAglM: Math.max(...tops),
  })
}

describe('a altura que respeita o tecto do sensor', () => {
  test('com o relevo, a altura proposta tira o aviso', () => {
    const warning = aviso(110)
    expect(warning).toBeTruthy()
    const h = heightUnderCap(projecto(110), ctx, { warning, payload })
    expect(h).toBeLessThan(110)
    expect(h).toBeGreaterThan(60)
    expect(aviso(h)).toBeNull()
  })
  test('sem relevo, baixa-se o que sobra', () => {
    const warning = { cap: 100, worstAgl: 112.4 }
    expect(heightUnderCap(projecto(110), { ...ctx, terrain: null }, { warning, payload })).toBe(97)
  })
  test('sem altura que sirva, não há proposta', () => {
    const warning = { cap: 100, worstAgl: 212 }
    expect(
      heightUnderCap(projecto(110), { ...ctx, terrain: null }, { warning, payload }),
    ).toBeNull()
  })
  test('o aviso traz o botão só quando a altura existe', () => {
    const item = { level: 'warn', code: 'agl-cap', params: { cap: 100, worst: 106 } }
    const usar = (canUseHeight) =>
      preflightActionsFor(item, { missionMode: 'area', canUseHeight }).map((a) => a.do)
    expect(usar(true)).toContain('use-height')
    expect(usar(false)).not.toContain('use-height')
  })
})
