/**
 * Modelos de missão (#163) ligados ao estado: a lista gravada no browser,
 * gravar, aplicar, apagar, exportar e importar. O que um modelo leva e a sua
 * validação estão em src/mission/missionTemplates.js; aqui só se lê e escreve
 * o estado do App. Aplicar é um passo do Ctrl+Z (geom.applySettings), que
 * repõe também o que fica fora da geometria.
 */
import { useCallback, useState } from 'react'
import {
  applyTemplate,
  captureTemplate,
  checkTemplatesSize,
  deleteTemplate,
  freeTemplateName,
  isGeoTemplate,
  loadTemplates,
  saveTemplates,
  templateKey,
  templatesFromJson,
  templatesToJson,
} from '../mission/missionTemplates.js'
import { errorInfo } from '../utils/appError.js'
import { browserStorage } from '../utils/browserStorage.js'
import { downloadBlob, safeFileStem } from '../utils/exporters.js'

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
 * @param {boolean} args.geo o modo aberto é a Geofísica
 * @param {() => void} args.showArea volta ao separador onde o modelo se aplicou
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
  geo,
  showArea,
}) {
  const { rawParams, setParams, speed } = areaParams
  const { split, applySettings, settingsStep, undoEdit } = geom
  const { terrainFollow, setTerrainFollow } = terrainState
  const [store, setStore] = useState(() => loadTemplates(browserStorage()))
  // o último modelo aplicado: {token, name, missingBattery}
  const [applied, setApplied] = useState(/** @type {any} */ (null))
  // o que correu mal, junto dos botões
  const [error, setError] = useState(/** @type {any} */ (null))
  // o resultado de uma importação: {n, same, otherMode, rejected}
  const [imported, setImported] = useState(/** @type {any} */ (null))
  // modelos à espera de «Substituir» ou «Ficar com os dois»: {added, conflicts, rejected}
  const [pending, setPending] = useState(/** @type {any} */ (null))

  const clearMessages = useCallback(() => {
    setError(null)
    setImported(null)
    setPending(null)
  }, [])
  /** Corre `fn`; uma recusa (do browser, do ficheiro) fica escrita no cartão. */
  const guarded = (fn) => {
    try {
      return fn()
    } catch (err) {
      setError(errorInfo(err))
      return null
    }
  }

  const list = store.templates
    .filter((tpl) => isGeoTemplate(tpl) === geo)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

  const capture = (name) =>
    captureTemplate(name, {
      drone: hw.drone,
      custom: hw.custom,
      payloadTuning: hw.payloadTuning,
      battery: hw.missionBatteryType,
      usefulMin: hw.batteryOverridden ? hw.batteryMin : null,
      // a velocidade que o painel mostra, já dentro dos limites da aeronave
      params: { ...rawParams, speed },
      split,
      terrainFollow,
      safety,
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
      { custom: hw.custom, payloadTuning: hw.payloadTuning, params: rawParams, split },
      hw.equipment,
    )
    const before = Object.fromEntries(Object.keys(tpl.params).map((k) => [k, rawParams[k]]))
    const { drone, custom, payloadTuning, missionBattery, wpmlVersion } = hw
    const token = applySettings(tpl.split, () => {
      hw.setDrone(drone)
      hw.setWpmlVersion(wpmlVersion)
      hw.setCustom(custom)
      hw.setPayloadTuning(payloadTuning)
      hw.setMissionBattery(missionBattery)
      setParams((p) => ({ ...p, ...before }))
      setTerrainFollow(terrainFollow)
      setSafety(safety)
      // desfeito a partir de outro modo, volta-se a este com o que ele tinha
      setModeMemory(modeMemory)
      showArea()
      setApplied(null)
    })
    // como escolhido à mão: a aeronave leva a versão do WPML dela (setDrone)
    hw.setDrone(next.drone)
    hw.setCustom(next.custom)
    hw.setPayloadTuning(next.payloadTuning)
    hw.setMissionBattery(next.battery)
    setParams((p) => ({ ...p, ...tpl.params }))
    setTerrainFollow(next.terrainFollow)
    setSafety(next.safety)
    setApplied({ token, name: tpl.name, missingBattery: next.missingBattery })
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
      if (next.conflicts.length) setPending({ added, rejected, conflicts: next.conflicts })
      else
        setImported({
          n: next.saved.length,
          // iguais a uns que já cá estavam
          same: added.length - next.saved.length,
          otherMode: next.saved.filter((tpl) => isGeoTemplate(tpl) !== geo).length,
          rejected,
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
      setError(errorInfo(err))
    }
  }

  return {
    geo,
    list,
    // os dos dois modos, para «Exportar todos»
    total: store.templates.length,
    // os gravados que esta versão não lê, e se o gravado não se leu de todo
    unread: store.rejected,
    corrupt: store.corrupt != null,
    /** Relê o browser: outro separador pode ter gravado entretanto. */
    refresh: () => setStore(loadTemplates(browserStorage())),
    suggestName: (base) => freeTemplateName(capture(base), store.templates),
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
    applied,
    // o Ctrl+Z desfaz agora este modelo: o botão «Desfazer» faz o mesmo
    canUndo: Boolean(applied && settingsStep?.top && settingsStep.token === applied.token),
    undo: undoEdit,
    dismissApplied: () => setApplied(null),
    error,
    imported,
    clearMessages,
  }
}
