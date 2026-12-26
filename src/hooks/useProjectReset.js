/**
 * «Repor tudo» (#249): o projecto em curso volta ao estado com que a
 * aplicação abre, e um só passo do Ctrl+Z (ou «Desfazer», no aviso) traz tudo
 * de volta, com o relevo carregado, o histórico de edição e a checklist.
 *
 * Repor é abrir um projecto sem nada (session.applyNormalized): cada campo
 * fica na omissão que o próprio projecto usa, a mesma do arranque, e um campo
 * novo do projecto repõe-se sem mexer aqui. O que o projecto não guarda (a
 * bateria por escolher, o relevo, a checklist, as notas) repõe-se à parte.
 * Desfazer não passa pelo projecto gravado, que perdia o ficheiro do relevo: o
 * estado guarda-se e repõe-se tal como estava.
 *
 * As definições pessoais (Configuração, modelos de missão, língua, camadas e
 * secções abertas) não são do projecto e ficam.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_MISSION_NAME } from '../mission/defaults.js'
import { APP_VERSION } from '../mission/project.js'
import { clearChecklists } from './useFlightLog.js'
import { NO_MISSION_BATTERY } from './useHardware.js'

/**
 * @param {object} args
 * @param {any} args.hw useHardware
 * @param {any} args.areaParams useAreaParams
 * @param {any} args.geom useAreaGeometry
 * @param {any} args.basesState useBasesState
 * @param {any} args.terrainState useTerrain
 * @param {any} args.area useAreaMission
 * @param {any} args.corridor useCorridorMission
 * @param {any} args.orbit useOrbitMission
 * @param {any} args.face useFaceMission
 * @param {any} args.circular useCircularMission
 * @param {any} args.inspect useInspection
 * @param {any} args.session useProjectSession
 * @param {string} args.missionName
 * @param {Array<[any, (value: any) => void]>} args.own o resto do projecto, que vive no App: cada
 *   valor com o seu setter
 * @param {boolean} [args.locked] com a checklist aberta, que grava o que tem no
 *   ecrã, o Ctrl+Z não desfaz a reposição: escrevia-se por cima da que voltava
 * @param {() => void} [args.onReset] fecha o que o ecrã mostrava do projecto de antes
 */
export function useProjectReset({
  hw,
  areaParams,
  geom,
  basesState,
  terrainState,
  area,
  corridor,
  orbit,
  face,
  circular,
  inspect,
  session,
  missionName,
  own,
  locked = false,
  onReset = () => {},
}) {
  // o projecto em curso: muda ao repor e volta ao de antes ao desfazer
  const [epoch, setEpoch] = useState(0)
  const lastEpoch = useRef(0)
  // a marca do passo da reposição, até se fechar o aviso ou se desfazer
  const [token, setToken] = useState(/** @type {object|null} */ (null))
  const lockedRef = useRef(locked)
  useEffect(() => {
    lockedRef.current = locked
  }, [locked])

  const resetProject = () => {
    // tudo o que a reposição muda, cada valor com quem o repõe
    /** @type {Array<[any, (value: any) => void]>} */
    const before = [
      ...own,
      [hw.drone, hw.setDrone],
      // depois da aeronave, que leva consigo a versão do WPML (setDrone)
      [hw.wpmlVersion, hw.setWpmlVersion],
      [hw.custom, hw.setCustom],
      [hw.payloadTuning, hw.setPayloadTuning],
      [hw.missionBattery, hw.setMissionBattery],
      [areaParams.rawParams, areaParams.setParams],
      [geom.captureGeometry(), geom.restoreGeometry],
      [basesState.bases, basesState.setBases],
      [basesState.blockBaseState, basesState.setBlockBaseState],
      [basesState.selectedBaseId, basesState.setSelectedBaseId],
      [basesState.baseProposal, basesState.setBaseProposal],
      [terrainState.captureTerrain(), terrainState.restoreTerrain],
      [terrainState.terrainFollow, terrainState.setTerrainFollow],
      [area.gcpConfig, area.setGcpConfig],
      [corridor.corridorConfig, corridor.openCorridorConfig],
      [orbit.orbitConfig, orbit.setOrbitConfig],
      [face.faceConfig, face.openFaceConfig],
      [circular.circularConfig, circular.setCircularConfig],
      [inspect.inspectPoints, inspect.setInspectPoints],
      [
        inspect.inspectSeqRef.current,
        (n) => {
          inspect.inspectSeqRef.current = n
        },
      ],
      [session.captureNotes(), session.restoreNotes],
      [epoch, setEpoch],
    ]
    session.applyNormalized({ appVersion: APP_VERSION })
    session.restoreNotes()
    hw.setMissionBattery(NO_MISSION_BATTERY)
    terrainState.restoreTerrain()
    // a desta missão e a do nome com que se fica, para a checklist abrir em branco
    const restoreChecklists = clearChecklists([missionName, DEFAULT_MISSION_NAME])
    lastEpoch.current += 1
    setEpoch(lastEpoch.current)
    onReset()
    setToken(
      geom.startHistoryWith(() => {
        if (lockedRef.current) return
        for (const [value, set] of before) set(value)
        restoreChecklists()
        setToken(null)
      }),
    )
  }

  return {
    resetProject,
    epoch,
    // o aviso, enquanto «Desfazer» for o passo seguinte do Ctrl+Z
    notice: Boolean(token && geom.settingsStep?.top && geom.settingsStep.token === token),
    undo: geom.undoEdit,
    dismiss: useCallback(() => setToken(null), []),
  }
}
