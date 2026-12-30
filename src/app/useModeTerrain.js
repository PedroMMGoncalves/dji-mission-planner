import { useCallback, useMemo, useState } from 'react'
import { nearestBase } from '../mission/bases.js'
import { inspectRelief } from '../mission/inspectRelief.js'
import { routeCrossings } from '../mission/noFly.js'
import { bboxCovers, bboxOfPoints, terrainTargetBbox } from '../mission/corridorTerrain.js'
import { useTerrain } from '../hooks/useTerrain.js'
import { checkFaceClearance } from '../utils/faceMode.js'
import { M_PER_DEG_LAT, metersPerDegLonSafe } from '../utils/units.js'

/** Bases a menos de ~3 km da caixa da área: entram na caixa do relevo (a cota da zona). */
function basePointsNear(bases, ring) {
  if (!Array.isArray(ring) || ring.length < 3) return []
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of ring) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  const dLat = 3000 / M_PER_DEG_LAT
  const dLon = 3000 / metersPerDegLonSafe((y0 + y1) / 2)
  // a zona (até 500 m) também tem de ficar dentro do relevo
  const r = 500 / M_PER_DEG_LAT
  const out = []
  for (const b of bases ?? []) {
    const [x, y] = b.point
    if (x < x0 - dLon || x > x1 + dLon || y < y0 - dLat || y > y1 + dLat) continue
    out.push([x - r * 1.3, y - r], [x + r * 1.3, y + r])
  }
  return out
}

/**
 * O relevo da missão: a caixa que tem de cobrir, com as geometrias de todos os
 * modos, e o que só se decide com ele (sol, pontos de inspecção, folga da face).
 */
