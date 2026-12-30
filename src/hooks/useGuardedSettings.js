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
import { FIELD_NAMES } from '../components/panel/correctedField.js'
import { flightLimits } from '../mission/flownLoss.js'
import { splitPatch } from '../mission/plannedSplit.js'
import { OVERLAP_KEYS, overlapKind, swapOverlaps } from '../mission/sensorOverlaps.js'
import { sameValue } from './areaGeometry/history.js'
import { carryChecklist, renameOf } from './missionRename.js'
import { useGuardedModes } from './useGuardedModes.js'

/** @typedef {Record<string, any>} Fields */

/**
 * O nome de cada campo na interface, para a pergunta o dizer como o painel o escreve: os
 * do projecto corrigido, salvo onde esses levam a unidade ou não distinguem o rótulo.
 */
const LABELS = {
  params: {
    ...FIELD_NAMES.params,
    altitude: 'cp.flight.altitudeRel',
    angle: 'cp.orientation.title',
    magCalFromPoint: 'cp.mag.calFromPoint',
    magCalSideM: 'cp.mag.calSide',
    magCalHeightM: 'cp.mag.calHeight',
  },
  // a divisão em si é o cartão, e não um campo: a frase do grupo
  split: { ...FIELD_NAMES.split, mode: null },
  terrainFollow: FIELD_NAMES.terrainFollow,
  safety: FIELD_NAMES.safety,
  corridor: FIELD_NAMES.corridorConfig,
  face: FIELD_NAMES.faceConfig,
  orbit: FIELD_NAMES.orbitConfig,
  circular: FIELD_NAMES.circularConfig,
}
/** Mudando vários de uma vez, ou um sem nome próprio, a frase do grupo (`flownMarks.what.…`). */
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
  corridor: 'params',
  face: 'params',
  orbit: 'params',
  circular: 'params',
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
  'corridor',
  'face',
  'orbit',
  'circular',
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
 * O que se muda, para a pergunta: o rótulo do campo, se for só um, ou a frase do grupo.
 * @param {string} group
 * @param {string[]} keys
 * @param {{terrainFollow?: {enabled?: boolean}}} [now] com o seguimento de terreno, a
 *   altura tem outro rótulo
 * @returns {{what: string, label?: string}}
 */
export function whatChanges(group, keys, now = {}) {
  const label = keys.length === 1 ? LABELS[group]?.[keys[0]] : null
  if (!label) return { what: WHAT_GROUP[group] }
  const above = group === 'params' && keys[0] === 'altitude' && now.terrainFollow?.enabled
  return { what: 'field', label: above ? 'cp.flight.altitudeTf' : label }
}

/**
 * @param {{guard: any, hw: any, areaParams: any, corridor?: any, face?: any, orbit?: any,
 *   circular?: any, geom: any, terrainState: any, safety: any,
 *   setSafety: (next: any) => void, missionName: string, setMissionName: (name: string) => void}} o
 * @returns {{hw: any, areaParams: any, corridor: any, face: any, orbit: any, circular: any,
 *   geom: any, terrainState: any,
 *   setSafety: (next: any) => void, setMissionName: (name: string) => void}} os mesmos
 *   objectos, com os setters que perguntam
 */
