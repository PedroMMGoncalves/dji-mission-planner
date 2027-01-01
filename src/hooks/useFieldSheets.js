/**
 * Fichas de campo: uma por base com a área dividida em blocos, ou a da rota
 * única com a base marcada (área sem blocos, corredor, circular), com os
 * parâmetros que o piloto confere no Pilot 2, a linha do dia contra os
 * conjuntos de baterias, e os KML que as levam (bases e blocos; os KML dos
 * blocos, todos num ZIP ou numa pasta por base) com as notas do KML da área.
 */
import { timeModelFor } from '../mission/magnetometer.js'
import { useCallback, useMemo } from 'react'
import { surveyLinesByFlight } from '../mission/areaPipeline/surveyLines.js'
import { buildBasesKML } from '../mission/basesKml.js'
import { blocksKmlAll, blocksKmlByBase } from '../mission/blocksKml.js'
import {
  baseFieldSheets,
  daySummary,
  heightsOfWaypoints,
  singleRouteSheet,
} from '../mission/fieldSheet.js'
import { outsideZonesOf } from '../mission/noFly.js'
import { openArea } from '../mission/outsideZones.js'
import { planSpec } from '../mission/planSpec.js'
import { missionTimeOf } from '../mission/blocks.js'
import { labelAmong } from '../mission/takeoffBases.js'
import { midLineCalibrations } from '../mission/pointCloud.js'
import {
  buildFilesZip,
  DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
  downloadBlob,
} from '../utils/exporters.js'
import { computeGSD } from '../utils/geo.js'
import { declaredStandIn } from '../data/drones.js'

/** As zonas a não sobrevoar como as fichas as dizem (SheetZones); null sem nenhuma. */
const sheetZones = (noFly, zoneNumbers, transits) =>
  noFly?.indices?.length
    ? {
        names: noFly.indices.map((i) => `Z${zoneNumbers?.[i] ?? i + 1}`),
        rings: noFly.indices
          .map((i) => noFly.zones?.find((z) => z.index === i)?.ring)
          .filter(Boolean),
        marginM: noFly.marginM,
        of: (id) =>
          transits?.length === 1 ? transits[0] : (transits?.find((r) => r?.id === id) ?? null),
      }
    : null

