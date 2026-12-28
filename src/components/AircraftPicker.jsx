import { useId } from 'react'
import { useT } from '../i18n.jsx'
import {
  AIRCRAFT,
  PAYLOADS,
  aircraftLabel,
  aircraftOfKind,
  aircraftShortLabel,
  droneForAircraft,
  payloadDesc,
  payloadLabel,
  payloadPositionFor,
  payloadsOfKind,
  withPayloadPosition,
} from '../data/drones.js'
import MissionTemplates from './MissionTemplates.jsx'
import { Select, signedText } from './ModePanel.jsx'
import { Help } from './ui/Help.jsx'

// a escolha com outra aeronave vive com os dados (src/data/drones.js)
export { droneForAircraft }

/**
 * As opções da posição do payload da aeronave (só as que ela tem), com o
 * rótulo do suporte e o número que vai para o KMZ.
 * @param {{payloadPositions?: number[]}} aircraft
 * @param {(key: string) => string} t
 */
export function payloadPositionOptions(aircraft, t) {
  return (aircraft.payloadPositions ?? [0]).map((n) => (
    <option key={n} value={n}>
      {t(`cp.drone.position.${n}`)}
    </option>
  ))
}

/**
 * A escolha em poucas palavras, para o resumo da secção «Aeronave e sensor»:
 * o nome curto da aeronave, o payload e, com câmara, o intervalo do gimbal
 * (`detail` 'gimbal', na face e na órbita) ou a focal ('focal').
 * @param {(key: string, vars?: any) => string} t
 * @param {{aircraftId: string, payloadId: string}} drone
 * @param {{type: string, focalLength?: number}} sensor
 * @param {'gimbal'|'focal'} detail
 */
export function aircraftSummary(t, drone, sensor, detail) {
  const aircraft = AIRCRAFT[drone.aircraftId]
  const payload = PAYLOADS[drone.payloadId]
  // o nome curto do resumo do cartão 1 da área
  const name = aircraftShortLabel(aircraft, t)
  const camera = sensor?.type === 'camera'
  const extra = !camera
    ? null
    : detail === 'gimbal'
      ? payload.gimbalPitch &&
        t('mp.aircraft.gimbal', {
          min: signedText(payload.gimbalPitch.min),
          max: signedText(payload.gimbalPitch.max),
        })
      : Number.isFinite(sensor.focalLength) && t('mp.aircraft.focal', { f: sensor.focalLength })
  return [name, payloadLabel(payload, t), extra].filter(Boolean).join(' · ')
}

/**
 * Aeronave e sensor do projecto, no topo dos painéis da face, da órbita, do
 * corredor e do circular: a mesma escolha do cartão 1 da área (uma por
 * projecto), que antes só se mudava no separador Área — sem câmara, estes
 * modos ficavam sem fotos e sem maneira de a escolher.
 * `sensor` é o sensor resolvido (resolveSensor): o payload próprio é câmara
 * ou LiDAR conforme o editor do cartão 1 da área, que fica lá. Por cima, os
 * modelos de missão do modo (#168), como no cartão 1.
 * @param {{drone: {aircraftId: string, payloadId: string, payloadPositionIndex?: number},
 *   setDrone: (d: any) => void,
 *   sensor: {type: string, focalLength?: number}, lensMm?: number|null,
 *   setLens?: ((mm: number) => void)|null, templates?: any}} props
 */
export default function AircraftPicker({
  drone,
  setDrone,
  sensor,
  lensMm = null,
  setLens = null,
  templates = null,
}) {
  const t = useT()
  const descId = useId()
  const positionHintId = useId()
  const aircraft = AIRCRAFT[drone.aircraftId]
  const payload = PAYLOADS[drone.payloadId]
  // os sensores geofísicos voam-se no modo «Geofísica» (#135)
  const payloads = payloadsOfKind(aircraft, false)
  return (
    <div data-testid="aircraft-picker" className="flex flex-col gap-3">
      {templates && (
        <>
          <MissionTemplates templates={templates} />
          <div className="border-t border-slate-800" />
        </>
      )}
      <div className="flex flex-col gap-1.5">
        <Help about={t('cards.aircraft')} text={t('mp.aircraftShared')} align="top">
          <Select
            label={t('cards.aircraft')}
            value={drone.aircraftId}
            testId="aircraft-picker-aircraft"
            describedBy={descId}
            onChange={(v) => setDrone(droneForAircraft(drone, v))}
          >
            {aircraftOfKind(false).map((a) => (
              <option key={a.id} value={a.id}>
                {aircraftLabel(a, t)}
              </option>
            ))}
          </Select>
        </Help>
        {payloads.length > 1 && (
          <Select
            label={t('cp.drone.payload')}
            value={drone.payloadId}
            testId="aircraft-picker-payload"
            describedBy={descId}
            onChange={(v) => setDrone({ ...drone, payloadId: v })}
            className="mt-1.5"
          >
            {payloads.map((pid) => (
              <option key={pid} value={pid}>
                {payloadLabel(PAYLOADS[pid], t)}
              </option>
            ))}
          </Select>
        )}
        {/* a lente montada: só nos payloads que aceitam várias (a P1) */}
        {payload.lenses && setLens && (
          <Select
            label={t('cp.drone.lens')}
            value={String(lensMm ?? payload.focalLength)}
            testId="aircraft-picker-lens"
            describedBy={descId}
            onChange={(v) => setLens(Number(v))}
            className="mt-1.5"
          >
            {payload.lenses.map((mm) => (
              <option key={mm} value={mm}>
                {`${mm} mm`}
              </option>
            ))}
          </Select>
        )}
        {/* o suporte onde o payload está montado: só com mais do que um (M300, própria) */}
        {aircraft.payloadPositions.length > 1 && (
          <>
            <Select
              label={t('cp.drone.position')}
              value={String(payloadPositionFor(aircraft, drone.payloadPositionIndex))}
              testId="aircraft-picker-position"
              describedBy={positionHintId}
              onChange={(v) => setDrone(withPayloadPosition(drone, Number(v)))}
              className="mt-1.5"
            >
              {payloadPositionOptions(aircraft, t)}
            </Select>
            <p id={positionHintId} className="text-xs leading-normal text-slate-400">
              {t('cp.drone.positionHint')}
            </p>
          </>
        )}
        <p id={descId} className="text-xs leading-normal text-slate-400">
          {sensor?.type === 'camera'
            ? t('ap.camera', {
                camera: payloadDesc(payload, t),
                focal: sensor.focalLength,
                min: payload.gimbalPitch?.min ?? '—',
                max: payload.gimbalPitch?.max ?? '—',
              })
            : t('ap.noCamera', { desc: payloadDesc(payload, t) })}
          {payload.type === 'custom' && ` ${t('ap.custom')}`}
        </p>
      </div>
    </div>
  )
}
