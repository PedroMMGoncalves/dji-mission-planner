/**
 * Aeronave, payload e bateria da missão: a escolha do operador, as afinações
 * por payload, o equipamento da equipa (Configuração, guardado neste
 * aparelho) e o que daí sai para todos os modos — o sensor resolvido, os
 * enums WPML, o alcance visual, a zona de descolagem e o tempo útil por voo.
 * E a versão do WPML do projecto (o namespace que o Pilot 2 do comando lê),
 * que vai com os enums para a exportação de todos os modos.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AIRCRAFT,
  PAYLOADS,
  DEFAULT_CUSTOM_SENSOR,
  DEFAULT_SELECTION,
  aircraftLabel,
  payloadLensLabel,
  payloadPositionFor,
  lensOf,
  keptAcquisition,
  lidarAcquisition,
  withAcquisition,
} from '../data/drones.js'
import {
  aircraftEquipmentFor,
  loadEquipment,
  resolveMissionBattery,
  saveEquipment,
  vlosFor,
} from '../mission/equipment.js'
import { missionWpml } from '../mission/missionWpml.js'
import { NEW_WPML, followWpml, openWpml, pickWpml } from '../mission/wpmlChoice.js'
import { resolveSensor } from '../utils/geo.js'
import { browserStorage } from '../utils/browserStorage.js'
import { FOV_LIMITS_DEG } from '../mission/limits/params.js'

/** Sem bateria escolhida para a missão: vale a da Configuração. */
export const NO_MISSION_BATTERY = Object.freeze({
  aircraftId: /** @type {string|null} */ (null),
  batteryId: /** @type {string|null} */ (null),
  usefulMin: /** @type {number|null} */ (null),
})