export function useGuardedSettings({
  guard,
  hw,
  areaParams,
  // o corredor pode ter sobreposições suas (useCorridorMission)
  corridor = null,
  // a face, a órbita e o circular têm os seus parâmetros à parte
  face = null,
  orbit = null,
  circular = null,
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
        corridor: corridor?.corridorConfig ?? null,
        face: face?.faceConfig ?? null,
        orbit: orbit?.orbitConfig ?? null,
        circular: circular?.circularConfig ?? null,
        overlapMemory: hw.overlapMemory,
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
        corridor: corridor?.setCorridorConfig ?? (() => {}),
        face: face?.setFaceConfig,
        orbit: orbit?.setOrbitConfig,
        circular: circular?.setCircularConfig,
        overlapMemory: hw.setOverlapMemory,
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

  /**
   * Muda um grupo: `value`, o valor novo ou a função que o dá; `what`: a frase da pergunta,
   * em vez da do campo ou do grupo; `cancel`: o que repõe o mapa.
   */
  const edit = useCallback(
    (
      /** @type {string} */ group,
      /** @type {any} */ value,
      /** @type {{run?: string|null, then?: () => void, what?: string|null, cancel?: () => void}} */ {
        run = null,
        then,
        what: named = null,
        cancel,
      } = {},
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
      /** @type {ReturnType<typeof whatChanges>} */
      const { what, label } = named ? { what: named } : whatChanges(group, keys, now)
      guard.ask(
        { [group]: byField && group !== 'equipment' ? pickKeys(next, keys) : next },
        (/** @type {boolean} */ asked, /** @type {boolean} */ carry = false) => {
          // a checklist vai antes do nome, para a missão já a encontrar lá
          let drop = carry ? carryChecklist(before, next) : null
          if (asked)
            live.current.pushSettings(
              () => {
                const was = live.current.now[group]
                restore(before)
                drop?.()
                // Ctrl+Y
                return () => {
                  if (carry && was === next) drop = carryChecklist(before, next)
                  restore(was)
                }
              },
              run,
              label ? { code: what, vars: { label } } : { code: what },
            )
          apply()
        },
        {
          run,
          what,
          label,
          cancel,
          rename: group === 'missionName' ? () => renameOf(before, next) : null,
        },
      )
    },
    [guard],
  )

  /**
   * A aeronave e o sensor, ou o sensor próprio. De uma câmara para um LiDAR, ou ao
   * contrário, vão com eles as sobreposições desse tipo (sensorOverlaps.js): uma só
   * pergunta e um só passo do Ctrl+Z.
   */
  const editSensor = useCallback(
    (/** @type {'drone'|'custom'} */ group, /** @type {any} */ value) => {
      const { now } = live.current
      const next = typeof value === 'function' ? value(now[group]) : value
      const then = { ...now, [group]: next }
      const swap = swapOverlaps({
        from: overlapKind(now.drone, now.custom),
        to: overlapKind(then.drone, then.custom),
        params: now.params,
        corridor: now.corridor,
        memory: now.overlapMemory,
      })
      if (!swap) {
        edit(group, value)
        return
      }
      /** O que a troca muda, com os valores de `from`. */
      const taken = (/** @type {Fields} */ from) => ({
        [group]: from[group],
        params: pickKeys(from.params, [...OVERLAP_KEYS]),
        ...(swap.corridor ? { corridor: pickKeys(from.corridor, [...OVERLAP_KEYS]) } : {}),
        overlapMemory: from.overlapMemory,
      })
      const put = (/** @type {Fields} */ v) => {
        const { set } = live.current
        set[group](v[group])
        set.params((/** @type {Fields} */ p) => ({ ...p, ...v.params }))
        if (v.corridor) set.corridor((/** @type {Fields} */ c) => ({ ...c, ...v.corridor }))
        set.overlapMemory(v.overlapMemory)
      }
      guard.ask(
        {
          ...{ [group]: next, params: swap.params },
          ...(swap.corridor ? { corridor: swap.corridor } : {}),
        },
        (/** @type {boolean} */ asked) => {
          if (asked)
            live.current.pushSettings(
              () => {
                const was = taken(live.current.now)
                put(taken(now))
                return () => put(was) // Ctrl+Y
              },
              null,
              { code: 'drone' },
            )
          put({
            [group]: next,
            params: swap.params,
            corridor: swap.corridor,
            overlapMemory: swap.memory,
          })
        },
        { what: 'drone' },
      )
    },
    [edit, guard],
  )

  const setters = useMemo(() => {
    const of = (/** @type {string} */ group) => (/** @type {any} */ value) => edit(group, value)
    return {
      params: of('params'),
      drone: (/** @type {any} */ value) => editSensor('drone', value),
      custom: (/** @type {any} */ value) => editSensor('custom', value),
      payloadTuning: of('payloadTuning'),
      missionBattery: of('missionBattery'),
      terrainFollow: of('terrainFollow'),
      safety: of('safety'),
      missionName: of('missionName'),
      split: of('split'),
    }
  }, [edit, editSensor])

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
    setLens: (/** @type {number} */ mm) => hw.setLens(mm, setters.payloadTuning),
    setEffectiveFov: (/** @type {number} */ v) => hw.setEffectiveFov(v, setters.payloadTuning),
    setMissionBatteryId: (/** @type {string} */ id) =>
      hw.setMissionBatteryId(id, setters.missionBattery),
    setUsefulMin: (/** @type {number} */ v) => hw.setUsefulMin(v, setters.missionBattery),
  }
  const guardedParams = {
    ...areaParams,
    setParams: setters.params,
    /** Um parâmetro, ou vários de uma vez (um objecto); `run`: setas seguidas; `then`: como em setEquipment. */
    setParam: (
      /** @type {string|Fields} */ key,
      /** @type {any} */ value,
      /** @type {{run?: string, then?: () => void}} */ how = {},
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
        ...splitPatch(s, typeof key === 'string' ? { [key]: value } : key),
      })),
  }
  const guardedModes = useGuardedModes({
    ...{ edit, corridor, face, orbit, circular },
    putBack: geom.zones?.putBack,
  })
  return {
    hw: guardedHw,
    areaParams: guardedParams,
    ...guardedModes,
    geom: guardedGeom,
    terrainState: { ...terrainState, setTerrainFollow: setters.terrainFollow },
    setSafety: setters.safety,
    setMissionName: setters.missionName,
  }
}
