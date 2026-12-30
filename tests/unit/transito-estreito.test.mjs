// #190: o trânsito base <-> rota amostrava-se a 20 m, e um obstáculo de
// 10 m de largura num relevo importado fino passava entre duas amostras.
// O hook verdadeiro corre aqui, porque era ele que não passava o passo.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { useRouteChecks } from '../../src/hooks/useRouteChecks.js'

const LAT = 39
const mLon = 111320 * Math.cos((LAT * Math.PI) / 180)
const em = (x, y, z) => [-8 + x / mLon, LAT + y / 110574, z]
const base = em(0, 0).slice(0, 2)

/** Um obstáculo de `widthM` por 80 m, a começar em `x0`, entre a base e a rota. */
function checksWith(x0, widthM, resolutionM) {
  const elevationAt = (lon) => {
    const x = (lon + 8) * mLon
    return x >= x0 && x <= x0 + widthM ? 180 : 100
  }
  let out = null
  function Probe() {
    out = useRouteChecks({
      basesState: { bases: [{ id: 'a', label: 'A', point: base }] },
      areaParams: { params: { altitude: 60 } },
      terrainState: { terrain: { status: 'ready', data: { elevationAt, resolutionM } } },
      area: { blocks: null, terrainResult: null, baseLayout: null, blockRefs: null },
      ops: { areaBasePoint: base, perBlockBases: false },
      routeView: {
        view3d: { waypoints: [em(600, 0, 60), em(900, 0, 60)], refElev: 100, breaks: null },
      },
      missionMode: 'area',
      corridorBase: null,
      circularBase: null,
      corridorOnTerrain: {},
      corridor: { corridorFlight: {} },
      circular: { circularFlight: {} },
      ...{ face: {}, orbit: {} },
      safety: { rthHeightM: 60, takeOffSecurityHeightM: 60 },
    })
    return null
  }
  renderToString(createElement(Probe))
  return out
}

describe('obstáculo estreito entre a base e a rota', () => {
  test('visto na ida e volta e no regresso a meio do voo, em qualquer posição', () => {
    for (let x0 = 200; x0 < 230; x0 += 1) {
      const r = checksWith(x0, 10, 2)
      expect(r.transitClearanceInfo.minM).toBeCloseTo(-20, 5)
      expect(r.returnClearanceInfo.minM).toBeCloseTo(-20, 5)
    }
  })

  test('com relevo de 2 m, a ida e volta vê um obstáculo de 2 m', () => {
    for (let x0 = 200; x0 < 205; x0 += 0.5)
      expect(checksWith(x0, 2, 2).transitClearanceInfo.minM).toBeCloseTo(-20, 5)
  })
})
