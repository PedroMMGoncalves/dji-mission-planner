/**
 * Os modos com as contas da operação, pelos hooks da aplicação ligados como em App.jsx:
 * para o `useExtra` de abrirSessao (sessao.mjs).
 */
import { useModeRoutes } from '../../src/app/useModeRoutes.js'
import { useCorridorMission } from '../../src/hooks/useCorridorMission.js'
import { useFaceMission } from '../../src/hooks/useFaceMission.js'
import { useOrbitMission } from '../../src/hooks/useOrbitMission.js'

const noop = () => {}
const lineEdits = { record: noop, undo: noop, redo: noop }
const semExportar = async () => true

/**
 * @param {string} missionMode o separador aberto
 * @param {{runExport?: (run: () => Promise<any>) => Promise<boolean>}} [o] sem ele nada se exporta
 */
export const rotasDoModo = (missionMode, { runExport = semExportar, inspect = null } = {}) =>
  function useRotas({ hw, areaParams, geom, basesState, terrainState, safety, guard }) {
    const comum = {
      ...{ hw, areaParams, safety, lineEdits, missionMode, missionName: 'ensaio', runExport },
      ...{ setMode: noop, setDraftVertices: noop, draftVertices: [], bases: basesState.bases },
      ...{ altitude: 60, frontOverlap: 80, sideOverlap: 70 },
    }
    const corridor = useCorridorMission(comum)
    const orbit = useOrbitMission(comum)
    const face = useFaceMission(comum)
    const rotas = useModeRoutes({
      ...{ missionName: 'ensaio', safety, hw, obstacleM: 0, missionMode, basesState, runExport },
      ...{ areaParams, corridor, orbit, face, inspect, geom, terrainState, guard },
    })
    return { ...rotas, corridor, orbit, face }
  }
