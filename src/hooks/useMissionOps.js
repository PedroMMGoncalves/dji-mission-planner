/**
 * As contas da operação, por separador: a base de referência de cada rota
 * única e a sua distância, o trânsito e o alcance visual de cada rota e de
 * cada voo do corredor (do pior ponto da zona da base), os voos contra os
 * conjuntos de baterias, os números do painel de métricas e o resumo do
 * projecto quando coexistem vários planos.
 */
import { useCallback, useMemo } from 'react'
import { sensorCaps } from '../data/sensorTypes.js'
import { flightsInOrder, splitIntoDays } from '../mission/batteryPlan.js'
import { flightsVsSets } from '../mission/equipment.js'
import { inspectSight } from '../mission/inspectSight.js'
import { nearestBase } from '../mission/bases.js'
import { batteriesFor, opsSummary } from '../mission/opsSummary.js'
import { routeOpsOf } from '../mission/routeOps.js'
import { timeModelFor } from '../mission/magnetometer.js'
import { aggregatePlans, distanceToArea, selfTransitM } from '../utils/geo.js'
import { orbitLevelTimes, orbitLevelsToBlocks } from '../utils/orbit.js'

export function useMissionOps({
  hw,
  basesState,
  areaParams,
  corridor,
  orbit,
  face,
  geom,
  corridorOnTerrain,
  area,
  circular,
  corridorBase,
  circularBase,
  // a base de descolagem escolhida na face e na órbita; null: descola-se no chão do alvo
  faceBase = null,
  orbitBase = null,
  // os pontos de inspecção, que se exportam num ficheiro seu
  inspectPoints = null,
  missionMode,
  // de que base sai cada voo (src/mission/takeoffBases.js)
  takeoffs = [],
}) {
  const { drone, equipment, missionBatteryType, batteryMin } = hw
  const { bases } = basesState
  const { speed, params: areaP } = areaParams
  // modelo de tempo medido (magnetómetro): tempo fixo de descolagem e
  // aterragem, que gasta bateria, e tempo no chão, que não gasta (#94)
  const { overheadS: fixedS, groundS } = useMemo(
    () => timeModelFor(areaP ?? {}, hw.sensor?.type),
    [areaP, hw.sensor?.type],
  )
  const measured = sensorCaps(hw.sensor?.type).lineSurvey
  const { corridorSpeed } = corridor
  const { orbitPlan, orbitSpeed } = orbit
  const { facePlan } = face
  const faceSpeed = face.faceConfig.speedMS
  const { ring, split } = geom
  const { corridorRoute: corridorPlan } = corridorOnTerrain
  const { planOk, blocks, zones, baseLayout, refBase, terrainResult } = area
  const { circularSpeed, circularPlan, circularBlocks } = circular
  // Base de referência da área numa rota única (a mais próxima dela) e a
  // sua distância; com blocos, cada bloco tem a sua (baseLayout)
  const areaBasePoint = refBase?.point ?? null
  const perBlockBases = Boolean(baseLayout?.hasBases && blocks?.length)
  const areaBaseDistance = useMemo(
    () => (areaBasePoint && ring ? distanceToArea(areaBasePoint, ring) : null),
    [areaBasePoint, ring],
  )
  // Trânsito e alcance visual das rotas únicas, do pior ponto da zona da base (routeOps.js)
  const routeOpsFor = useCallback(
    (base, waypoints, v, transit = null) =>
      routeOpsOf(base, waypoints, v, { zones, radiusM: equipment.zoneRadiusM, transit }),
    [zones, equipment.zoneRadiusM],
  )
  const areaRouteOps = useMemo(
    () =>
      perBlockBases || !planOk
        ? null
        : // a rota que se exporta, com o contorno das zonas (#264)
          // e do trânsito (#279)
          routeOpsFor(
            refBase,
            terrainResult?.waypoints ?? planOk.waypoints,
            speed,
            terrainResult?.transit,
          ),
    [perBlockBases, routeOpsFor, refBase, planOk, terrainResult, speed],
  )
  // Corredor partido em voos: cada voo com a base mais próxima do seu troço
  // (src/mission/corridorFlights.js), o seu tempo e o seu trânsito
  const corridorFlightOps = useMemo(() => {
    const flights = corridorPlan && !corridorPlan.error ? corridorPlan.flights : null
    if (!flights?.length) return null
    return flights.map((f) => ({
      label: f.label,
      timeS: f.route?.stats?.flightTimeS ?? 0,
      ops: routeOpsFor(f.base, f.route?.waypoints, corridorSpeed),
    }))
  }, [routeOpsFor, corridorPlan, corridorSpeed])
  const corridorRouteOps = useMemo(() => {
    if (!corridorFlightOps)
      return routeOpsFor(
        corridorBase,
        corridorPlan && !corridorPlan.error ? corridorPlan.waypoints : null,
        corridorSpeed,
      )
    // vários voos, cada um medido da sua base (a rota junta, da base mais
    // próxima do corredor, dava trânsitos e um alcance que nenhum voo tem):
    // o pior de cada medida, e o voo mais longo com o seu próprio trânsito
    const ok = corridorFlightOps.map((f) => f.ops).filter(Boolean)
    if (ok.length === 0) return null
    return {
      transitM: Math.max(...ok.map((o) => o.transitM)),
      transitS: Math.max(...ok.map((o) => o.transitS)),
      vlosWorstM: Math.max(...ok.map((o) => o.vlosWorstM)),
      worstFlightS: Math.max(...corridorFlightOps.map((f) => f.timeS + (f.ops?.transitS ?? 0))),
    }
  }, [corridorFlightOps, routeOpsFor, corridorBase, corridorPlan, corridorSpeed])
  // Circular partido em blocos: um voo por ficheiro, com o seu tempo e o trânsito da base ao
  // seu 1.º ponto, como o relatório e a ficha de campo
  const circularFlights = useMemo(
    () =>
      circularBlocks?.length > 1
        ? circularBlocks.map((b, i) => ({
            id: i + 1,
            timeS: b.timeS,
            transitS:
              routeOpsFor(circularBase, b.waypoints, circularSpeed)?.transitS ?? b.transitS ?? 0,
          }))
        : null,
    [circularBlocks, routeOpsFor, circularBase, circularSpeed],
  )
  const circularRouteOps = useMemo(() => {
    const ops = routeOpsFor(
      circularBase,
      circularPlan && !circularPlan.error ? circularPlan.waypoints : null,
      circularSpeed,
    )
    return ops && circularFlights
      ? { ...ops, worstFlightS: Math.max(...circularFlights.map((f) => f.timeS + f.transitS)) }
      : ops
  }, [routeOpsFor, circularBase, circularPlan, circularSpeed, circularFlights])
  // e os números são a soma dos ficheiros: a rota inteira contava as ligações entre blocos, que
  // ninguém voa, e dava mais «tempo na missão» do que o total com o trânsito
  const circularStats = useMemo(() => {
    const s = circularPlan && !circularPlan.error ? (circularPlan.stats ?? null) : null
    if (!s || !circularFlights) return s
    const sum = (k) => circularBlocks.reduce((n, b) => n + (b[k] ?? 0), 0)
    return { ...s, flightTimeS: sum('timeS'), pathLengthM: sum('lengthM') }
  }, [circularPlan, circularFlights, circularBlocks])
  const circularBaseDistance = useMemo(
    () => (circularBase && ring ? distanceToArea(circularBase.point, ring) : null),
    [circularBase, ring],
  )

  // Face e órbita com a base de descolagem escolhida: a ida e a volta, como nos outros
  // modos. Sem ela não se sabe de onde se vem, e conta só a rota
  const faceRouteOps = useMemo(
    () => routeOpsFor(faceBase, facePlan && !facePlan.error ? facePlan.waypoints : null, faceSpeed),
    [routeOpsFor, faceBase, facePlan, faceSpeed],
  )
  const orbitRouteOps = useMemo(() => {
    const plan = orbitPlan && !orbitPlan.error ? orbitPlan : null
    const ops = routeOpsFor(orbitBase, plan?.waypoints, orbitSpeed)
    if (!ops) return null
    // um KMZ por nível: cada ficheiro é um voo, com a sua ida e a sua volta
    if (plan.stats.capture === 'video' || plan.perLevel.length < 2)
      return { ...ops, worstLevel: null }
    const times = orbitLevelTimes(plan, orbitSpeed)
    const worstLevel = orbitLevelsToBlocks(plan)
      .map((b, i) => ({
        level: b.id,
        timeS: times[i].timeS + routeOpsFor(orbitBase, b.waypoints, orbitSpeed).transitS,
      }))
      .reduce((m, l) => (l.timeS > m.timeS ? l : m))
    return { ...ops, worstLevel }
  }, [routeOpsFor, orbitBase, orbitPlan, orbitSpeed])

  // com bases marcadas e nenhuma escolhida, o alcance visual mede-se da mais próxima da rota,
  // como o das zonas e o dos pontos de inspecção; os tempos continuam sem a ida e a volta
  const nearestSight = useCallback(
    (/** @type {any} */ chosen, /** @type {any} */ plan) => {
      const route = !chosen && plan && !plan.error ? plan.waypoints : null
      const base = route ? nearestBase(bases, route) : null
      const worstM = routeOpsFor(base, route, 0)?.vlosWorstM
      return worstM == null ? null : { base: base?.label ?? '', worstM }
    },
    [bases, routeOpsFor],
  )
  const faceNearestSight = useMemo(
    () => nearestSight(faceBase, facePlan),
    [nearestSight, faceBase, facePlan],
  )
  const orbitNearestSight = useMemo(
    () => nearestSight(orbitBase, orbitPlan),
    [nearestSight, orbitBase, orbitPlan],
  )

  // o alcance visual dos pontos de inspecção, da base mais próxima deles
  const inspectVlos = useMemo(() => {
    const route = (inspectPoints ?? []).map((p) => p.point)
    const base = nearestBase(bases, route)
    return inspectSight(route, {
      base,
      worstM: routeOpsFor(base, route, 0)?.vlosWorstM ?? null,
      vlosM: hw.vlosM,
      zoneRadiusM: hw.zoneConfig?.radiusM ?? equipment.zoneRadiusM,
    })
  }, [inspectPoints, bases, routeOpsFor, hw.vlosM, hw.zoneConfig, equipment.zoneRadiusM])

  // voos contra os conjuntos de baterias que a equipa tem — o aviso só
  // aparece com a contagem conhecida
  const setsCheck = blocks?.length
    ? flightsVsSets(equipment, drone.aircraftId, missionBatteryType.id, blocks.length)
    : null
  // os voos da área pelos dias, com os conjuntos e os recarregados por dia
  // conhecidos (#177); o mesmo no painel do dia e no relatório
  const capacity = setsCheck?.capacity ?? null
  const byBlock = baseLayout?.byBlock ?? null
  const days = useMemo(
    () => splitIntoDays(flightsInOrder(blocks, byBlock), capacity),
    [blocks, byBlock, capacity],
  )
  const circularSetsCheck =
    circularBlocks?.length > 1
      ? flightsVsSets(equipment, drone.aircraftId, missionBatteryType.id, circularBlocks.length)
      : null

  // Painel de estatísticas: os números do separador aberto (antes o
  // corredor, a fachada e a órbita mostravam os da área) e o resumo
  // operacional — voos, bases, baterias, voo mais longo e tempo total
  const modeStats = useMemo(() => {
    const ok = (p) => (p && !p.error ? (p.stats ?? null) : null)
    if (missionMode === 'circular') return circularStats
    if (missionMode === 'corridor') return ok(corridorPlan)
    if (missionMode === 'face') return ok(facePlan)
    if (missionMode === 'orbit') return ok(orbitPlan)
    return planOk?.stats ?? null
  }, [missionMode, circularStats, corridorPlan, facePlan, orbitPlan, planOk])
  // o trânsito da área numa só rota: da base ou, sem ela, com o magnetómetro,
  // do centro do voo
  const singleAreaTransitS = useMemo(
    () =>
      areaRouteOps?.transitS ??
      (measured && !areaBaseDistance && speed > 0
        ? selfTransitM(planOk?.lines ?? []) / speed
        : areaBaseDistance > 0 && speed > 0
          ? (2 * areaBaseDistance) / speed
          : 0),
    [areaRouteOps, measured, areaBaseDistance, speed, planOk],
  )
  // as bases de onde se descola, e não as marcadas; com várias marcadas e um voo só, qual
  const from = useMemo(
    () => ({
      bases: new Set(takeoffs.map((f) => f.baseId)).size,
      base: bases.length > 1 && takeoffs.length === 1 ? takeoffs[0].baseLabel : null,
    }),
    [takeoffs, bases.length],
  )
  const statsOps = useMemo(() => {
    const transit = (d, v) => (d > 0 && v > 0 ? (2 * d) / v : 0)
    const flightsOf = (n) =>
      flightsVsSets(equipment, drone.aircraftId, missionBatteryType.id, Math.max(1, n))
    // uma rota única acima do tempo útil são vários voos (M2-G6: contava
    // sempre 1 contra os conjuntos)
    const singleFlights = (timeS, transitS) => batteriesFor([{ timeS, transitS }], batteryMin)
    if (missionMode === 'area') {
      const n = blocks?.length ?? 0
      const transitS = singleAreaTransitS
      // o tempo fixo gasta bateria também na contagem de voos (#144)
      const nFlights = n || singleFlights(planOk?.stats?.flightTimeS, transitS + fixedS)
      return opsSummary({
        blocks: n ? blocks : null,
        byBlock: baseLayout?.byBlock ?? null,
        singleTimeS: planOk?.stats?.flightTimeS ?? null,
        singleTransitS: transitS,
        singleOverheadS: fixedS,
        groundS,
        usefulMin: batteryMin,
        ...from,
        sets: flightsOf(nFlights),
      })
    }
    if (missionMode === 'circular') {
      const transitS = circularRouteOps?.transitS ?? transit(circularBaseDistance, circularSpeed)
      const flights = circularFlights
      return opsSummary({
        blocks: flights,
        singleTimeS: modeStats?.flightTimeS ?? null,
        singleTransitS: transitS,
        usefulMin: batteryMin,
        ...from,
        sets: flightsOf(
          flights
            ? batteriesFor(flights, batteryMin)
            : singleFlights(modeStats?.flightTimeS, transitS),
        ),
      })
    }
    if (missionMode === 'corridor' && corridorFlightOps) {
      // partido em voos: cada voo com o seu trânsito, contra o tempo útil
      const flights = corridorFlightOps.map((f, i) => ({
        id: i + 1,
        timeS: f.timeS,
        transitS: f.ops?.transitS ?? 0,
      }))
      return opsSummary({
        blocks: flights,
        byBlock: Object.fromEntries(
          corridorFlightOps.map((f, i) => [i + 1, { flightLabel: f.label }]),
        ),
        usefulMin: batteryMin,
        ...from,
        sets: flightsOf(batteriesFor(flights, batteryMin)),
      })
    }
    const own = { corridor: corridorRouteOps, face: faceRouteOps, orbit: orbitRouteOps }
    const transitS = own[missionMode]?.transitS ?? 0
    const summary = opsSummary({
      singleTimeS: modeStats?.flightTimeS ?? null,
      singleTransitS: transitS,
      usefulMin: batteryMin,
      ...from,
      sets: flightsOf(singleFlights(modeStats?.flightTimeS, transitS)),
    })
    // o nível mais longo, para a exportação de um KMZ por nível
    return summary && missionMode === 'orbit'
      ? { ...summary, perLevel: orbitRouteOps?.worstLevel ?? null }
      : summary
  }, [
    missionMode,
    blocks,
    baseLayout,
    planOk,
    corridorRouteOps,
    corridorFlightOps,
    circularRouteOps,
    faceRouteOps,
    orbitRouteOps,
    fixedS,
    groundS,
    batteryMin,
    from,
    circularFlights,
    modeStats,
    circularBaseDistance,
    circularSpeed,
    equipment,
    drone.aircraftId,
    missionBatteryType.id,
    singleAreaTransitS,
  ])

  // E3.2: agregado do projecto quando coexistem varios planos
  const projectSummary = useMemo(
    () =>
      aggregatePlans(
        [
          // a área com os seus voos (cada bloco com o trânsito da sua base)
          // ou o trânsito da rota única; as outras rotas únicas com o seu
          // (M2-G6: as baterias eram contadas sem trânsito e sem blocos)
          planOk?.stats
            ? {
                ...planOk.stats,
                transitS: singleAreaTransitS + fixedS,
                blocks: blocks?.length
                  ? blocks.map((b) => ({
                      timeS: b.timeS,
                      transitS:
                        (baseLayout?.byBlock?.[b.id]?.transitS ??
                          b.selfTransitS ??
                          b.transitS ??
                          0) + (b.overheadS ?? 0),
                    }))
                  : null,
              }
            : null,
          facePlan && !facePlan.error
            ? { ...facePlan.stats, transitS: faceRouteOps?.transitS ?? 0 }
            : null,
          orbitPlan && !orbitPlan.error
            ? { ...orbitPlan.stats, transitS: orbitRouteOps?.transitS ?? 0 }
            : null,
          // O corredor entrou depois e ficou de fora desta lista: um projecto
          // com corredor mostrava menos planos, menos tempo e menos baterias
          // do que tem, e e daqui que sai o pack que vai para o campo.
          corridorPlan && !corridorPlan.error
            ? {
                ...corridorPlan.stats,
                transitS: corridorRouteOps?.transitS ?? 0,
                // partido em voos, uma bateria (ou mais) por voo
                blocks: corridorFlightOps
                  ? corridorFlightOps.map((f) => ({
                      timeS: f.timeS,
                      transitS: f.ops?.transitS ?? 0,
                    }))
                  : null,
              }
            : null,
          circularStats
            ? {
                ...circularStats,
                transitS: circularRouteOps?.transitS ?? 0,
                blocks: circularFlights,
              }
            : null,
        ],
        { batteryMin, reservePct: split.reservePct },
      ),
    [
      planOk,
      blocks,
      baseLayout,
      facePlan,
      orbitPlan,
      faceRouteOps,
      orbitRouteOps,
      corridorPlan,
      corridorRouteOps,
      corridorFlightOps,
      circularStats,
      circularRouteOps,
      circularFlights,
      batteryMin,
      split.reservePct,
      fixedS,
      singleAreaTransitS,
    ],
  )

  return {
    inspectVlos,
    areaBasePoint,
    perBlockBases,
    areaBaseDistance,
    areaRouteOps,
    corridorRouteOps,
    // cada voo do corredor partido com o seu trânsito (a tabela do painel)
    corridorFlightOps,
    circularRouteOps,
    circularBaseDistance,
    faceRouteOps,
    orbitRouteOps,
    faceNearestSight,
    orbitNearestSight,
    setsCheck,
    days,
    circularSetsCheck,
    modeStats,
    statsOps,
    projectSummary,
  }
}
