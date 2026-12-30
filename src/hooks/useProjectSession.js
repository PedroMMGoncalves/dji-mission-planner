/**
 * Sessão do projecto (M3-C15): o que o projecto guarda, num só objecto
 * (serializeProject, gravação automática e ficheiro), e a sua reposição a
 * partir de um projecto normalizado (applyNormalized), com a mecânica de
 * useProject (hidratação, gravação, importação). O App dá os valores e os
 * setters; a correspondência entre os dois — um campo guardado, um campo
 * reposto — vive aqui, lado a lado, e não espalhada pelo App.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { DEFAULT_CUSTOM_SENSOR, DEFAULT_SELECTION } from '../data/drones.js'
import {
  DEFAULT_GCP_CONFIG,
  DEFAULT_MISSION_NAME,
  DEFAULT_PARAMS,
  DEFAULT_TERRAIN_FOLLOW,
} from '../mission/defaults.js'
import { APP_VERSION, versionBefore } from '../mission/project.js'
import { settleDivision } from '../mission/projectMigration.js'
import { NO_LAYOUT } from '../mission/splitChoices.js'
import { DEFAULT_SAFETY } from '../mission/safety.js'
import { DEFAULT_CIRCULAR_CONFIG } from '../utils/circular.js'
import { DEFAULT_CORRIDOR_CONFIG } from '../utils/corridor.js'
import { DEFAULT_FACE_CONFIG } from '../utils/faceMode.js'
import { normalizeTriggerMode, normalizeWaypointStops } from '../utils/geo.js'
import { DEFAULT_ORBIT_CONFIG } from '../utils/orbit.js'
import { followBatteryIfEqual } from '../mission/equipment.js'
import { checklistOf } from './useFlightLog.js'
import { useProject } from './useProject.js'

/** Sem quem leia a checklist de um ficheiro, abre-se só o projecto. */
const NO_FILE_LOG = {
  onFile: async () => () => () => {},
  brought: null,
  setBrought: () => {},
}

/**
 * @param {object} args
 * @param {Record<string, any>} args.values o estado que o projecto guarda
 * @param {Record<string, any>} args.setters quem o repõe (e os refs/callbacks do App)
 * @param {any} args.equipment equipamento configurado (a bateria do projecto segue-o se for igual)
 * @param {() => void} args.onLoaded chamado quando um projecto com área foi carregado
 * @param {any} [args.fileLog] a checklist do ficheiro que se abre (useFileChecklist)
 * @param {(key: string, vars?: object) => string} args.t
 * @param {() => void} [args.beforeExport] antes de guardar o ficheiro (useProject)
 */
