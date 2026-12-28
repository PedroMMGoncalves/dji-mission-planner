/**
 * A missão do separador aberto quando não é o da Área, lida do que ele exporta
 * (src/mission/modeMission.js): a que o relatório, as fichas de campo e a checklist
 * mostram. Na Área é null: a missão é a dela (useAreaMission).
 */
import { useMemo } from 'react'
import { modeMission } from '../mission/modeMission.js'
import { modeTransit } from '../mission/modeTransit.js'
import { modeSpec } from '../mission/planSpec.js'
import { nearestBase } from '../mission/bases.js'
import { flightsVsSets } from '../mission/equipment.js'
import { batteriesFor } from '../mission/opsSummary.js'
import { returnCrosses } from '../mission/transitDetour.js'
import { corridorBufferRing } from '../utils/corridor.js'
import { computeFootprint, computeGSD } from '../utils/geo.js'
import { declaredStandIn, lensOf } from '../data/drones.js'

/** Os ficheiros de cada modo e o que eles não dizem de cada voo. */
function exportOf(mode, { corridorOnTerrain, circular, orbit, face, routeView, circularBase }) {
  if (mode === 'corridor') {
    const plan = corridorOnTerrain.corridorRoute
    const flights = plan?.flights ?? null
    return {
      out: plan && !plan.error ? corridorOnTerrain.buildExport() : null,
      flights: flights
        ? flights.map((f) => ({
            label: f.label,
            base: f.base,
            photoCount: f.plan.stats.photoCount,
            lines: f.plan.lines,
          }))
        : [
            {
              base: corridorOnTerrain.corridorBase,
              photoCount: plan?.stats?.photoCount,
              lines: plan?.lines,
            },
          ],
      stats: plan?.stats,
    }
  }
  if (mode === 'circular') {
    const out = circular.buildExport()
    return {
      out,
      flights: (out?.blocks ?? [null]).map(() => ({ base: circularBase })),
      stats: circular.circularPlan?.stats,
    }
  }
  const { plan, takeoff, config, exportParams, point } =
    mode === 'face'
      ? {
          plan: face.facePlan,
          takeoff: routeView.faceTakeoff,
          config: face.faceConfig,
          exportParams: face.exportParams,
          point: face.faceConfig.baseline?.[0],
        }
      : {
          plan: orbit.orbitPlan,
          takeoff: routeView.orbitTakeoff,
          config: orbit.orbitConfig,
          exportParams: orbit.exportParams,
          point: orbit.orbitConfig.poi,
        }
  const ok = plan && !plan.error
  return {
    out: ok ? { params: exportParams(takeoff), blocks: null } : null,
    flights: [
      {
        base: takeoff.base,
        photoCount: ok ? plan.stats.photoCount : null,
        lines: mode === 'face' && config.baseline ? [config.baseline] : null,
      },
    ],
    // (com a base escolhida e sem relevo, as alturas são as do alvo: não há ficha dela)
    target: point && takeoff.mode === 'target' ? { point, refElev: takeoff.targetElev } : null,
    stats: plan?.stats,
  }
}

