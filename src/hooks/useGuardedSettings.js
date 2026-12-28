/**
 * Os parâmetros da missão como os painéis os mudam (#279): com voos feitos, uma mudança
 * que os ponha por voar pergunta antes (useFlownGuard). Passam todos por aqui — os
 * parâmetros do voo, a divisão, a aeronave e o sensor, a bateria, a Configuração, o
 * seguimento de terreno, a segurança e o nome da missão — e só daqui saem para a
 * interface; quem repõe ou abre um projecto (o Ctrl+Z, «Abrir», «Repor tudo») usa os de
 * origem. Os modelos e a troca de separador, que mudam vários de uma vez, perguntam
 * eles próprios, uma só vez.
 *
 * O que se confirma fica num passo do Ctrl+Z, para as marcas poderem voltar; uma mudança
 * que não perde voos feitos não entra no histórico, como sempre.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { flightLimits } from '../mission/flownLoss.js'
import { sameValue } from './areaGeometry/history.js'

/** @typedef {Record<string, any>} Fields */

/** O que se muda, por campo: a chave da frase da pergunta (`flownMarks.what.…`). */
const WHAT = {
  altitude: 'altitude',
  speed: 'speed',
  angle: 'angle',
  spacingMode: 'spacing',
  manualSpacing: 'spacing',
  sideOverlap: 'overlap',
  frontOverlap: 'overlap',
  bufferPct: 'margin',
  overshoot: 'margin',
  magCutS: 'margin',
  magMargin: 'margin',
  magMarginM: 'margin',
  crosshatch: 'crosshatch',
  includeNadir: 'crosshatch',
  tieLine: 'control',
  magControlEvery: 'control',
  magOverlapLines: 'control',
  magCornerControl: 'control',
  magReciprocal: 'control',
  magCalibration: 'calibration',
  magCalFromPoint: 'calibration',
  magCalSideM: 'calibration',
  magCalHeightM: 'calibration',
  noFlyMarginM: 'zoneMargin',
}
/** E por grupo, quando o campo não tem a sua. */
const WHAT_GROUP = {
  params: 'params',
  split: 'split',
  drone: 'drone',
  custom: 'drone',
  payloadTuning: 'drone',
  missionBattery: 'battery',
  equipment: 'equipment',
  terrainFollow: 'terrain',
  safety: 'safety',
  missionName: 'name',
}

/** Os grupos em que cada campo se muda e se repõe por si; os outros são um valor inteiro. */
const BY_FIELD = new Set([
  'params',
  'split',
  'custom',
  'payloadTuning',
  'equipment',
  'terrainFollow',
  'safety',
])

/** Os campos que `next` tem diferentes de `now`. */
const changedKeys = (/** @type {Fields} */ now, /** @type {Fields} */ next) =>
  [...new Set([...Object.keys(now), ...Object.keys(next)])].filter(
    (k) => !sameValue(now[k], next[k]),
  )
const pickKeys = (/** @type {Fields} */ o, /** @type {string[]} */ keys) =>
  Object.fromEntries(keys.map((k) => [k, o[k]]))
/** `now` com os campos dados; um que não existia sai. */
const withFields = (/** @type {Fields} */ now, /** @type {Fields} */ fields) =>
  Object.fromEntries(Object.entries({ ...now, ...fields }).filter(([, v]) => v !== undefined))

/**
 * A chave da frase de uma mudança: a do campo, se todos os que mudam tiverem a mesma.
 * @param {string} group
 * @param {string[]} keys
 */
export function whatChanges(group, keys) {
  const all = new Set(keys.map((k) => WHAT[k] ?? WHAT_GROUP[group]))
  return all.size === 1 ? [...all][0] : WHAT_GROUP[group]
}

/**
 * @param {{guard: any, hw: any, areaParams: any, geom: any, terrainState: any, safety: any,
 *   setSafety: (next: any) => void, missionName: string, setMissionName: (name: string) => void}} o
 * @returns {{hw: any, areaParams: any, geom: any, terrainState: any,
 *   setSafety: (next: any) => void, setMissionName: (name: string) => void}} os mesmos
 *   objectos, com os setters que perguntam
 */
