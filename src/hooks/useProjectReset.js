/**
 * «Repor tudo» (#249): o projecto em curso volta ao estado com que a
 * aplicação abre, e um só passo do Ctrl+Z (ou «Desfazer», no aviso) traz tudo
 * de volta, com o relevo carregado, o histórico de edição e a checklist.
 *
 * Só enquanto nada mudou desde a reposição (#263): desfazê-la troca o projecto
 * inteiro, e levava o que se fez depois dela. À primeira alteração do que o
 * projecto grava, ou quando se fecha o aviso, o passo sai do histórico. O modo
 * aberto não conta: ir ver outro separador não é trabalho que se perca.
 *
 * Repor é abrir um projecto sem nada (session.applyNormalized): cada campo
 * fica na omissão que o próprio projecto usa, a mesma do arranque, e um campo
 * novo do projecto repõe-se sem mexer aqui. O que o projecto não guarda (a
 * bateria por escolher, o relevo, a checklist, as notas) repõe-se à parte.
 * Desfazer não passa pelo projecto gravado, que perdia o ficheiro do relevo: o
 * estado guarda-se e repõe-se tal como estava.
 *
 * Abrir um projecto por cima de trabalho que não está em nenhum ficheiro é a mesma troca,
 * com o mesmo «Desfazer»; aí a checklist, que é de cada nome de missão, fica, e só se desfaz o
 * que a do ficheiro lhe tiver juntado.
 *
 * As definições pessoais (Configuração, modelos de missão, língua, camadas e
 * secções abertas) não são do projecto e ficam.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_MISSION_NAME, NEW_TERRAIN_FOLLOW } from '../mission/defaults.js'
import { APP_VERSION, serializeProject } from '../mission/project.js'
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
  // a marca do passo da reposição, até se fechar o aviso ou se desfazer
  const [step, setStep] = useState(/** @type {{token: object, opened: boolean}|null} */ (null))
  const token = step?.token ?? null
  const lockedRef = useRef(locked)
  useEffect(() => {
    lockedRef.current = locked
  }, [locked])
  // o aviso, enquanto «Desfazer» for o passo seguinte do Ctrl+Z
  const notice = Boolean(token && geom.settingsStep?.top && geom.settingsStep.token === token)

  // o projecto como se grava, só enquanto há reposição a desfazer. A bateria é a
  // escolha da missão: o tempo útil também muda na Configuração, que não é do
  // projecto
  const { projectState } = session
  const { missionBattery } = hw
  const saved = useMemo(
    () =>
      token
        ? JSON.stringify([
            serializeProject({
              ...projectState,
              missionMode: null,
              battery: null,
              flownMarks: null,
            }),
            missionBattery,
          ])
        : null,
    [token, projectState, missionBattery],
  )
  const { forgetUndoAll } = geom
  const forget = useCallback(() => {
    forgetUndoAll()
    setStep(null)
  }, [forgetUndoAll])
  // o projecto logo depois da reposição que `token` marca
  const base = useRef({ token: /** @type {object|null} */ (null), saved: '' })
  useEffect(() => {
    if (!token || !saved) return
    if (base.current.token !== token) base.current = { token, saved }
    else if (base.current.saved !== saved) forget()
  }, [token, saved, forget])

  /**
   * Troca o projecto inteiro num só passo.
   * @param {boolean} opened por outro, aberto de um ficheiro
   * @param {() => (() => void)} change põe o novo; o que devolver corre ao desfazer
   */
  const replaceProject = (opened, change) => {
    // tudo o que a troca muda, cada valor com quem o repõe
    /** @type {Array<[any, (value: any) => void]>} */
    const before = [
      ...own,
      [hw.drone, hw.setDrone],
      // depois da aeronave, que leva consigo a versão do WPML (setDrone)
      [hw.wpmlChoice, hw.setWpmlChoice],
      [hw.custom, hw.setCustom],
      [hw.payloadTuning, hw.setPayloadTuning],
      [hw.missionBattery, hw.setMissionBattery],
      [hw.overlapMemory, hw.setOverlapMemory],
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
      [session.epoch, session.setEpoch],
      // outra reposição por desfazer, por baixo desta
      [notice ? step : null, setStep],
    ]
    const undoChange = change()
    const undoAll = () => {
      if (lockedRef.current) return
      for (const [value, set] of before) set(value)
      undoChange()
    }
    setStep({ token: geom.startHistoryWith(undoAll), opened })
  }

  const resetProject = () =>
    replaceProject(false, () => {
      session.applyNormalized({
        appVersion: APP_VERSION,
        // (a omissão do projecto é a dos ficheiros antigos)
        terrainFollow: { ...NEW_TERRAIN_FOLLOW },
      })
      session.restoreNotes()
      hw.setMissionBattery(NO_MISSION_BATTERY)
      terrainState.restoreTerrain()
      // a desta missão e a do nome com que se fica, para a checklist abrir em branco
      const restoreChecklists = clearChecklists([missionName, DEFAULT_MISSION_NAME])
      onReset()
      return restoreChecklists
    })

  // «Abrir projecto» por cima do que não está em nenhum ficheiro
  const { replaceWithRef, applyNormalized } = session
  useEffect(() => {
    replaceWithRef.current = (n, keepLog) =>
      replaceProject(true, () => {
        const undoLog = keepLog()
        applyNormalized(n)
        return () => {
          undoLog()
          geom.setFitKey((k) => k + 1)
        }
      })
  })

  return {
    resetProject,
    notice,
    // o que o aviso diz: aberto outro projecto, ou reposto este
    opened: Boolean(step?.opened),
    undo: geom.undoEdit,
    dismiss: forget,
  }
}