export function useModeMission({
  hw,
  basesState,
  areaParams,
  corridor,
  orbit,
  face,
  geom,
  terrainState,
  corridorBase,
  circularBase,
  corridorOnTerrain,
  circular,
  baseActions,
  routeView,
  missionMode,
}) {
  const { drone, aircraft, equipment, vlosM, sensor, payload, acquisition } = hw
  const { missionBatteryType, batteryMin } = hw
  const { bases } = basesState
  const { baseRows } = baseActions
  const { noFly } = geom
  const { zoneNumbers } = geom.zones
  const tuning = hw.payloadTuning?.[drone.payloadId] ?? null
  const { params } = areaParams
  const { terrainFollow } = terrainState
  const { corridorFlight, corridorSpeed, corridorConfig } = corridor
  const { circularFlight, circularSpeed, circularConfig } = circular
  const isArea = missionMode === 'area'

  const source = useMemo(
    () =>
      isArea
        ? null
        : exportOf(missionMode, {
            corridorOnTerrain: { ...corridorOnTerrain, corridorBase },
            circular,
            orbit,
            face,
            routeView,
            circularBase,
          }),
    [
      isArea,
      missionMode,
      corridorOnTerrain,
      corridorBase,
      circular,
      orbit,
      face,
      routeView,
      circularBase,
    ],
  )

  const spec = useMemo(() => {
    if (!source?.stats || !source.out) return null
    const own = {
      corridor: {
        config: corridorConfig,
        flight: corridorFlight,
        speed: corridorSpeed,
        footprint: computeFootprint(sensor, corridorFlight.altitude),
        stats: { gsdCm: computeGSD(sensor, corridorFlight.altitude, -90), ...source.stats },
      },
      circular: { config: circularConfig, flight: circularFlight, speed: circularSpeed },
      face: { config: face.faceConfig, speed: face.faceConfig.speedMS },
      orbit: { config: orbit.orbitConfig, speed: orbit.orbitSpeed },
    }[missionMode]
    return {
      ...modeSpec({
        mode: missionMode,
        sensor,
        payload,
        acquisition,
        params,
        stats: source.stats,
        terrainFollow,
        ...own,
      }),
      declared: declaredStandIn(aircraft, payload),
    }
  }, [
    source,
    missionMode,
    corridorConfig,
    corridorFlight,
    corridorSpeed,
    circularConfig,
    circularFlight,
    circularSpeed,
    face.faceConfig,
    orbit.orbitConfig,
    orbit.orbitSpeed,
    sensor,
    payload,
    acquisition,
    params,
    terrainFollow,
    aircraft,
  ])

  const mission = useMemo(() => {
    if (!source?.out || !spec) return null
    const lens = lensOf(payload, tuning)
    const m = modeMission({
      mode: missionMode,
      ...source,
      rows: baseRows,
      vlosM,
      usefulMin: batteryMin,
      mission: {
        altura: Math.round(spec.altitudeM * 10) / 10,
        espaco: null,
        // o mesmo texto do registo da área (withFlownMission), sem a aquisição
        sensor:
          drone.payloadId === 'CUSTOM'
            ? `CUSTOM ${JSON.stringify(sensor)}`
            : lens && lens !== payload.focalLength
              ? `${drone.payloadId} ${lens} mm`
              : drone.payloadId,
      },
      setsOf: (flights) =>
        flightsVsSets(
          equipment,
          drone.aircraftId,
          missionBatteryType.id,
          Math.max(1, batteriesFor(flights, batteryMin)),
        ),
    })
    if (!m) return null
    // o trânsito destes modos vai a direito: que voos passam por uma zona a não sobrevoar
    const transits = noFly?.zones?.length
      ? m.blocks.map((b, i) => {
          const base = source.flights[i]?.base ?? nearestBase(bases, b.waypoints)
          const point = base?.point ?? null
          const r = modeTransit(noFly, [{ base: point, waypoints: b.waypoints }], vlosM)
          return {
            id: b.id,
            problem: r.crossings || r.near ? 'path' : r.unknown ? 'no-base' : null,
            way: null,
            back: null,
            returnCrosses: Boolean(point) && returnCrosses(point, b.waypoints, noFly.zones),
          }
        })
      : null
    return {
      ...m,
      spec,
      transits,
      // só as zonas a não sobrevoar contam para estes voos, e nada se corta à área
      noFly: noFly ? { ...noFly, lost: [], lostHa: 0 } : null,
      zoneNumbers,
      outline: {
        circular: { ring: geom.ring },
        corridor: { ring: corridorBufferRing(corridorConfig.centreline, corridorConfig.bufferM) },
        face: { line: face.faceConfig.baseline },
        orbit: { point: orbit.orbitConfig.poi },
      }[missionMode],
    }
  }, [
    source,
    spec,
    missionMode,
    baseRows,
    bases,
    vlosM,
    batteryMin,
    tuning,
    drone.payloadId,
    drone.aircraftId,
    payload,
    sensor,
    equipment,
    missionBatteryType.id,
    noFly,
    zoneNumbers,
    geom.ring,
    corridorConfig.centreline,
    corridorConfig.bufferM,
    face.faceConfig.baseline,
    orbit.orbitConfig.poi,
  ])
  return mission
}