export function useModeTerrain({
  terrainStore,
  demMemory,
  missionMode,
  basesState,
  corridor,
  orbit,
  face,
  inspect,
  geom,
  hw,
  safety,
  altitude,
  guard,
}) {
  const { bases } = basesState
  const { corridorBbox } = corridor
  const { orbitPlan } = orbit
  const { faceConfig, facePlan } = face
  const { inspectPoints, handleExportInspection } = inspect
  const { ring, gridCells, validation } = geom

  /* ------------------------------ Terreno ----------------------------- */
  // Caixa da rota exportada do separador aberto, calculada mais abaixo (a
  // rota vem depois do relevo) e trazida para aqui no render seguinte;
  // arredondada a ~10 m para não mudar com as alturas do terreno
  const [routeBox, setRouteBox] = useState(
    /** @type {{mode: string|null, box: number[]|null}} */ ({ mode: null, box: null }),
  )
  // Todas as geometrias do projecto juntas (um só MDT para todas), ou a do
  // separador aberto quando ficam a mais de 20 km. Chave estável: uma caixa
  // nova a cada render reiniciava a espera da descarga automática.
  const terrainTargetKey = useMemo(() => {
    const ok = (p) => (p && !p.error ? bboxOfPoints(p.waypoints) : null)
    // a área com as células (partes de um MultiPolygon podem ficar fora do
    // contorno) e os pontos de inspecção, missão do mesmo separador
    const areaPts = [
      ...(ring && validation.valid ? ring : []),
      ...(ring && validation.valid && Array.isArray(gridCells) ? gridCells.flat() : []),
      ...(inspectPoints ?? []).map((p) => p.point),
      // as zonas das bases junto da área: a cota de referência de cada bloco
      ...(ring && validation.valid ? basePointsNear(bases, ring) : []),
    ]
    const boxes = {
      areaBbox: bboxOfPoints(areaPts),
      corridorBbox,
      faceBbox: ok(facePlan),
      orbitBbox: ok(orbitPlan),
    }
    const active = {
      area: 'areaBbox',
      circular: 'areaBbox',
      corridor: 'corridorBbox',
      face: 'faceBbox',
      orbit: 'orbitBbox',
    }[missionMode]
    // e a rota do separador aberto, que sai da geometria (círculos que
    // passam o contorno, margem da área): é ela que tem de ficar coberta
    const withRoute = (b) => {
      if (!b || routeBox.mode !== missionMode || !routeBox.box) return b
      const r = routeBox.box
      return [
        Math.min(b[0], r[0]),
        Math.min(b[1], r[1]),
        Math.max(b[2], r[2]),
        Math.max(b[3], r[3]),
      ]
    }
    const key = (b) => (b ? b.map((v) => v.toFixed(6)).join(',') : '')
    // todas as geometrias juntas (relevo global) | só o separador aberto
    // (recorte do MDT importado, sem perder resolução com a união)
    return [
      key(withRoute(terrainTargetBbox({ ...boxes, missionMode }))),
      key(withRoute(active ? boxes[active] : null)),
    ].join('|')
  }, [
    routeBox,
    ring,
    validation.valid,
    gridCells,
    inspectPoints,
    bases,
    corridorBbox,
    facePlan,
    orbitPlan,
    missionMode,
  ])
  const [terrainTarget, terrainActive] = useMemo(
    () => terrainTargetKey.split('|').map((k) => (k ? k.split(',').map(Number) : null)),
    [terrainTargetKey],
  )
  const terrainState = useTerrain({
    geom,
    ringValid: validation.valid,
    targetBbox: terrainTarget,
    activeBbox: terrainActive,
    rememberedDem: demMemory,
    store: terrainStore,
    guard,
  })
  const { terrain } = terrainState
  // o local da missão aberta, a um centésimo de grau, para a janela de sol (#187)
  const sunAt = useMemo(() => {
    const b = routeBox.mode === missionMode ? routeBox.box : null
    if (!b) return null
    const mid = (lo, hi) => Math.round(((lo + hi) / 2) * 100) / 100
    return [mid(b[0], b[2]), mid(b[1], b[3])]
  }, [routeBox, missionMode])

  // Pontos de inspecção: missão própria, fora do preflight da área, mas com a
  // mesma regra, sem relevo sobre os pontos não se exporta
  const inspectTerrainOk = useMemo(() => {
    const box = bboxOfPoints((inspectPoints ?? []).map((p) => p.point))
    return terrain.status === 'ready' && Boolean(box) && bboxCovers(terrain.data?.bbox, box)
  }, [inspectPoints, terrain])
  // e com a das zonas a não sobrevoar (#154)
  const inspectCrossesZone = useMemo(
    () =>
      routeCrossings(
        (inspectPoints ?? []).map((p) => p.point),
        geom.noFly?.zones ?? [],
      ).n > 0,
    [inspectPoints, geom.noFly],
  )
  // e a do relevo: as pernas entre pontos, a ida e o regresso, da base mais próxima deles
  const { zoneConfig } = hw
  const inspectIssues = useMemo(() => {
    if (!inspectTerrainOk) return []
    return inspectRelief(inspectPoints, {
      base: nearestBase(
        bases,
        inspectPoints.map((p) => p.point),
      ),
      elevationAt: terrain.data?.elevationAt ?? null,
      resolutionM: terrain.data?.resolutionM ?? null,
      zoneConfig,
      altitudeM: altitude,
      safety,
    })
  }, [inspectTerrainOk, inspectPoints, bases, terrain.data, zoneConfig, altitude, safety])
  const inspectBlocked = inspectIssues.some((i) => i.level === 'block')
  const exportInspection = useCallback(() => {
    if (inspectTerrainOk && !inspectCrossesZone && !inspectBlocked) handleExportInspection()
  }, [inspectTerrainOk, inspectCrossesZone, inspectBlocked, handleExportInspection])

  // Fachada: folga só contra DSM LOCAL; com o relevo global fica "standoff
  // não verificado"
  const dsmLoaded = terrain.status === 'ready' && terrain.data?.source === 'file'
  const faceClearance = useMemo(() => {
    if (!facePlan || facePlan.error || !dsmLoaded) return null
    return checkFaceClearance(facePlan, terrain.data.elevationAt, {
      minClearanceM: faceConfig.minClearanceM,
    })
  }, [facePlan, dsmLoaded, terrain.data, faceConfig.minClearanceM])

  return {
    setRouteBox,
    terrainState,
    sunAt,
    inspectTerrainOk,
    inspectCrossesZone,
    inspectIssues,
    exportInspection,
    dsmLoaded,
    faceClearance,
  }
}