export function useProjectSession({
  values,
  setters,
  equipment,
  onLoaded,
  fileLog = NO_FILE_LOG,
  t,
  beforeExport,
}) {
  const {
    missionName,
    drone,
    custom,
    payloadTuning,
    missionBattery,
    missionBatteryType,
    batteryMin,
    inspectPoints,
    missionMode,
    faceConfig,
    corridorConfig,
    orbitConfig,
    circularConfig,
    params,
    split,
    anchor,
    ring,
    holes,
    gridCells,
    areaOrigin,
    partsLeftOut,
    bases,
    blockBaseState,
    tileSel,
    terrainFollow,
    modeMemory,
    overlapMemory,
    gcpConfig,
    obstacleM,
    safety,
    wpmlVersion,
    wpmlChosen,
    demFileLabel,
    demSurface,
    demMemory,
    flownMarks = null,
  } = values
  const {
    setModeMemory,
    setOverlapMemory,
    setMissionName,
    setDrone,
    setCustom,
    setPayloadTuning,
    setParams,
    setMissionBattery,
    setMissionMode,
    setFaceConfig,
    setOrbitConfig,
    setCorridorConfig,
    setCircularConfig,
    setInspectPoints,
    inspectSeqRef,
    applyProjectGeometry,
    setBases,
    setBlockBaseState,
    setSelectedBaseId,
    setBaseProposal,
    setTerrainFollow,
    setGcpConfig,
    setObstacleM,
    setDemMemory,
    openProjectTerrain,
    setSafety,
    openWpmlVersion,
    setFlownMarks = () => {},
  } = setters
  // o projecto em curso: outro número a cada projecto aberto ou reposto, para o
  // que é dele mas não se grava (os passos do guia saltados e confirmados, o
  // aviso do modelo aplicado) não passar para o seguinte. Desfeito «Repor
  // tudo», volta o de antes (useProjectReset)
  const [epoch, setEpoch] = useState(0)
  const lastEpoch = useRef(0)
  // a versão que gravou o projecto aberto, quando é anterior à actual (M3-U17)
  const [projectVersion, setProjectVersion] = useState(null)
  const dismissVersionNote = useCallback(() => setProjectVersion(null), [])
  // bases à mão ou blocos desligados que uma versão intermédia refez a partir de
  // um projecto sem a sua divisão: a confirmar.
  // A marca (`confirm`) vai com as escolhas: sem elas (outra área, bases
  // retiradas) não há o que confirmar, e um Ctrl+Z que as repõe repõe-na. A
  // resposta grava-se no projecto, para reabri-lo não perguntar outra vez
  const [choicesAnswered, setChoicesAnswered] = useState(false)
  const dismissChoicesNote = useCallback(() => setChoicesAnswered(true), [])
  const tilesPending = tileSel.confirm && (tileSel.disabled.size > 0 || tileSel.missing > 0)
  const basesPending =
    blockBaseState.confirm &&
    (Object.keys(blockBaseState.map).length > 0 || blockBaseState.missing > 0)
  const choicesNote = Boolean(!choicesAnswered && (tilesPending || basesPending))
  // o que a migração mudou ao abrir (projectMigration.js): a divisão, que se
  // grava até ser dispensada, e os valores inválidos que se corrigiram. Sem
  // área já não há divisão a rever
  const [openedNote, setOpenedNote] = useState(/** @type {string|null} */ (null))
  const divisionNote = ring || anchor?.center ? openedNote : null
  const dismissDivisionNote = useCallback(() => setOpenedNote(null), [])
  const [corrected, setCorrected] = useState(
    /** @type {import('../mission/projectMigration.js').CorrectedField[]} */ ([]),
  )
  const dismissCorrected = useCallback(() => setCorrected([]), [])
  // o erro de um projecto que não abre fica no cartão 1, junto de «Abrir
  // projecto» (M3-U18); o da área continua no cartão 2
  const [projectError, setProjectError] = useState(null)

  // Um projecto aberto parte das OMISSÕES e escreve todos os campos, presentes
  // ou não (M3-C1): antes fundia-se no estado corrente (`{...prev, ...n.x}`),
  // e um projecto v1 aberto por cima de uma sessão herdava o prolongamento, a
  // fiada, a margem e o seguir terreno que nunca teve
  const applyNormalized = useCallback(
    (read) => {
      // os voos feitos desta missão podem estar só no browser
      const n = settleDivision(read, checklistOf(read.missionName || DEFAULT_MISSION_NAME))
      lastEpoch.current += 1
      setEpoch(lastEpoch.current)
      // a versão que gravou: só interessa quando é anterior à actual (ou falta)
      setProjectVersion(
        APP_VERSION && (n.appVersion == null || versionBefore(n.appVersion, APP_VERSION))
          ? { saved: n.appVersion ?? null, now: APP_VERSION }
          : null,
      )
      setChoicesAnswered(false)
      setOpenedNote(n.divisionNote ?? null)
      setCorrected(n.migration?.corrected ?? [])
      setMissionName(n.missionName || DEFAULT_MISSION_NAME)
      setDrone(n.drone ?? { ...DEFAULT_SELECTION })
      setModeMemory(n.modeMemory ?? null)
      setOverlapMemory(n.overlapMemory ?? null)
      setCustom({ ...DEFAULT_CUSTOM_SENSOR, ...(n.custom ?? {}) })
      setPayloadTuning(n.payloadTuning ?? {})
      setParams({
        ...DEFAULT_PARAMS,
        ...(n.params ?? {}),
        // triggerMode desconhecido (ou ausente) carrega como distância
        triggerMode: normalizeTriggerMode(n.params?.triggerMode),
        // projectos anteriores ao parâmetro abrem com paragem só nos cantos
        waypointStops: normalizeWaypointStops(n.params?.waypointStops),
      })
      // bateria da missão: igual à do equipamento, passa a segui-lo
      if (n.battery) setMissionBattery(followBatteryIfEqual(equipment, n.battery))
      setMissionMode(n.missionMode ?? 'area')
      setFaceConfig(n.faceConfig ?? { ...DEFAULT_FACE_CONFIG })
      setOrbitConfig(n.orbitConfig ?? { ...DEFAULT_ORBIT_CONFIG })
      setCorridorConfig(n.corridorConfig ?? { ...DEFAULT_CORRIDOR_CONFIG })
      setCircularConfig(n.circularConfig ?? { ...DEFAULT_CIRCULAR_CONFIG })
      setInspectPoints(n.inspectPoints ?? [])
      inspectSeqRef.current = n.nextInspectId ?? 1
      applyProjectGeometry(n) // split, anchor, ring, células, origem e células desactivadas
      // bases e as atribuições manuais, com a disposição de blocos em que foram feitas
      setBases(n.bases ?? [])
      setBlockBaseState({
        ...(n.blockBaseLayout ?? NO_LAYOUT),
        map: n.blockBase ?? {},
        lost: n.blockBaseLayout?.missing ?? 0,
        seen: null,
        confirm: Boolean(n.confirmChoices),
      })
      setSelectedBaseId(null)
      setBaseProposal(null)
      setTerrainFollow({ ...DEFAULT_TERRAIN_FOLLOW, ...(n.terrainFollow ?? {}) })
      setGcpConfig({ ...DEFAULT_GCP_CONFIG, ...(n.gcpConfig ?? {}) })
      setObstacleM(n.obstacleHeightM ?? 0)
      setDemMemory(n.demFile ?? null)
      // o ficheiro de relevo do projecto que estava aberto não é deste
      openProjectTerrain(n.demFile ?? null)
      // os voos feitos que contavam: quando o relevo chegar, vê-se se ainda contam
      setFlownMarks(n.flownMarks ?? null)
      // projectos anteriores às acções de segurança abrem com as omissões
      setSafety(n.safety ?? { ...DEFAULT_SAFETY })
      // por escolher, a versão do WPML é a da aeronave
      openWpmlVersion(n.wpmlVersion, n.wpmlChosen, (n.drone ?? DEFAULT_SELECTION).aircraftId)
    },
    [
      setModeMemory,
      setOverlapMemory,
      setMissionName,
      setDrone,
      setCustom,
      setPayloadTuning,
      setParams,
      setMissionBattery,
      setMissionMode,
      setFaceConfig,
      setOrbitConfig,
      setCorridorConfig,
      setCircularConfig,
      setInspectPoints,
      inspectSeqRef,
      applyProjectGeometry,
      setBases,
      setBlockBaseState,
      setSelectedBaseId,
      setBaseProposal,
      setTerrainFollow,
      setGcpConfig,
      setObstacleM,
      setDemMemory,
      openProjectTerrain,
      setSafety,
      openWpmlVersion,
      setFlownMarks,
      equipment,
    ],
  )

  // a bateria tal como o projecto a guarda: o tipo e o tempo útil efectivo
  const projectBattery = useMemo(
    () => ({ batteryId: missionBatteryType.id, usefulMin: batteryMin }),
    [missionBatteryType.id, batteryMin],
  )
  // ficheiro de relevo a gravar no projecto: com um ficheiro carregado, o
  // dele; sem ele (ainda por reimportar), o do projecto aberto. Depende só
  // de valores simples: o relevo recortado de novo (outro objecto, o mesmo
  // ficheiro) não pode reiniciar a espera da gravação automática
  const projectDemFile = useMemo(
    () => (demFileLabel ? { label: demFileLabel, surface: demSurface } : demMemory),
    [demFileLabel, demSurface, demMemory],
  )
  // tudo o que o projecto guarda, num só objecto (autosave e ficheiro)
  const projectState = useMemo(
    () => ({
      missionName,
      drone,
      custom,
      payloadTuning,
      battery: projectBattery,
      // a escolha da missão: não se grava, diz se há trabalho por guardar
      missionBattery,
      inspectPoints,
      missionMode,
      faceConfig,
      corridorConfig,
      orbitConfig,
      circularConfig,
      params,
      split,
      anchor,
      ring,
      holes,
      // as células de uma importação em partes (project.js deixa de fora as da âncora)
      cells: gridCells,
      areaOrigin,
      partsLeftOut,
      bases,
      // as escolhas como o operador as fez, com a sua disposição de blocos, e
      // não as que se calculam para a divisão de agora: sem blocos, ou com o
      // relevo por chegar, essas são outras (#192)
      blockBase: blockBaseState.map,
      blockBaseLayout: blockBaseState,
      disabledTiles: tileSel.disabled,
      disabledTilesLayout: tileSel,
      confirmChoices: choicesNote,
      divisionNote,
      terrainFollow,
      modeMemory,
      overlapMemory,
      gcpConfig,
      obstacleHeightM: obstacleM,
      safety,
      wpmlVersion,
      wpmlChosen,
      demFile: projectDemFile,
      flownMarks,
    }),
    [
      missionName,
      drone,
      custom,
      payloadTuning,
      projectBattery,
      missionBattery,
      inspectPoints,
      missionMode,
      faceConfig,
      corridorConfig,
      orbitConfig,
      circularConfig,
      params,
      split,
      anchor,
      ring,
      holes,
      gridCells,
      areaOrigin,
      partsLeftOut,
      bases,
      blockBaseState,
      tileSel,
      choicesNote,
      divisionNote,
      terrainFollow,
      modeMemory,
      overlapMemory,
      gcpConfig,
      obstacleM,
      safety,
      wpmlVersion,
      wpmlChosen,
      projectDemFile,
      flownMarks,
    ],
  )

  const { onFile, brought, setBrought } = fileLog
  const {
    exportProject,
    readProject,
    openProject,
    autosave,
    inFile,
    unsaved,
    fileMark,
    setFileMark,
    hydrated,
  } = useProject({
    state: projectState,
    beforeExport,
    missionName,
    applyNormalized,
    onLoaded,
    setImportError: setProjectError,
    t,
  })
  // «Abrir projecto» do menu do cabeçalho: o erro aparece também por baixo
  // do cabeçalho, onde a acção foi feita (fora do separador Área o cartão 1
  // não se vê); um projecto que abre, venha de onde vier, tira-o
  const [projectAlert, setProjectAlert] = useState(false)
  // Com trabalho que não está em nenhum ficheiro, o projecto lido espera pela resposta
  // (`opening`), e a seguir «Desfazer» traz o de antes (useProjectReset, que põe aqui o seu)
  const [opening, setOpening] = useState(
    /** @type {{n: any, unsaved: 'project'|'log'}|null} */ (null),
  )
  const replaceWithRef = useRef(
    /** @type {(n: any, keepLog: () => (() => void)) => void} */ (
      (n, keepLog) => {
        keepLog()
        applyNormalized(n)
      }
    ),
  )
  /** Abre `n`, se a pergunta da checklist que o ficheiro traz não o parar. */
  const open = useCallback(
    async (n, apply) => {
      const keepLog = await onFile(n)
      if (!keepLog) return
      openProject(n, () => apply(keepLog))
      // o erro de um ficheiro recusado antes já não diz respeito a nada
      setProjectError(null)
      setProjectAlert(false)
    },
    [onFile, openProject],
  )
  const importProject = useCallback(
    async (file, { fromHeader = false } = {}) => {
      const n = await readProject(file)
      if (n == null) return
      if (!n) {
        if (fromHeader) setProjectAlert(true)
        return
      }
      const lost = unsaved()
      if (lost) setOpening({ n, unsaved: lost })
      else
        await open(n, (keepLog) => {
          keepLog()
          applyNormalized(n)
        })
    },
    [readProject, unsaved, open, applyNormalized],
  )
  /** @param {'save'|'open'|null} answer guardar primeiro, abrir sem guardar, ou ficar */
  const answerOpening = async (answer) => {
    setOpening(null)
    if (!answer || !opening) return
    if (answer === 'save') exportProject()
    await open(opening.n, (keepLog) => replaceWithRef.current(opening.n, keepLog))
  }
  const dismissProjectAlert = useCallback(() => setProjectAlert(false), [])
  // as notas do projecto aberto, para «Repor tudo» as tirar e as trazer de
  // volta ao desfazer (useProjectReset); sem argumento, nenhuma
  const captureNotes = () => ({
    projectVersion,
    choicesAnswered,
    openedNote,
    corrected,
    projectError,
    projectAlert,
    fileMark: fileMark(),
    brought,
  })
  const restoreNotes = useCallback(
    (notes = null) => {
      setProjectVersion(notes?.projectVersion ?? null)
      setChoicesAnswered(notes?.choicesAnswered ?? false)
      setOpenedNote(notes?.openedNote ?? null)
      setCorrected(notes?.corrected ?? [])
      setProjectError(notes?.projectError ?? null)
      setProjectAlert(notes?.projectAlert ?? false)
      setFileMark(notes?.fileMark ?? null)
      setBrought(notes?.brought ?? null)
    },
    [setFileMark, setBrought],
  )

  return {
    projectState,
    fileLog,
    epoch,
    setEpoch,
    applyNormalized,
    exportProject,
    importProject,
    // o projecto lido, à espera da resposta, com o que não está em ficheiro, e a resposta
    opening,
    answerOpening,
    replaceWithRef,
    // se o trabalho está num ficheiro (o cabeçalho di-lo)
    inFile,
    projectVersion,
    dismissVersionNote,
    choicesNote,
    dismissChoicesNote,
    divisionNote,
    dismissDivisionNote,
    corrected,
    dismissCorrected,
    projectError,
    // o erro do projecto aberto pelo cabeçalho, por baixo dele, e o seu ✕
    projectAlert,
    dismissProjectAlert,
    captureNotes,
    restoreNotes,
    // em que está a gravação automática (useAutosave): o cabeçalho e o aviso dizem-no
    autosave,
    // o projecto gravado já se repôs: antes disso o estado é o de omissão
    hydrated,
  }
}