export function useFieldSheets({
  hw,
  basesState,
  areaParams,
  corridor,
  geom,
  terrainState,
  corridorOnTerrain,
  area,
  circular,
  ops,
  viewshedState,
  baseActions,
  routeView,
  safetyChecks,
  missionMode,
  corridorBase,
  circularBase,
  t,
  runExport,
  missionName,
  // a missão do separador, quando não é o da Área (useModeMission)
  modeFlown = null,
}) {
  const {
    drone,
    aircraft,
    equipment,
    vlosM,
    sensor,
    payload,
    acquisition,
    missionBatteryType,
    batteryMin,
  } = hw
  const { params, speed, spacing, gsd, footprint, trigger, pace } = areaParams
  const { bases } = basesState
  const { terrainFollow } = terrainState
  const { corridorSpeed, corridorFlight } = corridor
  const { ring, holes, partsLeftOut = 0, gridCells, disabledTiles } = geom
  const outsideZones = outsideZonesOf(geom.split)
  const { corridorReference } = corridorOnTerrain
  const {
    planOk,
    blocks,
    terrainResult,
    zones,
    baseLayout,
    refBase,
    flightFiles,
    exportBaseName,
    onlyName,
    safeName: areaSafeName,
    handleExportKML,
    canExportKML,
    exportKind,
    exportSelection,
  } = area
  const { circularConfig, circularSpeed, circularFlight, circularReference } = circular
  const { perBlockBases, areaRouteOps, corridorRouteOps, circularRouteOps, modeStats } = ops
  const { viewTerrain, viewshedByBlock } = viewshedState
  const { baseRows } = baseActions
  const { view3d } = routeView
  const { rthInfo } = safetyChecks
  // de que linhas a ficha diz o rumo
  const surveyLines = useMemo(() => surveyLinesByFlight(planOk, blocks), [planOk, blocks])
  // os parâmetros que o piloto confere no Pilot 2, na ficha (M3-U10)
  // (no corredor, a altura e as sobreposições que o corredor usa: as suas ou as da área)
  const areaSpec = useMemo(
    () =>
      planSpec({
        midCalibrations: midLineCalibrations({ plan: planOk, blocks, terrainResult }),
        sensor,
        payload,
        acquisition,
        params,
        speed,
        spacingM: spacing,
        footprint,
        trigger,
        pace,
        gsdCm: gsd,
        terrainFollow,
      }),
    [
      sensor,
      payload,
      acquisition,
      params,
      speed,
      spacing,
      footprint,
      trigger,
      pace,
      gsd,
      terrainFollow,
      planOk,
      blocks,
      terrainResult,
    ],
  )
  const sheetParams = useMemo(() => {
    if (missionMode !== 'corridor' && missionMode !== 'circular')
      return { ...areaSpec, declared: declaredStandIn(aircraft, payload) }
    const own = missionMode === 'corridor'
    const { altitude, frontOverlap, sideOverlap } = own ? corridorFlight : circularFlight
    const gimbalPitch = own ? -90 : circularConfig.gimbalPitch
    return planSpec({
      sensor,
      payload,
      acquisition,
      params: {
        ...params,
        altitude,
        frontOverlap,
        sideOverlap: own ? sideOverlap : circularConfig.overlapPct,
        gimbalPitch,
        crosshatch: false,
        smartOblique: false,
      },
      speed: own ? corridorSpeed : circularSpeed,
      gsdCm: computeGSD(sensor, altitude, gimbalPitch),
      terrainFollow,
    })
  }, [
    missionMode,
    areaSpec,
    aircraft,
    corridorFlight,
    corridorSpeed,
    circularFlight,
    circularSpeed,
    circularConfig.overlapPct,
    circularConfig.gimbalPitch,
    sensor,
    payload,
    acquisition,
    params,
    terrainFollow,
  ])
  // o tempo fixo de descolagem e aterragem (magnetómetro, #144)
  const { overheadS } = useMemo(() => timeModelFor(params, sensor.type), [params, sensor.type])
  // as zonas a não sobrevoar, e o que o trânsito de cada voo da área faz por elas
  const { noFly } = geom
  const { zoneNumbers } = geom.zones
  const { transits } = area
  const areaZones = useMemo(
    () => sheetZones(noFly, zoneNumbers, transits),
    [noFly, zoneNumbers, transits],
  )
  // a ficha de uma rota única com a base marcada (área sem blocos, corredor,
  // circular): a mesma forma das fichas por base, com um só voo (M3-U10)
  const singleSheet = useMemo(() => {
    if (perBlockBases) return null
    const pick =
      missionMode === 'area'
        ? {
            base: refBase,
            zone: refBase ? zones[refBase.id] : null,
            ops: areaRouteOps,
            timeS: Number.isFinite(planOk?.stats?.flightTimeS)
              ? planOk.stats.flightTimeS + overheadS
              : null,
            routeS: missionTimeOf(planOk?.stats),
            file: `${onlyName}.kmz`,
          }
        : missionMode === 'corridor'
          ? {
              base: corridorBase,
              zone: corridorReference?.zone ?? null,
              ops: corridorRouteOps,
              timeS: modeStats?.flightTimeS,
              file: null,
            }
          : missionMode === 'circular'
            ? {
                base: circularBase,
                zone: circularReference?.zone ?? null,
                ops: circularRouteOps,
                timeS: modeStats?.flightTimeS,
                file: null,
              }
            : null
    if (!pick?.base?.point || !Number.isFinite(pick.timeS)) return null
    const z = pick.zone && !pick.zone.error ? pick.zone : null
    return singleRouteSheet({
      label: pick.base.label ?? 'A',
      color: pick.base.color ?? null,
      point: pick.base.point,
      radiusM: z?.radiusM ?? pick.base.radiusM ?? equipment.zoneRadiusM,
      requestedRadiusM: z?.requestedRadiusM ?? null,
      reduced: Boolean(z?.reduced),
      cause: z?.cause ?? null,
      noTerrain: Boolean(pick.zone?.error),
      refElev: z?.refElev ?? view3d?.refElev ?? null,
      gainM: z?.gainM ?? null,
      flightLabel: labelAmong(bases, pick.base) ?? '1',
      file: pick.file,
      flightS: pick.timeS,
      routeS: pick.routeS,
      transitS: pick.ops?.transitS ?? 0,
      vlosM,
      worstVlosM: pick.ops?.vlosWorstM ?? null,
      rthM: rthInfo?.maxM ?? null,
      takeoffM: rthInfo?.takeoffM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
      heights: heightsOfWaypoints(view3d?.waypoints, params.altitude),
      way:
        missionMode === 'area'
          ? { waypoints: view3d?.waypoints, lines: surveyLines.get(null) }
          : null,
      zones: missionMode === 'area' ? areaZones : null,
      usefulS: batteryMin > 0 ? batteryMin * 60 : null,
      params: sheetParams,
      equipment,
      aircraftId: drone.aircraftId,
      batteryId: missionBatteryType.id,
      baseWord: t('bases.label', { label: '' }).trim(),
    })
  }, [
    perBlockBases,
    surveyLines,
    missionMode,
    refBase,
    zones,
    areaRouteOps,
    planOk,
    overheadS,
    onlyName,
    bases,
    corridorBase,
    corridorReference,
    corridorRouteOps,
    circularBase,
    circularReference,
    circularRouteOps,
    modeStats,
    equipment,
    view3d,
    vlosM,
    rthInfo,
    params.altitude,
    batteryMin,
    sheetParams,
    drone.aircraftId,
    missionBatteryType.id,
    areaZones,
    t,
  ])
  // ficha de campo por base (checklist, relatório e KML «Bases e blocos»):
  // com a área dividida em blocos e bases marcadas, ou a rota única com base
  const fieldSheets = useMemo(
    () =>
      perBlockBases
        ? baseFieldSheets({
            rows: baseRows,
            layout: baseLayout,
            blocks,
            files: flightFiles,
            vlosM,
            equipment,
            aircraftId: drone.aircraftId,
            batteryId: missionBatteryType.id,
            baseWord: t('bases.label', { label: '' }).trim(),
            calibrationWord: t('bases.calPoint'),
            viewsheds: viewshedByBlock,
            viewTerrain,
            rthByFlight: rthInfo?.byFlight ?? null,
            takeoffM: rthInfo?.takeoffM ?? DEFAULT_TAKEOFF_SECURITY_HEIGHT_M,
            heightsOf: (id) => {
              const tfOk = terrainResult && !terrainResult.error
              const src = tfOk && terrainResult.blocks3 ? terrainResult.blocks3 : blocks
              return heightsOfWaypoints(src?.find((b) => b.id === id)?.waypoints, params.altitude)
            },
            wayOf: (id) => {
              const src = (!terrainResult?.error && terrainResult?.blocks3) || blocks
              return {
                waypoints: src?.find((b) => b.id === id)?.waypoints ?? [],
                lines: surveyLines.get(id),
              }
            },
            zones: areaZones,
            usefulS: batteryMin > 0 ? batteryMin * 60 : null,
            params: sheetParams,
          })
        : singleSheet
          ? [singleSheet]
          : [],
    [
      viewshedByBlock,
      viewTerrain,
      perBlockBases,
      baseRows,
      baseLayout,
      blocks,
      flightFiles,
      vlosM,
      equipment,
      drone.aircraftId,
      missionBatteryType.id,
      t,
      rthInfo,
      terrainResult,
      surveyLines,
      params.altitude,
      batteryMin,
      sheetParams,
      singleSheet,
      areaZones,
    ],
  )
  // as fichas de papel da missão do separador aberto: na Área as de cima, nos outros as dos
  // voos que ele exporta (os KML das bases são só da Área)
  const modeSheets = useMemo(
    () =>
      modeFlown
        ? baseFieldSheets({
            rows: modeFlown.rows,
            layout: modeFlown.layout,
            blocks: modeFlown.blocks,
            files: modeFlown.files,
            vlosM,
            equipment,
            aircraftId: drone.aircraftId,
            batteryId: missionBatteryType.id,
            baseWord: t('bases.label', { label: '' }).trim(),
            rthByFlight: modeFlown.rthInfo.byFlight,
            takeoffM: modeFlown.rthInfo.takeoffM,
            heightsOf: (id) => modeFlown.blocks.find((b) => b.id === id)?.facts ?? null,
            wayOf: (id) => {
              const b = modeFlown.blocks.find((x) => x.id === id)
              return b ? { waypoints: b.waypoints, lines: b.passes } : null
            },
            zones: sheetZones(modeFlown.noFly, modeFlown.zoneNumbers, modeFlown.transits),
            usefulS: batteryMin > 0 ? batteryMin * 60 : null,
            params: modeFlown.spec,
          })
        : [],
    [modeFlown, vlosM, equipment, drone.aircraftId, missionBatteryType.id, batteryMin, t],
  )
  const paperSheets = missionMode === 'area' ? fieldSheets : modeSheets
  // a linha do dia por cima das fichas: todos os voos contra os conjuntos da equipa
  const paperDay = useMemo(
    () =>
      daySummary(paperSheets, {
        equipment,
        aircraftId: drone.aircraftId,
        batteryId: missionBatteryType.id,
      }),
    [paperSheets, equipment, drone.aircraftId, missionBatteryType.id],
  )
  // avisos do KML da área (K-B1, K-E1 e K-M8 da revisão da exportação): o
  // ficheiro para o Pilot 2 leva só o anel exterior da maior parte, com as
  // células desactivadas dentro; vão no título dos dois botões e no cartão 7
  const areaKmlNotes = useMemo(() => {
    const notes = []
    const nHoles = holes?.length ?? 0
    if (nHoles) notes.push(t(nHoles === 1 ? 'app.kmlHoleNote' : 'app.kmlHolesNote', { n: nHoles }))
    if (outsideZones.length) notes.push(t('app.kmlOutsideNote', { n: outsideZones.length }))
    const parts = gridCells?.length > 1 ? gridCells.length : partsLeftOut + 1
    if (parts > 1) notes.push(t('app.kmlPartsNote', { n: parts }))
    const off = disabledTiles?.size ?? 0
    if (off) notes.push(t(off === 1 ? 'app.kmlCellNote' : 'app.kmlCellsNote', { n: off }))
    return notes
  }, [holes, outsideZones, gridCells, partsLeftOut, disabledTiles, t])
  const exportKmlTitle = [t('app.exportKmlTitle'), ...areaKmlNotes].join(' ')

  // os contornos dos blocos, sem o que uma zona a atravessar a área lhes tapa
  const open = useMemo(
    () => (ring ? openArea(ring, holes ?? [], outsideZones) : null),
    [ring, holes, outsideZones],
  )
  const handleExportBasesKml = useCallback(() => {
    if (!fieldSheets.length) return
    runExport(() => {
      const kml = buildBasesKML(
        {
          name: missionName.trim() || areaSafeName,
          sheets: fieldSheets,
          blocks,
          layout: baseLayout,
          files: flightFiles,
          // contornos exactos dos blocos de faixas: área ∩ faixa das linhas
          spacingM: spacing,
          area: open,
        },
        t,
      )
      downloadBlob(
        new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }),
        `${areaSafeName}_bases.kml`,
      )
    })
  }, [
    fieldSheets,
    runExport,
    missionName,
    areaSafeName,
    blocks,
    baseLayout,
    flightFiles,
    spacing,
    open,
    t,
  ])

  // KML dos blocos, todos soltos num ZIP (o par do ZIP de todos os voos):
  // um KML por bloco só com o polígono, com ou sem bases; sem preflight,
  // como os outros KML
  const handleExportKmlAll = useCallback(() => {
    if (!blocks?.length) return
    runExport(async () => {
      const { entries } = blocksKmlAll({
        missionName: missionName.trim() || areaSafeName,
        blocks,
        layout: baseLayout,
        spacingM: spacing,
        area: open,
      })
      downloadBlob(await buildFilesZip(entries), `${exportBaseName}_kml.zip`)
    })
  }, [blocks, runExport, missionName, areaSafeName, baseLayout, spacing, open, exportBaseName])

  // KML por base (secção 7 da revisão da exportação): um ZIP com uma pasta
  // por base, um KML por bloco só com o polígono (a missão de mapeamento do
  // Pilot 2, que calcula a rota dele) e mapa/ com a base; sem preflight,
  // como os outros KML
  const handleExportKmlByBase = useCallback(() => {
    if (!fieldSheets.length || !blocks?.length) return
    runExport(async () => {
      const { entries } = blocksKmlByBase(
        {
          missionName: missionName.trim() || areaSafeName,
          blocks,
          layout: baseLayout,
          sheets: fieldSheets,
          files: flightFiles,
          spacingM: spacing,
          area: open,
        },
        t,
      )
      downloadBlob(await buildFilesZip(entries), `${exportBaseName}_kml-por-base.zip`)
    })
  }, [
    fieldSheets,
    blocks,
    runExport,
    missionName,
    areaSafeName,
    baseLayout,
    flightFiles,
    spacing,
    open,
    t,
    exportBaseName,
  ])

  // «Exportar KML da área», o par KML do botão de exportar a missão (fim do cartão 7
  // e seta do botão de exportar): o mesmo que ele escreve, em KML. Com a área
  // num voo, o polígono da área; em vários voos, os KML dos blocos num ZIP,
  // numa pasta por base com bases e todos soltos sem elas (handleExportKMZ).
  // O polígono da área inteira, sozinho, fica na seta: «Polígono da área (KML)».
  const kmlExport = useMemo(() => {
    if (exportKind !== 'zip')
      return {
        kind: 'kml',
        label: t('app.exportKml'),
        description: t('app.menu.areaKml'),
        title: exportKmlTitle,
        disabled: !canExportKML,
        onExport: handleExportKML,
        notes: areaKmlNotes,
      }
    const byBase = exportSelection === 'byBase' && fieldSheets.length > 0
    return {
      kind: 'zip',
      label: t('app.exportKmlZip'),
      description: t(byBase ? 'app.menu.kmlByBase' : 'app.menu.kmlAll'),
      title: byBase
        ? t('app.exportKmlByBaseTitle', { file: `${exportBaseName}_kml-por-base.zip` })
        : t('app.exportKmlAllTitle', { file: `${exportBaseName}_kml.zip` }),
      disabled: false,
      onExport: byBase ? handleExportKmlByBase : handleExportKmlAll,
      notes: [],
    }
  }, [
    exportKind,
    exportSelection,
    fieldSheets.length,
    exportBaseName,
    exportKmlTitle,
    canExportKML,
    handleExportKML,
    handleExportKmlAll,
    handleExportKmlByBase,
    areaKmlNotes,
    t,
  ])

  return {
    // o que o ficheiro da área leva, para o relatório e a checklist (planSpec)
    areaSpec,
    // e o da missão do separador aberto, o das fichas
    missionSpec: modeFlown?.spec ?? sheetParams,
    fieldSheets,
    paperSheets,
    paperDay,
    areaKmlNotes,
    exportKmlTitle,
    kmlExport,
    handleExportBasesKml,
    handleExportKmlAll,
    handleExportKmlByBase,
  }
}
