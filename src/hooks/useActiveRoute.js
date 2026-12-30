/**
 * A rota que sairia no KMZ do separador aberto (src/mission/activeRoute.js),
 * com a descolagem da face e da órbita numa base do projecto; dela saem a
 * vista 3D (com a cor de cada voo), as fotos no mapa e no 3D, a caixa que o
 * relevo tem de cobrir e os blocos do perfil de elevação. As verificações
 * de segurança sobre esta rota ficam no App.
 */
import { useEffect, useMemo } from 'react'
import { calibrationLegs3d } from '../mission/calibrationMark.js'
import { marksWithHeights } from '../mission/imuMarks.js'
import { activeRoute } from '../mission/activeRoute.js'
import { takeoffReference } from '../mission/takeoffRef.js'
import { photoPositions2d, photosAtWaypoints, photosOnRoute } from '../mission/photoPoints.js'
import { blockRing } from '../mission/baseLayout.js'
import { bboxOfPoints } from '../mission/corridorTerrain.js'

export function useActiveRoute({
  hw,
  basesState,
  areaParams,
  corridor,
  orbit,
  face,
  terrainState,
  corridorOnTerrain,
  area,
  circular,
  missionMode,
  setRouteBox,
}) {
  const { zoneConfig } = hw
  const { bases } = basesState
  const { params } = areaParams
  const { corridorFlight, corridorConfig } = corridor
  const { orbitPlan, orbitConfig } = orbit
  const { facePlan, faceConfig } = face
  const { terrain } = terrainState
  const { corridorRoute: corridorPlan, corridorReference, corridorPreview } = corridorOnTerrain
  const { planOk, terrainResult, reference, blockRefs, blocks, baseLayout, photoPoints } = area
  const { calibration, calibrationMark: calMark, imuMarks } = area
  const { circularPlan, circularReference } = circular

  // E1.4: a vista 3D cobre o modo activo — grelha (com terrain follow),
  // passagens de fachada empilhadas ou anéis de órbita às suas alturas.
  // refElev ancora as alturas relativas: pé da face / solo do POI / base.
  // Descolagem da face e da órbita: no chão do alvo (como sempre) ou numa
  // base do projecto, com as alturas convertidas pela diferença de cotas
  const faceTakeoff = useMemo(
    () =>
      takeoffReference({
        baseId: faceConfig.takeoffBaseId,
        bases,
        targetPoint: faceConfig.baseline?.[0] ?? null,
        elevationAt: terrain.status === 'ready' ? (terrain.data?.elevationAt ?? null) : null,
        zoneConfig,
      }),
    [faceConfig.takeoffBaseId, faceConfig.baseline, bases, terrain, zoneConfig],
  )
  const orbitTakeoff = useMemo(
    () =>
      takeoffReference({
        baseId: orbitConfig.takeoffBaseId,
        bases,
        targetPoint: orbitConfig.poi,
        elevationAt: terrain.status === 'ready' ? (terrain.data?.elevationAt ?? null) : null,
        zoneConfig,
      }),
    [orbitConfig.takeoffBaseId, orbitConfig.poi, bases, terrain, zoneConfig],
  )

  const view3d = useMemo(
    () =>
      activeRoute({
        missionMode,
        elevationAt: terrain.status === 'ready' ? terrain.data?.elevationAt : null,
        facePlan,
        faceBaseline: faceConfig.baseline,
        orbitPlan,
        orbitPoi: orbitConfig.poi,
        corridorPlan,
        corridorReference,
        circularPlan,
        circularReference,
        planOk,
        terrainResult,
        reference,
        blockRefs,
        blocks,
        altitude: params.altitude,
        corridorAltitude: corridorFlight.altitude,
        faceTakeoff,
        orbitTakeoff,
      }),
    [
      missionMode,
      facePlan,
      faceConfig.baseline,
      orbitPlan,
      orbitConfig.poi,
      corridorPlan,
      corridorReference,
      circularPlan,
      circularReference,
      planOk,
      terrainResult,
      terrain,
      reference,
      blockRefs,
      blocks,
      params.altitude,
      corridorFlight.altitude,
      faceTakeoff,
      orbitTakeoff,
    ],
  )

  // Onde a aeronave dispara, sobre a rota 3D (área, blocos e corredor): por
  // distância ou por tempo, os pontos do mapa à altura do troço mais próximo;
  // por waypoint, os waypoints com acção de foto
  const photos3d = useMemo(() => {
    if (!view3d?.waypoints?.length) return null
    if (missionMode === 'area') {
      if (params.triggerMode === 'waypoint') {
        return photosAtWaypoints(view3d.waypoints, view3d.perWaypoint)
      }
      return photoPoints?.length
        ? photosOnRoute(photoPoints, view3d.waypoints, { breaks: view3d.breaks ?? null })
        : null
    }
    if (missionMode === 'corridor') {
      if (corridorConfig.photoMode === 'waypoint') {
        return photosAtWaypoints(view3d.waypoints, view3d.perWaypoint)
      }
      const pts = corridorPreview?.photos
      return pts?.length ? photosOnRoute(pts, view3d.waypoints) : null
    }
    // fachada, órbita e circular: fotos por waypoint (as acções do plano)
    return photosAtWaypoints(view3d.waypoints, view3d.perWaypoint)
  }, [
    view3d,
    missionMode,
    params.triggerMode,
    photoPoints,
    corridorConfig.photoMode,
    corridorPreview,
  ])

  // Onde saem as fotos, no mapa: na área, os pontos por distância ou por
  // tempo, ou com foto por waypoint os waypoints com a acção de foto; na
  // fachada, na órbita e no circular, também os waypoints com a acção de
  // foto (o corredor calcula as suas na pré-visualização)
  const mapPhotoPoints = useMemo(() => {
    if (missionMode === 'area') {
      if (params.triggerMode !== 'waypoint') return photoPoints
      // por waypoint, os waypoints com a acção de foto (os mesmos do 3D)
      if (!view3d?.waypoints?.length) return null
      const pts = photoPositions2d(photosAtWaypoints(view3d.waypoints, view3d.perWaypoint))
      return pts.length ? pts : null
    }
    if (missionMode === 'corridor') return corridorPreview?.photos ?? null
    const plan =
      missionMode === 'face'
        ? facePlan
        : missionMode === 'orbit'
          ? orbitPlan
          : missionMode === 'circular'
            ? circularPlan
            : null
    if (!plan || plan.error) return null
    const pts = photoPositions2d(photosAtWaypoints(plan.waypoints, plan.perWaypoint))
    return pts.length ? pts : null
  }, [
    missionMode,
    params.triggerMode,
    photoPoints,
    view3d,
    corridorPreview,
    facePlan,
    orbitPlan,
    circularPlan,
  ])

  // Vista 3D com bases: a cor de cada voo (a da sua base, como no mapa),
  // pela ordem dos troços de view3d, e o contorno e o rótulo de cada bloco
  const view3dColors = useMemo(() => {
    if (missionMode !== 'area' || view3d?.refSource !== 'bases' || !baseLayout?.hasBases)
      return null
    const tfOk = terrainResult && !terrainResult.error
    const src = tfOk && terrainResult.blocks3 ? terrainResult.blocks3 : blocks
    if (!src?.length) return null
    const colorOf = (id) => baseLayout.byBlock[id]?.color ?? null
    return {
      // um troço por bloco com waypoints (os vazios não abrem troço)
      pieces: src.filter((b) => b.waypoints?.length > 0).map((b) => colorOf(b.id)),
      blocks: (blocks ?? []).map((b) => ({
        ring: b.cellRing ?? blockRing(b),
        color: colorOf(b.id),
        label: baseLayout.byBlock[b.id]?.flightLabel ?? '',
      })),
    }
  }, [missionMode, view3d, baseLayout, terrainResult, blocks])

  // a figura de calibração na vista 3D: as pernas à altura a que se voam
  const calibration3d = useMemo(
    () =>
      missionMode === 'area' && calMark
        ? {
            ...calMark,
            legs: calibrationLegs3d(calMark, view3d?.waypoints),
            heightM: calibration?.heightM ?? 0,
          }
        : null,
    [missionMode, calMark, calibration, view3d],
  )

  // onde os voos calibram o IMU, à altura da rota
  const imu3d = useMemo(
    () => (missionMode === 'area' ? marksWithHeights(imuMarks, view3d?.waypoints) : []),
    [missionMode, imuMarks, view3d],
  )

  // A caixa da rota exportável volta ao App (setRouteBox), que no render
  // seguinte a junta à caixa do relevo a carregar: a rota sai da geometria
  // (círculos que passam o contorno, margem da área) e é ela que o relevo
  // tem de cobrir. É o único ciclo entre o relevo e a rota; arredondada a
  // ~10 m, não muda com as alturas do terreno e o ciclo pára.
  const view3dBoxKey = useMemo(() => {
    // com a figura de calibração, que em células não está na rota e tem o seu
    // ficheiro (#261)
    const figure = missionMode === 'area' ? (calibration?.legs.flat() ?? []) : []
    const b = view3d ? bboxOfPoints([...view3d.waypoints, ...figure]) : null
    return b ? b.map((v) => v.toFixed(4)).join(',') : ''
  }, [view3d, missionMode, calibration])
  useEffect(() => {
    const box = view3dBoxKey ? view3dBoxKey.split(',').map(Number) : null
    setRouteBox((r) =>
      r.mode === missionMode && String(r.box) === String(box) ? r : { mode: missionMode, box },
    )
  }, [view3dBoxKey, missionMode, setRouteBox])

  // blocos do perfil de elevação, memorizados (M3-C8): mapeados no render
  // eram um objecto novo em cada render do App e o perfil refazia-se sempre
  const profileBlocks = useMemo(() => {
    if (missionMode !== 'area') return null
    const tf3 = terrainResult && !terrainResult.error && terrainResult.blocks3
    // que waypoints são de que linha, e onde começam as de controlo
    const linesOf = (b) => ({
      perLine: b.perLine ?? null,
      perLink: b.perLink ?? null,
      lineCount: b.lines?.length ?? 0,
      controlFrom: b.calibrationOnly ? null : (b.controlFrom ?? null),
    })
    if (blockRefs && blocks?.length) {
      return (tf3 || blocks).map((b, i) => {
        const info = baseLayout?.byBlock[b.id]
        const r = blockRefs.refs[i] ?? blockRefs.common ?? reference?.elev ?? null
        return {
          id: b.id,
          ...linesOf(b),
          label: info?.flightLabel || `B${String(b.id).padStart(2, '0')}`,
          refElev: r,
          reference: info?.takeoff
            ? { elev: r, source: 'calibration' }
            : blockRefs.common == null
              ? reference
              : { elev: r, source: 'zone', base: info?.baseLabel ?? '' },
          waypoints: b.waypoints.map(([lon, lat, h]) => [
            lon,
            lat,
            Number.isFinite(h) ? h : params.altitude,
          ]),
        }
      })
    }
    if (tf3) return tf3.map((b) => ({ id: b.id, ...linesOf(b), waypoints: b.waypoints }))
    return (
      blocks?.map((b) => ({
        id: b.id,
        ...linesOf(b),
        waypoints: b.waypoints.map(([lon, lat]) => [lon, lat, params.altitude]),
      })) ?? null
    )
  }, [missionMode, terrainResult, blockRefs, blocks, baseLayout, reference, params.altitude])

  // uma rota só: as linhas dela, para o perfil (dividida, são as dos voos)
  const profileLinesOf = useMemo(() => {
    if (missionMode !== 'area' || !planOk || blocks?.length) return null
    const tf = terrainResult && !terrainResult.error ? terrainResult : null
    return {
      perLine: (tf ?? planOk).perLine ?? null,
      perLink: tf?.perLink ?? null,
      lineCount: planOk.lines?.length ?? 0,
      controlFrom: planOk.tieStartLine ?? null,
    }
  }, [missionMode, planOk, terrainResult, blocks])

  return {
    faceTakeoff,
    orbitTakeoff,
    view3d,
    photos3d,
    calibration3d,
    imu3d,
    mapPhotoPoints,
    view3dColors,
    profileBlocks,
    profileLinesOf,
  }
}
