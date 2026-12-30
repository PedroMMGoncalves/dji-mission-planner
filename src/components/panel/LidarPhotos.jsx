// As fotografias da Zenmuse L3, nos parâmetros dela (cartão 1 do painel da área).
import { useId, useRef } from 'react'
import { photoSpeedDown as down, pointCloudPhotos } from '../../mission/pointCloud.js'
import { PARAM_LIMITS } from '../../mission/defaults.js'
import { fileNumber } from '../../utils/units.js'
import { SelectChevron, selectInput } from '../Cards.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { byKeyboard } from '../ui/focus.js'
import { Units } from '../ui/Units.jsx'
import { Help } from '../ui/Help.jsx'
import { Segmented } from '../ui/Segmented.jsx'

const [MIN, MAX] = PARAM_LIMITS.frontOverlap
/** As sobreposições de que se diz a velocidade máxima (%). */
const SHOWN_PCT = [60, 70, 80]

/**
 * O tamanho e a sobreposição frontal das fotografias, com o intervalo e a sobreposição que
 * saem, e a velocidade máxima a que se obtém cada sobreposição a esta altura. Escolher uma
 * sobreposição calcula a velocidade, e o contrário (linkPhotoSpeed); o aviso é para uma missão que
 * já venha com as duas em desacordo.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   sizes: string[],
 *   size: string,
 *   onSize: (size: string) => any,
 *   params: any,
 *   setParam: (key: string, value: any) => any,
 *   speed: number,
 *   speedRange: {min: number, max: number},
 * }} props `speed`: a que se voa
 */
export default function LidarPhotos({
  t,
  sizes,
  size,
  onSize,
  params,
  setParam,
  speed,
  speedRange,
}) {
  const helpId = useId()
  const overlapRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const photos = pointCloudPhotos({
    altitudeM: params.altitude,
    speed,
    frontOverlapPct: params.frontOverlap,
  })
  const slower = photos ? down(photos.maxSpeed) : 0
  const reachable = slower >= speedRange.min
  const speeds = SHOWN_PCT.map((pct) => ({
    pct,
    max: pointCloudPhotos({ altitudeM: params.altitude, speed, frontOverlapPct: pct })?.maxSpeed,
  }))
  return (
    <div
      role="group"
      aria-label={t('cp.acq.photos')}
      data-testid="box-l3-fotos"
      className="col-span-2 grid grid-cols-2 items-end gap-3"
    >
      <Field label={t('cp.acq.photo')} unit={<SelectChevron />}>
        <select className={selectInput} value={size} onChange={(e) => onSize(e.target.value)}>
          {sizes.map((m) => (
            <option key={m} value={m}>
              {t(`cp.acq.photo.${m}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('cp.acq.photoOverlap')} unit="%">
        <NumberInput
          ref={overlapRef}
          className={fieldInput}
          testId="l3-photo-overlap"
          aria-describedby={helpId}
          value={params.frontOverlap}
          min={MIN}
          max={MAX}
          onChange={(v) => setParam('frontOverlap', v)}
        />
      </Field>
      {/* o «?» fica na linha do resultado: ao lado do campo, o texto abria em meia largura */}
      <Help
        about={t('cp.acq.photoOverlap')}
        text={t('cp.acq.photoOverlapHelp')}
        id={helpId}
        className="col-span-2"
      >
        <p className="text-xs leading-relaxed text-slate-300" data-testid="l3-photo-result">
          <Units>
            {photos &&
              (photos.short
                ? t(reachable ? 'cp.acq.photoReached' : 'cp.acq.photoReachedOnly', {
                    v: fileNumber(speed),
                    pct: Math.round(photos.overlapPct),
                    asked: Math.round(params.frontOverlap),
                    max: slower,
                  })
                : t('cp.acq.photoResult', {
                    v: fileNumber(speed),
                    s: photos.intervalS.toFixed(1),
                    m: (photos.intervalS * speed).toFixed(1),
                  }))}
          </Units>
        </p>
      </Help>
      {photos?.short && (
        <div className="col-span-2" data-testid="l3-photo-short">
          {reachable ? (
            <Button
              data-testid="l3-photo-slower"
              onClick={(e) => {
                if (byKeyboard(e)) overlapRef.current?.focus()
                setParam('speed', slower)
              }}
            >
              {t('cp.acq.photoSlow', { v: slower })}
            </Button>
          ) : (
            <p className="text-xs leading-relaxed text-slate-300">
              <Units>
                {t('cp.acq.photoTooSlow', {
                  v: speedRange.min,
                  asked: Math.round(params.frontOverlap),
                })}
              </Units>
            </p>
          )}
        </div>
      )}
      {photos && (
        <div className="col-span-2">
          <Segmented
            caption
            testId="l3-photo-speeds"
            label={t('cp.acq.photoSpeeds', { h: fileNumber(params.altitude) })}
            help={t('cp.acq.photoSpeedsHelp')}
            value={params.frontOverlap}
            onChange={(pct) => setParam('frontOverlap', pct)}
            options={speeds.map(({ pct, max }) => ({
              value: pct,
              testId: `l3-photo-speed-${pct}`,
              className: 'min-h-11',
              ariaLabel:
                down(max) < speedRange.min
                  ? `${pct} %, ${t('cp.acq.photoSpeedNone', { v: speedRange.min })}`
                  : undefined,
              label: (
                <>
                  <span className="block">{pct} %</span>
                  <span className="block">
                    {down(max) < speedRange.min
                      ? '—'
                      : t('cp.acq.photoSpeed', { v: Math.min(down(max), speedRange.max) })}
                  </span>
                </>
              ),
            }))}
          />
        </div>
      )}
    </div>
  )
}
