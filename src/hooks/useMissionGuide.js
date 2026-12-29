/**
 * Os «Primeiros passos» ligados ao separador aberto (#162, #167): junta de
 * cada modo o estado que src/mission/guide.js lê e as acções que os passos
 * oferecem. O que está feito vem da missão; do guia só vêm os passos saltados
 * e os valores por omissão que o operador confirmou.
 */
import { useMemo } from 'react'
import { missionGuide } from '../mission/guide.js'
import { isMagnetometer } from '../mission/magnetometer.js'
import { bboxCovers } from '../mission/corridorTerrain.js'
import { preflightCounts } from '../mission/preflight.js'
import { MAX_CIRCLES } from '../utils/circular.js'

const isOk = (plan) => Boolean(plan && !plan.error)

export function useMissionGuide({
  ui,
  missionMode,
  hw,
  basesState,
  areaParams,
  geom,
  area,
  face,
  orbit,
  corridor,
  corridorOnTerrain,
  circular,
  routeView,
  terrainState,
  faceClearance,
  preflight,
  setMode,
  startBase,
  onRevealCard,
}) {
  const { params, setParams } = areaParams
  const { ring, validation, startDraw } = geom
  const { terrain } = terrainState
  const { faceConfig, facePlan, isExported: faceOut } = face
  const { orbitConfig, orbitPlan, isExported: orbitOut } = orbit
  const { corridorConfig, corridorBbox } = corridor
  const { corridorRoute, corridorCovers, isExported: corridorOut } = corridorOnTerrain
  const { circularPlan, circularCovers, circularConfig, isExported: circularOut } = circular
  const { faceTakeoff, orbitTakeoff } = routeView

  // compara o ficheiro inteiro: só o do separador aberto, e só se algo mudou
  const exported = useMemo(() => {
    if (missionMode === 'face') return faceOut(faceTakeoff)
    if (missionMode === 'orbit') return orbitOut(orbitTakeoff)
    if (missionMode === 'corridor') return corridorOut()
    if (missionMode === 'circular') return circularOut()
    return area.exported
  }, [
    missionMode,
    faceOut,
    faceTakeoff,
    orbitOut,
    orbitTakeoff,
    corridorOut,
    circularOut,
    area.exported,
  ])

  // confirma-se o valor nesta geometria: outro pé da face, outro POI, outro
  // lado ou outra altura voltam a pedir a confirmação
  const values =
    {
      face: {
        takeoff: JSON.stringify(faceConfig.baseline),
      },
      orbit: {
        orbitParams: JSON.stringify([orbitConfig.poi, orbitConfig.poiHeightM]),
        takeoff: JSON.stringify(orbitConfig.poi),
      },
    }[missionMode] ?? {}
  const confirm = (key) => ui.confirm(`${missionMode}:${key}`, values[key])

  const state = {
    area: () => ({
      magnetic: isMagnetometer(hw.sensor.type),
      hasRing: Boolean(ring),
      ringValid: validation.valid,
      terrainCovers: terrainState.terrainCovers,
      terrainFollow: terrainState.terrainFollow.enabled,
      planOk: Boolean(area.planOk),
      params,
    }),
    face: () => ({
      hasRing: Boolean(faceConfig.baseline),
      ringValid: true,
      planOk: isOk(facePlan),
      cameraOk: hw.sensor.type === 'camera',
      localTerrain: terrain.status === 'ready' && terrain.data?.source === 'file',
      clearanceOk: faceClearance?.ok ?? null,
      takeoff: faceTakeoff,
      params: faceConfig,
    }),
    orbit: () => ({
      hasRing: Boolean(orbitConfig.poi),
      ringValid: true,
      planOk: isOk(orbitPlan),
      takeoff: orbitTakeoff,
      params: orbitConfig,
    }),
    corridor: () => ({
      hasRing: Boolean(corridorConfig.centreline),
      ringValid: true,
      // sem plano não há rota: conta a faixa a cobrir
      terrainCovers: isOk(corridorRoute)
        ? corridorCovers
        : bboxCovers(terrain.data?.bbox, corridorBbox),
      planOk: isOk(corridorRoute),
      params: corridorConfig,
    }),
    circular: () => ({
      hasRing: Boolean(ring),
      ringValid: validation.valid,
      // os círculos saem da área: com plano, é a rota deles que conta
      terrainCovers: isOk(circularPlan) ? circularCovers : terrainState.terrainCovers,
      planOk: isOk(circularPlan),
      planError: circularPlan?.error ?? null,
      circles: circularPlan?.stats?.circleCount ?? circularPlan?.count ?? 0,
      maxCircles: MAX_CIRCLES,
      params: circularConfig,
    }),
  }[missionMode]()

  // desenhar pelo guia abre a secção do painel onde se conclui o desenho
  const draw = (start, card) => () => {
    start()
    onRevealCard(card)
  }
  const takeoff = (setParam) => ({
    run: () => setMode('takeoff'),
    skip: () => {
      setParam('takeoffBaseId', null)
      confirm('takeoff')
    },
    when: ['confirm', 'failed'],
    read: true,
  })
  // o que cada passo oferece: `run`, a acção; `skip`, seguir sem ela; `when`,
  // as notas em que se oferece (sem ela, todas); `read`, o texto lê-se antes
  const actions = {
    area: {
      calibration: {
        run: () => setMode('magcal'),
        skip: () => setParams((p) => ({ ...p, magCalibration: false })),
      },
      base: { run: startBase, skip: () => ui.skip('area', 'base') },
    },
    face: {
      foot: { run: draw(face.startFaceDraw, 'fachada-1') },
      faceParams: {
        run: () => face.setFaceParam('side', faceConfig.side),
        when: ['confirm'],
        read: true,
      },
      clearance: {
        run: terrainState.handleImportDem,
        // a folga curta de mais corrige-se no painel, não se salta
        skip: faceClearance?.ok === false ? null : () => ui.skip('face', 'clearance'),
        // sem plano não há folga a medir
        when: isOk(facePlan) ? ['todo', 'failed', 'outside'] : [],
        read: true,
      },
      takeoff: takeoff(face.setFaceParam),
    },
    orbit: {
      poi: { run: draw(orbit.startOrbitPoi, 'orbita-1') },
      orbitParams: { run: () => confirm('orbitParams'), when: ['confirm'], read: true },
      takeoff: takeoff(orbit.setOrbitParam),
    },
    corridor: {
      axis: { run: draw(corridor.startCorridorDraw, 'corredor-1') },
      base: { run: startBase, skip: () => ui.skip('corridor', 'base') },
    },
    circular: {
      area: { run: draw(startDraw, 'circular-1') },
      base: { run: startBase, skip: () => ui.skip('circular', 'base') },
    },
  }[missionMode]

  return {
    guide: missionGuide({
      ...state,
      mode: missionMode,
      terrainStatus: terrain.status,
      bases: basesState.bases.length,
      blockers: preflightCounts(preflight).block,
      exported,
      skipped: ui.skipped[missionMode] ?? [],
      confirmed: [
        ...Object.keys(values).filter((k) => ui.confirmed[`${missionMode}:${k}`] === values[k]),
        // o lado do voo confirma-se também no painel
        ...(missionMode === 'face' && face.sideConfirmed ? ['faceParams'] : []),
      ],
    }),
    // com geometria no mapa (também a área, por baixo dos outros modos), o
    // guia é uma linha no canto, para não a tapar
    compact: state.hasRing || Boolean(ring),
    actions,
  }
}
