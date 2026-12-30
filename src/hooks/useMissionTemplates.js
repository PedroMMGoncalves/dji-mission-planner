/**
 * Modelos de missão (#163, #168) ligados ao estado: a lista gravada no browser,
 * gravar, aplicar, apagar, exportar e importar. O que um modelo leva e a sua
 * validação estão em src/mission/missionTemplates.js; aqui só se lê e escreve
 * o estado do App. Aplicar é um passo do Ctrl+Z (geom.applySettings), que
 * repõe também o que fica fora da geometria: só os campos que o modelo mudou e
 * que ainda têm o valor que ele lhes deu (undoFields, undoHardware, #263).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { withPayloadPosition } from '../data/drones.js'
import {
  applyTemplate,
  captureTemplate,
  checkTemplatesSize,
  cleanTemplateName,
  configInUse,
  deleteTemplate,
  freeTemplateName,
  loadTemplates,
  saveTemplates,
  templateKey,
  templateMode,
  templatesFromJson,
  templatesToJson,
} from '../mission/missionTemplates.js'
import { splitOf, switchKind } from '../mission/modeMemory.js'
import { OVERLAP_KEYS, overlapKind, swapOverlaps } from '../mission/sensorOverlaps.js'
import { followWpml } from '../mission/wpmlChoice.js'
import { errorInfo } from '../utils/appError.js'
import { browserStorage } from '../utils/browserStorage.js'
import { downloadBlob, safeFileStem } from '../utils/exporters.js'
import { redoFields, sameValue, undoFields } from './areaGeometry/history.js'
import { NO_GUARD } from './useFlownGuard.js'

/** O que se diz junto dos botões do modo `mode`, e só nele. */
const NOTES = {
  mode: /** @type {string|null} */ (null),
  // o que correu mal
  error: /** @type {any} */ (null),
  // o resultado de uma importação: {n, same, others, rejected}
  imported: /** @type {any} */ (null),
  // modelos à espera de «Substituir» ou «Ficar com os dois»: {added, conflicts, rejected}
  pending: /** @type {any} */ (null),
}
const pickKeys = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
/** O que o KMZ de um sensor próprio declara: confirma-se em conjunto, e muda em conjunto. */
const CUSTOM_ENUMS = [
  'droneEnumValue',
  'droneSubEnumValue',
  'payloadEnumValue',
  'payloadSubEnumValue',
  'enumsConfirmed',
]
const pairOf = (d) => [d.aircraftId, d.payloadId]

/**
 * O hardware ao desfazer um modelo. A aeronave e o payload voltam juntos, e com
 * eles o que deles depende (o suporte, a versão do WPML que a aeronave levou
 * consigo); trocados depois de aplicar, ficam os de agora.
 * @param {any} now
 * @param {any} before
 * @param {any} given o que o modelo deixou
 */
export function undoHardware(now, before, given) {
  const out = { ...now }
  if (sameValue(pairOf(now.drone), pairOf(given.drone))) {
    const { payloadPositionIndex: at = 0, ...rest } = undoFields(
      { payloadPositionIndex: 0, ...now.drone },
      { payloadPositionIndex: 0, ...before.drone },
      { payloadPositionIndex: 0, ...given.drone },
    )
    out.drone = withPayloadPosition(rest, at)
    if (sameValue(now.wpmlChoice, given.wpmlChoice)) out.wpmlChoice = before.wpmlChoice
  }
  out.payloadTuning = undoFields(now.payloadTuning, before.payloadTuning, {
    [given.drone.payloadId]: given.payloadTuning[given.drone.payloadId],
  })
  if (sameValue(now.missionBattery, given.missionBattery))
    out.missionBattery = before.missionBattery
  const { custom } = given
  const enums = sameValue(pickKeys(now.custom, CUSTOM_ENUMS), pickKeys(custom, CUSTOM_ENUMS))
  out.custom = undoFields(
    now.custom,
    before.custom,
    pickKeys(
      custom,
      Object.keys(custom).filter((k) => enums || !CUSTOM_ENUMS.includes(k)),
    ),
  )
  return out
}
/** Quantos dos modelos dados são de outros modos: [[modo, quantos], …]. */
function countOthers(templates, mode) {
  const n = {}
  for (const tpl of templates) {
    const m = templateMode(tpl)
    if (m !== mode) n[m] = (n[m] ?? 0) + 1
  }
  return Object.entries(n)
}

