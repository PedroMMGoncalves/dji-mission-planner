/**
 * Um relevo cujo `elevationAt` lança: os hooks chamam-no ao desenhar, e uma
 * excepção aí desmontava a aplicação. Passa a valer como falta de relevo, que
 * o preflight já bloqueia.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { useAreaMission } from '../../src/hooks/useAreaMission.js'
import { useTerrain } from '../../src/hooks/useTerrain.js'
import { terrainHolesAlong } from '../../src/mission/clearance.js'
import { abrirSessao } from '../lib/sessao.mjs'

const RING = [
  [-8.42, 38.04],
  [-8.415, 38.04],
  [-8.415, 38.044],
  [-8.42, 38.044],
]
const BBOX = [-8.5, 38, -8.3, 38.1]

/** O relevo e a missão ligados como em App.jsx: o que useTerrain dá é o que a missão lê. */
function useRelevo({ hw, areaParams, geom, basesState }) {
  const terrainState = useTerrain({ geom, ringValid: geom.validation.valid })
  const area = useAreaMission({
    geom,
    basesState,
    hw,
    areaParams,
    terrainState,
    missionName: 'sessao',
    runExport: async () => true,
  })
  return { terrainState, area }
}

let s
beforeEach(async () => {
  s = await abrirSessao({ useExtra: useRelevo })
})
afterEach(() => s.fechar())

/** Abre uma área com uma base sobre este relevo (que a cobre: nada se descarrega). */
async function abrirCom(elevationAt) {
  const data = { bbox: BBOX, resolutionM: 30, elevationAt }
  await s.act(() => s.extra.terrainState.setTerrain({ status: 'ready', data, error: null }))
  await s.abrir({
    app: 'dji-mission-planner',
    version: 2,
    drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
    ring: RING,
    params: { altitude: 80, angle: 0 },
    split: { mode: 'tiles', tileSize: 200 },
    bases: [{ id: 'a', label: 'A', point: [-8.418, 38.042] }],
  })
  expect(s.extra.area.planOk.waypoints.length).toBeGreaterThan(2)
  expect(s.basesState.bases).toHaveLength(1)
}

describe('elevationAt que lança', () => {
  test('em todos os pontos: a base fica sem relevo e a rota sem cota de referência', async () => {
    await abrirCom(() => {
      throw new Error('relevo estragado')
    })
    const { area, terrainState } = s.extra
    expect(area.zones).toEqual({ a: { error: 'no-terrain' } })
    expect(area.reference?.elev ?? null).toBeNull()
    // os buracos do relevo, que o preflight bloqueia: a rota toda
    const { elevationAt } = terrainState.terrain.data
    expect(terrainHolesAlong(area.planOk.waypoints, { elevationAt })).toMatchObject({ samples: 0 })
  })

  test('só numa parte: o resto do relevo continua a servir', async () => {
    await abrirCom((lon) => {
      if (lon > -8.416) throw new Error('relevo estragado')
      return 120
    })
    const { area, terrainState } = s.extra
    expect(area.zones.a.refElev).toBe(120)
    const { elevationAt } = terrainState.terrain.data
    const holes = terrainHolesAlong(area.planOk.waypoints, { elevationAt })
    expect(holes.samples).toBeGreaterThan(0)
    expect(holes.noData).toBeGreaterThan(0)
  })
})
