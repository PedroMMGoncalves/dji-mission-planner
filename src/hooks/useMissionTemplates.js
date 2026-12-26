/**
 * Modelos de missão (#163, #168) ligados ao estado: a lista gravada no browser,
 * gravar, aplicar, apagar, exportar e importar. O que um modelo leva e a sua
 * validação estão em src/mission/missionTemplates.js; aqui só se lê e escreve
 * o estado do App. Aplicar é um passo do Ctrl+Z (geom.applySettings), que
 * repõe também o que fica fora da geometria.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { PAYLOADS, isGeophysical } from '../data/drones.js'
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
import { MOSAIC_VERSION } from '../mission/project.js'
import { errorInfo } from '../utils/appError.js'
import { browserStorage } from '../utils/browserStorage.js'
import { downloadBlob, safeFileStem } from '../utils/exporters.js'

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
}) {
  const { rawParams, setParams, speed } = areaParams
  const { split, applySettings, settingsStep, undoEdit } = geom
  const { terrainFollow, setTerrainFollow } = terrainState
  const [store, setStore] = useState(() => loadTemplates(browserStorage()))
  // o último modelo aplicado: {token, mode, name, missingBattery}
  const [applied, setApplied] = useState(/** @type {any} */ (null))
  const [notes, setNotes] = useState(NOTES)
  const { error, imported, pending } = notes.mode === mode ? notes : NOTES
  const note = (what) => setNotes({ ...NOTES, mode, ...what })
  const clearMessages = useCallback(() => setNotes(NOTES), [])

  // o estado no momento de desfazer, que pode ser noutro modo e bem depois
  const live = useRef(/** @type {any} */ (null))
  useEffect(() => {
    live.current = { drone: hw.drone, modeMemory }
  }, [hw.drone, modeMemory])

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
          corridor.corridorSpeed,
          corridor.corridorFlight,
        ),
      },
      circular: {
        config: circular.circularConfig,
        set: circular.setCircularConfig,
        inUse: configInUse(
          circular.circularConfig,
          circular.circularSpeed,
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
            params: { ...rawParams, speed },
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
    // o que o modelo muda, e só isso: o que se desenhou depois não se perde
    const before = pickKeys(own?.config ?? rawParams, Object.keys(tpl.config ?? tpl.params))
    const { drone, custom, payloadTuning, missionBattery, wpmlVersion } = hw
    const geo = mode === 'geo'
    const token = applySettings(tpl.split ? { ...tpl.split, mosaic: MOSAIC_VERSION } : null, () => {
      // desfeito do outro lado (a Geofísica, ou os outros modos), os
      // parâmetros deste estão na memória dele, com o que mudou entretanto
      const now = live.current
      const back = isGeophysical(PAYLOADS[now.drone.payloadId]) === geo ? null : now.modeMemory
      hw.setDrone(drone)
      hw.setWpmlVersion(wpmlVersion)
      hw.setCustom(custom)
      hw.setPayloadTuning(payloadTuning)
      hw.setMissionBattery(missionBattery)
      if (back) setParams((p) => ({ ...p, ...back.params }))
      if (own) {
        own.set((c) => ({ ...c, ...before }))
        if (back) {
          geom.setSplitParam('mode', back.splitMode)
          setTerrainFollow(back.terrainFollow)
        }
      } else {
        setParams((p) => ({ ...p, ...before }))
        setTerrainFollow(terrainFollow)
      }
      setSafety((s) => ({ ...s, ...pickKeys(safety, Object.keys(tpl.safety)) }))
      // desfeito a partir de outro modo, volta-se a este com o que ele tinha
      setModeMemory(modeMemory)
      showMode(mode)
      setApplied(null)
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
    setSafety(next.safety)
    setApplied({ token, mode, name: tpl.name, missingBattery: next.missingBattery })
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
    // só no modo em que se aplicou; o Ctrl+Z desfá-lo de qualquer um
    applied: applied?.mode === mode ? applied : null,
    // o Ctrl+Z desfaz agora este modelo: o botão «Desfazer» faz o mesmo
    canUndo: Boolean(applied && settingsStep?.top && settingsStep.token === applied.token),
    undo: undoEdit,
    dismissApplied: () => setApplied(null),
    error,
    imported,
    clearMessages,
  }
}