export function useGuardedSettings({
  guard,
  hw,
  areaParams,
  geom,
  terrainState,
  safety,
  setSafety,
  missionName,
  setMissionName,
}) {
  // o estado e os setters de agora: desfazer pode vir bem depois
  const live = useRef(/** @type {any} */ (null))
  useEffect(() => {
    live.current = {
      now: {
        params: areaParams.rawParams,
        split: geom.split,
        drone: hw.drone,
        custom: hw.custom,
        payloadTuning: hw.payloadTuning,
        missionBattery: hw.missionBattery,
        equipment: hw.equipment,
        terrainFollow: terrainState.terrainFollow,
        safety,
        missionName,
      },
      set: {
        params: areaParams.setParams,
        split: geom.setSplitFields,
        drone: hw.setDrone,
        custom: hw.setCustom,
        payloadTuning: hw.setPayloadTuning,
        missionBattery: hw.setMissionBattery,
        equipment: hw.setEquipment,
        terrainFollow: terrainState.setTerrainFollow,
        safety: setSafety,
        missionName: setMissionName,
      },
      pushSettings: geom.pushSettings,
    }
  })

  /** Muda um grupo: `value`, o valor novo ou a função que o dá. */
  const edit = useCallback(
    (
      /** @type {string} */ group,
      /** @type {any} */ value,
      /** @type {{run?: string|null, then?: () => void}} */ { run = null, then } = {},
    ) => {
      const { now, set } = live.current
      const before = now[group]
      const next = typeof value === 'function' ? value(before) : value
      const byField = BY_FIELD.has(group)
      const keys = byField ? changedKeys(before, next) : []
      const apply = () => {
        set[group](value)
        then?.()
      }
      // o mesmo valor, ou o que na Configuração não chega ao plano (um nome, os conjuntos)
      const idle =
        sameValue(before, next) ||
        (group === 'equipment' &&
          sameValue(flightLimits(now), flightLimits({ ...now, equipment: next })))
      if (idle) {
        apply()
        return
      }
      const restore = (/** @type {any} */ value) =>
        live.current.set[group](
          byField ? (/** @type {Fields} */ v) => withFields(v, pickKeys(value, keys)) : value,
        )
      guard.ask(
        { [group]: byField && group !== 'equipment' ? pickKeys(next, keys) : next },
        (/** @type {boolean} */ asked) => {
          if (asked)
            live.current.pushSettings(() => {
              const was = live.current.now[group]
              restore(before)
              return () => restore(was) // Ctrl+Y
            }, run)
          apply()
        },
        { run, what: whatChanges(group, keys) },
      )
    },
    [guard],
  )

  const setters = useMemo(() => {
    const of = (/** @type {string} */ group) => (/** @type {any} */ value) => edit(group, value)
    return {
      params: of('params'),
      drone: of('drone'),
      custom: of('custom'),
      payloadTuning: of('payloadTuning'),
      missionBattery: of('missionBattery'),
      terrainFollow: of('terrainFollow'),
      safety: of('safety'),
      missionName: of('missionName'),
      split: of('split'),
    }
  }, [edit])

  const guardedHw = {
    ...hw,
    setDrone: setters.drone,
    setCustom: setters.custom,
    setPayloadTuning: setters.payloadTuning,
    setMissionBattery: setters.missionBattery,
    /** `then`: o que se segue, se a mudança se fizer. */
    setEquipment: (/** @type {any} */ value, /** @type {(() => void)|undefined} */ then) =>
      edit('equipment', value, { then }),
    setAcquisition: (/** @type {any} */ patch) => hw.setAcquisition(patch, setters.payloadTuning),
    setEffectiveFov: (/** @type {number} */ v) => hw.setEffectiveFov(v, setters.payloadTuning),
    setMissionBatteryId: (/** @type {string} */ id) =>
      hw.setMissionBatteryId(id, setters.missionBattery),
    setUsefulMin: (/** @type {number} */ v) => hw.setUsefulMin(v, setters.missionBattery),
  }
  const guardedParams = {
    ...areaParams,
    setParams: setters.params,
    /** Um parâmetro, ou vários de uma vez (um objecto); `run`: setas seguidas. */
    setParam: (
      /** @type {string|Fields} */ key,
      /** @type {any} */ value,
      /** @type {{run?: string}} */ how = {},
    ) => areaParams.setParam(key, value, (/** @type {any} */ v) => edit('params', v, how)),
    applyPreset: (/** @type {string} */ id) => areaParams.applyPreset(id, setters.params),
    setAltitudeFromGsd: (/** @type {number} */ v) =>
      areaParams.setAltitudeFromGsd(v, setters.params),
  }
  const guardedGeom = {
    ...geom,
    /** Um campo da divisão, ou vários de uma vez (um objecto). */
    setSplitParam: (/** @type {string|Fields} */ key, /** @type {any} */ value) =>
      setters.split((/** @type {Fields} */ s) => ({
        ...s,
        ...(typeof key === 'string' ? { [key]: value } : key),
      })),
  }
  return {
    hw: guardedHw,
    areaParams: guardedParams,
    geom: guardedGeom,
    terrainState: { ...terrainState, setTerrainFollow: setters.terrainFollow },
    setSafety: setters.safety,
    setMissionName: setters.missionName,
  }
}