export function useHardware({ t }) {
  // seleção de hardware: aeronave + payload (T1.1)
  const [drone, setDroneState] = useState(
    () =>
      /** @type {{aircraftId: string, payloadId: string, rtk?: boolean,
       *   payloadPositionIndex?: number}} */ ({
        ...DEFAULT_SELECTION,
      }),
  )
  const [custom, setCustom] = useState(DEFAULT_CUSTOM_SENSOR)
  // versão do namespace WPML dos dois ficheiros do KMZ, e se foi o piloto a
  // escolhê-la: por escolher, segue a aeronave (src/mission/wpmlChoice.js)
  const [wpmlChoice, setWpmlChoice] = useState(
    /** @type {import('../mission/wpmlChoice.js').WpmlChoice} */ (NEW_WPML),
  )
  const wpmlVersion = wpmlChoice.version
  // mudar de aeronave leva a versão do WPML
  const setDrone = useCallback((next) => {
    setWpmlChoice((w) => followWpml(w, next.aircraftId))
    setDroneState(next)
  }, [])
  /** A versão escolhida pelo piloto. */
  const setWpmlVersion = useCallback(
    (/** @type {string} */ v) => setWpmlChoice(pickWpml(v, drone.aircraftId)),
    [drone.aircraftId],
  )
  /** A de um projecto que se abre, depois da aeronave dele. */
  const openWpmlVersion = useCallback(
    (version, chosen, aircraftId) => setWpmlChoice(openWpml(version, chosen, aircraftId)),
    [],
  )
  // afinações por payload (T1.2): { [payloadId]: { effectiveFov, e os modos
  // de aquisição de um LiDAR que os tenha (lidarAcquisition) } }
  const [payloadTuning, setPayloadTuning] = useState(
    /** @type {Record<string, Record<string, any>>} */ ({}),
  )
  // as sobreposições que o outro tipo de sensor tinha (src/mission/sensorOverlaps.js)
  const [overlapMemory, setOverlapMemory] = useState(
    /** @type {import('../mission/sensorOverlaps.js').OverlapMemory|null} */ (null),
  )
  // Equipamento (Configuração): baterias com tempo útil, VLOS e zona de
  // descolagem por aeronave. Vive no browser, à parte do projecto.
  const [equipment, setEquipment] = useState(() => loadEquipment(browserStorage()))
  useEffect(() => {
    saveEquipment(browserStorage(), equipment)
  }, [equipment])
  // zona de descolagem das bases (Configuração): raio e desnível máximo
  const zoneConfig = useMemo(
    () => ({ radiusM: equipment.zoneRadiusM, maxReliefM: equipment.zoneMaxReliefM }),
    [equipment.zoneRadiusM, equipment.zoneMaxReliefM],
  )
  // bateria da missão: tipo e tempo útil acertado para o dia (null = o da
  // bateria); só vale para a aeronave em que foi escolhida
  const [missionBattery, setMissionBattery] = useState(NO_MISSION_BATTERY)

  const aircraftRef = useRef(null)
  const aircraft = AIRCRAFT[drone.aircraftId]
  const payload = PAYLOADS[drone.payloadId]
  // alcance visual da aeronave (Configuração): bases e blocos
  const vlosM = vlosFor(equipment, drone.aircraftId)
  // Escrito num efeito e não durante o render: mutar um ref no corpo do
  // componente é inseguro com renderização concorrente (React pode repetir ou
  // descartar o render). aircraftRef só é lido dentro de callbacks, por acção
  // do utilizador, sempre depois de o efeito ter corrido.
  useEffect(() => {
    aircraftRef.current = aircraft
  })
  const speedRange = aircraft.speedRange ?? { min: 1, max: 20 }

  // o suporte onde o payload está montado (0 nas aeronaves de um só)
  const payloadPositionIndex = payloadPositionFor(aircraft, drone.payloadPositionIndex)

  // a lente montada, nos payloads que aceitam várias (a P1)
  const lensMm = lensOf(payload, payloadTuning[drone.payloadId])
  const setLens = useCallback(
    (/** @type {number} */ mm, set = setPayloadTuning) => {
      const pid = drone.payloadId
      set((m) => ({ ...m, [pid]: { ...m[pid], lensMm: mm } }))
    },
    [drone.payloadId],
  )

  // rótulo composto para o relatório/checklist: a aeronave, o payload
  // quando a aeronave tem mais do que um montável, e o suporte quando tem
  // mais do que um (no campo, o payload tem de estar no suporte do KMZ)
  const hardwareLabel = [
    aircraft.payloads.length > 1
      ? `${aircraftLabel(aircraft, t)} + ${payloadLensLabel(payload, lensMm, t)}`
      : aircraftLabel(aircraft, t),
    aircraft.payloadPositions.length > 1
      ? t(`cp.drone.positionShort.${payloadPositionIndex}`)
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  // payload ativo com a afinação aplicada: um LiDAR pode voar com um corte
  // de trabalho do feixe (effectiveFov) mais estreito do que o nominal
  const effectiveFov = payloadTuning[drone.payloadId]?.effectiveFov ?? null
  // e, num LiDAR com modos de aquisição (a L3), com a taxa de impulsos
  // escolhida e o tecto de altura dessa taxa
  const tuning = payloadTuning[drone.payloadId] ?? null
  const activePayload = useMemo(() => withAcquisition(payload, tuning), [payload, tuning])
  const acquisition = useMemo(() => lidarAcquisition(payload, tuning), [payload, tuning])
  // `set`, aqui e em baixo: por onde o valor entra (os painéis passam o que pergunta antes
  // de perder voos feitos, useGuardedSettings)
  const setAcquisition = useCallback(
    (patch, set = setPayloadTuning) => {
      const pid = drone.payloadId
      set((m) => {
        const kept = keptAcquisition(PAYLOADS[pid], { ...m[pid], ...patch })
        return kept ? { ...m, [pid]: { ...m[pid], ...kept } } : m
      })
    },
    [drone.payloadId],
  )
  const sensor = useMemo(() => resolveSensor(activePayload, custom), [activePayload, custom])

  const setEffectiveFov = useCallback(
    (value, set = setPayloadTuning) => {
      set((m) => {
        const pid = drone.payloadId
        const nominal = PAYLOADS[pid]?.fov
        // clamp to ]5, nominal]; at (or above) nominal the override is removed
        if (!Number.isFinite(value) || !nominal || value >= nominal) {
          const { [pid]: _drop, ...rest } = m
          return rest
        }
        return { ...m, [pid]: { ...m[pid], effectiveFov: Math.max(FOV_LIMITS_DEG[0], value) } }
      })
    },
    [drone.payloadId],
  )

  // Tempo útil por voo efectivo (min): o acerto da missão, senão o da
  // bateria escolhida no equipamento. JÁ inclui a reserva de aterragem, por
  // isso entra em todo o lado como `batteryMin` com split.reservePct a 0
  // (blocos, lado do quadrado, preflight, resumo, circular).
  const {
    battery: missionBatteryType,
    usefulMin: batteryMin,
    overridden: batteryOverridden,
  } = resolveMissionBattery(equipment, drone.aircraftId, missionBattery)
  const setMissionBatteryId = useCallback(
    (batteryId, set = setMissionBattery) =>
      set({ aircraftId: drone.aircraftId, batteryId, usefulMin: null }),
    [drone.aircraftId],
  )
  // editar para o valor da bateria (ou um valor inválido) volta a segui-la
  const setUsefulMin = useCallback(
    (value, set = setMissionBattery) => {
      const id = missionBatteryType.id
      const own = missionBatteryType.usefulMin
      set({
        aircraftId: drone.aircraftId,
        batteryId: id,
        usefulMin:
          !Number.isFinite(value) || value <= 0 || value === own
            ? null
            : Math.min(120, Math.max(1, value)),
      })
    },
    [drone.aircraftId, missionBatteryType],
  )

  // Enums WPML: aeronave + payload; o editor custom substitui o enum do
  // payload sempre, e o da aeronave apenas quando a aeronave é CUSTOM
  // (num M300 com payload custom o droneEnumValue continua a ser o do M300);
  // a posição do payload e a versão do WPML são as escolhidas no projecto
  const wpml = useMemo(
    () =>
      missionWpml(aircraft, payload, custom, { payloadPositionIndex, wpmlVersion, acquisition }),
    [aircraft, payload, custom, payloadPositionIndex, wpmlVersion, acquisition],
  )

  // tipos de bateria da aeronave (selector da missão)
  const equipmentBatteries = aircraftEquipmentFor(equipment, drone.aircraftId).batteries

  return {
    drone,
    setDrone,
    custom,
    setCustom,
    payloadTuning,
    setPayloadTuning,
    overlapMemory,
    setOverlapMemory,
    equipment,
    setEquipment,
    zoneConfig,
    missionBattery,
    setMissionBattery,
    aircraftRef,
    aircraft,
    payload,
    vlosM,
    speedRange,
    hardwareLabel,
    lensMm,
    setLens,
    effectiveFov,
    activePayload,
    acquisition,
    setAcquisition,
    sensor,
    setEffectiveFov,
    missionBatteryType,
    batteryMin,
    batteryOverridden,
    setMissionBatteryId,
    setUsefulMin,
    wpml,
    wpmlVersion,
    setWpmlVersion,
    // com quem a decidiu: o que desfazer e refazer repõem
    wpmlChoice,
    setWpmlChoice,
    wpmlChosen: wpmlChoice.chosen,
    openWpmlVersion,
    equipmentBatteries,
  }
}
