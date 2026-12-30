/**
 * O aviso da zona de descolagem reduzida diz o que fazer, e o botão «Usar {r} m» fá-lo: o
 * raio pedido passa a ser o que o relevo deixa, e o aviso desaparece.
 */
import { describe, expect, test } from 'vitest'
import DICT from '../../src/i18n/dict.preflight.js'
import { usePreflightActions } from '../../src/hooks/usePreflightActions.js'
import { computeZones, layoutBlocks } from '../../src/mission/baseLayout.js'
import { withZoneRadii } from '../../src/mission/bases.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lat0 = 37.95
const em = (x, y) => [-8 + x / metersPerDegLon(lat0), lat0 + y / M_PER_DEG_LAT]
// encosta uniforme de cerca de 10°
const elevationAt = (lon) => 500 + (lon + 8) * metersPerDegLon(lat0) * 0.18
const waypoints = [em(0, 0), em(400, 0), em(400, 60), em(0, 60)]
const blocks = [
  { id: 1, timeS: 200, waypoints },
  { id: 2, timeS: 200, waypoints: waypoints.map(([x, y]) => [x + 0.02, y]) },
]
const bases = [
  { id: 'a', label: 'A', point: em(0, 0), radiusM: null },
  { id: 'b', label: 'B', point: em(1800, 0), radiusM: null },
]
const zonas = (list) => {
  const zones = computeZones(list, { elevationAt, radiusM: 100, maxReliefM: 10 })
  const baseLayout = layoutBlocks({ blocks, bases: list, zones, vlosM: 2000, elevationAt })
  return preflightArea({
    plan: { waypoints: blocks.flatMap((b) => b.waypoints) },
    blocks,
    basePoint: bases[0].point,
    speed: 10,
    batteryMin: 40,
    baseLayout,
    vlosM: 2000,
  }).filter((i) => i.code.startsWith('base-zone'))
}
const t = (key, vars = {}) => (DICT[key]?.pt ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')

describe('«Usar o raio» da zona reduzida', () => {
  let list = bases
  const actionFor = usePreflightActions({
    t,
    missionMode: 'area',
    terrainState: { terrain: {} },
    geom: {},
    lidar: {},
    slack: () => null,
    links: {},
    spacing: {},
    proposal: {},
    applyZoneRadii: (zones) => (list = withZoneRadii(list, zones)),
    openPlace() {},
  })

  test('uma base: «Usar {r} m», e a ligação para as bases', () => {
    list = bases
    const itens = zonas(list)
    expect(itens.map((i) => i.code)).toEqual(['base-zone-drop', 'base-zone-drop'])
    const { r } = itens[0].params
    const [usar, ligacao] = actionFor(itens[0])
    expect(usar.label).toBe(`Usar ${r} m`)
    expect(ligacao.link).toBe(true)
    usar.onClick()
    expect(list.map((b) => b.radiusM)).toEqual([r, null])
    expect(zonas(list).map((i) => i.params.base)).toEqual(['B'])
  })

  test('várias, na tabela: um botão para todas', () => {
    list = bases
    const itens = zonas(list)
    const [usar] = actionFor(itens[0], itens)
    expect(usar.label).toBe('Usar o raio reduzido nas 2 bases')
    usar.onClick()
    expect(zonas(list)).toEqual([])
  })
})