/**
 * @param {object} args
 * @param {any} args.hw useHardware
 * @param {any} args.areaParams useAreaParams
 * @param {any} args.geom useAreaGeometry
 * @param {any} args.terrainState useTerrain
 * @param {any} args.safety
 * @param {(next: any) => void} args.setSafety
 * @param {any} args.modeMemory o que o outro modo tinha (modeMemory.js)
 * @param {(next: any) => void} args.setModeMemory
 * @param {any} args.face useFaceMission
 * @param {any} args.orbit useOrbitMission
 * @param {any} args.corridor useCorridorMission
 * @param {any} args.circular useCircularMission
 * @param {string} args.mode o modo aberto: 'geo' na Geofísica, senão o missionMode
 * @param {(mode: string) => void} args.showMode volta ao modo onde o modelo se aplicou
 * @param {number} [args.projectEpoch] o projecto em curso (useProjectSession): o aviso do
 *   modelo aplicado é dele, e não passa para outro que se abra
 * @param {any} [args.guard] a pergunta antes de pôr voos feitos por voar (useFlownGuard)
 */
export function useMissionTemplates({
  hw,
  areaParams,
  geom,
  terrainState,
  safety,
  setSafety,
  modeMemory,
  setModeMemory,
  face,
  orbit,
  corridor,
  circular,
  mode,
  showMode,
  projectEpoch = 0,
  guard = NO_GUARD,
}) {
  const { rawParams, setParams, askedSpeed } = areaParams
  const { split, applySettings, settingsStep, undoEdit, redoEdit, redoNext } = geom
  const { terrainFollow, setTerrainFollow } = terrainState
  const [store, setStore] = useState(() => loadTemplates(browserStorage()))
  // o último modelo aplicado: {token, epoch, mode, name, missingBattery}
  const [last, setApplied] = useState(/** @type {any} */ (null))
  const applied = last?.epoch === projectEpoch ? last : null
  // o último desfeito, enquanto for o passo que o Ctrl+Y refaz
  const [undone, setUndone] = useState(/** @type {any} */ (null))
  const [notes, setNotes] = useState(NOTES)
  const { error, imported, pending } = notes.mode === mode ? notes : NOTES
  const note = (what) => setNotes({ ...NOTES, mode, ...what })
  const clearMessages = useCallback(() => setNotes(NOTES), [])

  // o estado no momento de desfazer, que pode ser noutro modo e bem depois
  const live = useRef(/** @type {any} */ (null))
  // o que se acabou de desfazer: {was, after}, o estado de antes e, no efeito, o de depois
  const undoing = useRef(/** @type {any} */ (null))
  useEffect(() => {
    live.current = {
      hw,
      modeMemory,
      rawParams,
      split,
      terrainFollow,
      ring: geom.ring,
      safety,
      mode,
      last,
      configs: {
        face: face.faceConfig,
        orbit: orbit.orbitConfig,
        corridor: corridor.corridorConfig,
        circular: circular.circularConfig,
      },
    }
    if (undoing.current) undoing.current.after = live.current
    undoing.current = null
  })

  // o modo com configuração própria (null na Área e na Geofísica): a que está
  // escrita (`config`) e a que o plano usa (`inUse`)
  const own =
    {
      face: { config: face.faceConfig, set: face.setFaceConfig, inUse: face.faceConfig },
      orbit: { config: orbit.orbitConfig, set: orbit.setOrbitConfig, inUse: orbit.orbitConfig },
      corridor: {
        config: corridor.corridorConfig,
        set: corridor.setCorridorConfig,
        inUse: configInUse(
          corridor.corridorConfig,
          corridor.corridorAskedSpeed,
          corridor.corridorFlight,
        ),
      },
      circular: {
        config: circular.circularConfig,
        set: circular.setCircularConfig,
        inUse: configInUse(
          circular.circularConfig,
          circular.circularAskedSpeed,
          circular.circularFlight,
        ),
      },
    }[mode] ?? null
  /** Corre `fn`; uma recusa (do browser, do ficheiro) fica escrita no cartão. */
  const guarded = (fn) => {
    try {
      return fn()
    } catch (err) {
      note({ error: errorInfo(err) })
      return null
    }
  }

  const list = store.templates
    .filter((tpl) => templateMode(tpl) === mode)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

  const capture = (name) =>
    captureTemplate(name, {
      drone: hw.drone,
      custom: hw.custom,
      payloadTuning: hw.payloadTuning,
      battery: hw.missionBatteryType,
      usefulMin: hw.batteryOverridden ? hw.batteryMin : null,
      safety,
      ...(own
        ? { mode, config: own.inUse }
        : {
            // a velocidade que o painel mostra, já dentro dos limites da aeronave
            params: { ...rawParams, speed: askedSpeed },
            split,
            terrainFollow,
          }),
    })

  /** Grava a configuração corrente; 'exists' quando o nome já é de outro modelo. */
  const save = (name, replace = false) => {
    clearMessages()
    return guarded(() => {
      const next = saveTemplates(browserStorage(), [capture(name)], replace ? 'replace' : null)
      setStore(next)
      return next.conflicts.length ? 'exists' : 'saved'
    })
  }

  /** Refaz um modelo desfeito: o que desfazê-lo mudou volta, salvo o que se mudou depois. */
  const redo = ({ was, after }) => {
    const now = live.current
    /** O valor de antes de desfazer, se o de agora ainda for o de depois. */
    const back = (key) => (sameValue(now.hw[key], after.hw[key]) ? was.hw[key] : now.hw[key])
    const { setSplitParam } = geom
    now.hw.setDrone(back('drone'))
    now.hw.setWpmlChoice(back('wpmlChoice'))
    now.hw.setCustom(redoFields(now.hw.custom, was.hw.custom, after.hw.custom))
    now.hw.setPayloadTuning(
      redoFields(now.hw.payloadTuning, was.hw.payloadTuning, after.hw.payloadTuning),
    )
    now.hw.setMissionBattery(back('missionBattery'))
    if (own) own.set((c) => redoFields(c, was.configs[mode], after.configs[mode]))
    // as sobreposições do corredor, que a troca de sensor leva consigo
    if (mode !== 'corridor' && !sameValue(was.configs.corridor, after.configs.corridor))
      corridor.setCorridorConfig((c) => redoFields(c, was.configs.corridor, after.configs.corridor))
    now.hw.setOverlapMemory(back('overlapMemory'))
    setParams((p) => redoFields(p, was.rawParams, after.rawParams))
    setTerrainFollow(redoFields(now.terrainFollow, was.terrainFollow, after.terrainFollow))
    if (now.split.mode === after.split.mode)
      setSplitParam({ mode: was.split.mode, keptCells: was.split.keptCells })
    if (sameValue(now.modeMemory, after.modeMemory)) setModeMemory(was.modeMemory)
    setSafety((s) => redoFields(s, was.safety, after.safety))
    showMode(was.mode)
    setApplied(was.last)
  }

  /**
   * As sobreposições que a aeronave e o sensor do modelo levam consigo, como na troca à
   * mão (sensorOverlaps.js); null sem mudar de tipo. As que o modelo traz ficam as dele.
   */
  const overlapsWith = (next) =>
    swapOverlaps({
      from: overlapKind(hw.drone, hw.custom),
      to: overlapKind(next.drone, next.custom),
      params: rawParams,
      corridor: corridor.corridorConfig,
      memory: hw.overlapMemory,
    })

  /** Aplica um modelo; o que ele muda de uma vez pergunta-se de uma vez. */
  const apply = (tpl) => {
    clearMessages()
    const next = applyTemplate(
      tpl,
      {
        custom: hw.custom,
        payloadTuning: hw.payloadTuning,
        safety,
        params: rawParams,
        split,
        config: own?.config,
      },
      hw.equipment,
    )
    const { drone, custom, payloadTuning, battery } = next
    const swapped = overlapsWith(next)
    const change = {
      ...{ drone, custom, payloadTuning, missionBattery: battery, safety: next.safety },
      // o de um modo com configuração própria só mexe, nos parâmetros da área, nas
      // sobreposições, e só ao mudar o tipo de sensor
      ...(own
        ? swapped && { params: swapped.params }
        : { params: tpl.params, split: tpl.split, terrainFollow: { ...tpl.terrainFollow } }),
      ...(swapped?.corridor ? { corridor: swapped.corridor } : {}),
      ...(own ? { [mode]: tpl.config } : {}),
    }
    guard.ask(change, () => applyNow(tpl, next), { what: 'template' })
  }
  const applyNow = (tpl, next) => {
    const geo = mode === 'geo'
    const hardware = (h) =>
      pickKeys(h, ['drone', 'custom', 'payloadTuning', 'missionBattery', 'wpmlChoice'])
    // o que o modelo encontrou e o que deixou: desfazer repõe a diferença, e só
    // onde nada mudou depois
    const before = { ...hardware(hw), terrainFollow, splitMode: split.mode }
    const given = {
      ...next,
      missionBattery: next.battery,
      wpmlChoice: followWpml(hw.wpmlChoice, next.drone.aircraftId),
    }
    const config = own?.config ?? rawParams
    const swapped = overlapsWith(next)
    const lane = corridor.corridorConfig
    const token = applySettings(tpl.split ?? null, () => {
      const now = live.current
      /** @type {Record<string, any>} */
      let was = { ...hardware(now.hw), terrainFollow: now.terrainFollow }
      // desfeito do outro lado (a Geofísica, ou os outros modos): volta-se a este
      // como pelo menu, com o que ele tinha, e o outro fica na memória
      const swap = switchKind(
        {
          drone: now.hw.drone,
          params: now.rawParams,
          splitMode: now.split.mode,
          ...(now.split.keptCells ? { keptCells: true } : {}),
          terrainFollow: now.terrainFollow,
          battery: now.hw.missionBattery,
          areaRing: now.ring ?? [],
        },
        geo,
        now.modeMemory,
      )
      if (swap) {
        const back = swap.next
        was = {
          ...was,
          drone: back.drone,
          terrainFollow: back.terrainFollow,
          missionBattery: back.battery ?? was.missionBattery,
          wpmlChoice: followWpml(was.wpmlChoice, back.drone.aircraftId),
        }
        setParams((p) => ({ ...p, ...back.params }))
        // o modo da divisão é de cada lado: applySettings viu o do outro
        const kept = tpl.split && back.splitMode === tpl.split.mode
        geom.setSplitParam(
          kept ? { mode: before.splitMode, keptCells: split.keptCells } : splitOf(back),
        )
        setModeMemory(swap.memory)
      }
      const hwBack = undoHardware(was, before, given)
      now.hw.setDrone(hwBack.drone)
      // depois da aeronave, que leva consigo a versão do WPML (setDrone)
      now.hw.setWpmlChoice(hwBack.wpmlChoice)
      now.hw.setCustom(hwBack.custom)
      now.hw.setPayloadTuning(hwBack.payloadTuning)
      now.hw.setMissionBattery(hwBack.missionBattery)
      if (own) {
        own.set((c) => undoFields(c, config, tpl.config))
        if (swap) setTerrainFollow(was.terrainFollow)
      } else {
        setParams((p) => undoFields(p, config, tpl.params))
        setTerrainFollow(undoFields(was.terrainFollow, before.terrainFollow, tpl.terrainFollow))
      }
      // o sensor de antes volta com as sobreposições dele; trocado à mão depois, não
      if (
        swapped &&
        overlapKind(was.drone, was.custom) === overlapKind(next.drone, next.custom) &&
        overlapKind(hwBack.drone, hwBack.custom) === overlapKind(hw.drone, hw.custom)
      ) {
        setParams((p) => ({ ...p, ...pickKeys(rawParams, OVERLAP_KEYS) }))
        if (swapped.corridor || mode === 'corridor')
          corridor.setCorridorConfig((c) => ({ ...c, ...pickKeys(lane, OVERLAP_KEYS) }))
        now.hw.setOverlapMemory(hw.overlapMemory)
      }
      setSafety((s) => undoFields(s, safety, tpl.safety))
      showMode(mode)
      setApplied(null)
      setUndone(now.last)
      const change = { was: now, after: now }
      undoing.current = change
      return () => redo(change)
    })
    // como escolhido à mão: a aeronave leva a versão do WPML dela (setDrone)
    hw.setDrone(next.drone)
    hw.setCustom(next.custom)
    hw.setPayloadTuning(next.payloadTuning)
    hw.setMissionBattery(next.battery)
    if (own) own.set((c) => ({ ...c, ...tpl.config }))
    else {
      setParams((p) => ({ ...p, ...tpl.params }))
      setTerrainFollow({ ...tpl.terrainFollow })
    }
    if (swapped) {
      hw.setOverlapMemory(swapped.memory)
      if (own) setParams((p) => ({ ...p, ...swapped.params }))
      if (swapped.corridor && mode !== 'corridor')
        corridor.setCorridorConfig((c) => ({ ...c, ...swapped.corridor }))
    }
    setSafety(next.safety)
    setApplied({
      token,
      epoch: projectEpoch,
      mode,
      name: tpl.name,
      missingBattery: next.missingBattery,
    })
  }

  const remove = (tpl) => {
    clearMessages()
    guarded(() => setStore(deleteTemplate(browserStorage(), templateKey(tpl))))
  }

  const download = (templates, stem) =>
    downloadBlob(
      new Blob([templatesToJson(templates)], { type: 'application/json' }),
      `${stem}.json`,
    )

  const importList = (added, rejected, onConflict) =>
    guarded(() => {
      const next = saveTemplates(browserStorage(), added, onConflict)
      setStore(next)
      if (next.conflicts.length) note({ pending: { added, rejected, conflicts: next.conflicts } })
      else
        note({
          imported: {
            n: next.saved.length,
            // iguais a uns que já cá estavam
            same: added.length - next.saved.length,
            others: countOthers(next.saved, mode),
            rejected,
          },
        })
    })
  const importFile = async (file) => {
    if (!file) return
    clearMessages()
    try {
      checkTemplatesSize(file.size)
      const { templates, rejected } = templatesFromJson(await file.text())
      importList(
        templates,
        rejected.map((r) => r.error),
        null,
      )
    } catch (err) {
      note({ error: errorInfo(err) })
    }
  }

  return {
    mode,
    list,
    // os de todos os modos, para «Exportar todos»
    total: store.templates.length,
    // os gravados que esta versão não lê, e se o gravado não se leu de todo
    unread: store.rejected,
    corrupt: store.corrupt != null,
    /** Relê o browser: outro separador pode ter gravado entretanto. */
    refresh: () => setStore(loadTemplates(browserStorage())),
    /** Um nome livre para a configuração corrente; `nameOf` di-lo a partir dela. */
    suggestName: (nameOf) => {
      const tpl = capture('?')
      return freeTemplateName({ ...tpl, name: cleanTemplateName(nameOf(tpl)) }, store.templates)
    },
    save,
    apply,
    remove,
    exportOne: (tpl) => download([tpl], `${safeFileStem(tpl.name)}-modelo`),
    exportAll: () => download(store.templates, 'modelos-de-missao'),
    importFile,
    pending,
    resolvePending: (onConflict) => {
      const { added, rejected } = pending
      clearMessages()
      if (onConflict) importList(added, rejected, onConflict)
    },
    // só no modo em que se aplicou, e neste projecto; o Ctrl+Z desfá-lo de qualquer um
    applied: applied?.mode === mode ? applied : null,
    // o Ctrl+Z desfaz agora este modelo: o botão «Desfazer» faz o mesmo
    canUndo: Boolean(applied && settingsStep?.top && settingsStep.token === applied.token),
    undo: undoEdit,
    // e, desfeito, o Ctrl+Y refá-lo, com o botão «Refazer»
    undone:
      undone?.epoch === projectEpoch && undone.mode === mode && redoNext?.token === undone.token
        ? undone
        : null,
    redo: redoEdit,
    dismissApplied: () => setApplied(null),
    error,
    imported,
    clearMessages,
  }
}
