import { useFieldSheets } from '../hooks/useFieldSheets.js'
import { useRouteChecks } from '../hooks/useRouteChecks.js'
import { useActiveRoute } from '../hooks/useActiveRoute.js'

/**
 * O que sai da rota do separador aberto: a rota do KMZ e a vista 3D, as
 * verificações de segurança e as fichas de campo.
 */
export function useRouteOutputs({
  t,
  missionName,
  safety,
  hw,
  missionMode,
  basesState,
  runExport,
  areaParams,
  corridor,
  orbit,
  face,
  geom,
  setRouteBox,
  terrainState,
  corridorBase,
  circularBase,
  corridorOnTerrain,
  area,
  circular,
  ops,
  viewshedState,
  baseActions,
}) {
  // a rota que sairia no KMZ do separador aberto, a vista 3D, as fotos no
  // mapa e no 3D e os blocos do perfil (src/hooks/useActiveRoute.js)
  const routeView = useActiveRoute({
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
  })

  // folga ao solo, buracos do relevo, trânsitos e RTH da rota que sairia no
  // KMZ (src/hooks/useRouteChecks.js)
  const safetyChecks = useRouteChecks({
    basesState,
    areaParams,
    terrainState,
    area,
    ops,
    routeView,
    missionMode,
    corridorBase,
    circularBase,
    safety,
  })

  // fichas de campo, linha do dia e KML das bases (src/hooks/useFieldSheets.js)
  const sheets = useFieldSheets({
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
  })

  return { routeView, safetyChecks, sheets }
}
