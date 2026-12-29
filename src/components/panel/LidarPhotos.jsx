// As fotografias da Zenmuse L3, nos parâmetros dela (cartão 1 do painel da área).
import { useId } from 'react'
import { pointCloudPhotos } from '../../mission/pointCloud.js'
import { PARAM_LIMITS } from '../../mission/defaults.js'
import { SelectChevron, selectInput } from '../Cards.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'

const [MIN, MAX] = PARAM_LIMITS.frontOverlap

/**
 * O tamanho e a sobreposição frontal das fotografias, com o intervalo e a sobreposição que
 * saem; quando o Pilot 2 não as programa tão juntas, a velocidade que as daria.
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
  const photos = pointCloudPhotos({
    altitudeM: params.altitude,
    speed,
    frontOverlapPct: params.frontOverlap,
  })
  // para baixo, para a sobreposição pedida chegar mesmo
  const slower = photos ? Math.floor(photos.maxSpeed * 10) / 10 : 0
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
          {photos &&
            t('cp.acq.photoResult', {
              v: Number(speed.toFixed(1)),
              s: photos.intervalS.toFixed(1),
              m: (photos.intervalS * speed).toFixed(1),
              pct: Math.round(photos.overlapPct),
            })}
        </p>
      </Help>
      {photos?.short && (
        <div className="col-span-2 flex flex-col items-start gap-2">
          <Notice testId="l3-photo-short">
            {t('cp.acq.photoShort', {
              pct: Math.round(photos.overlapPct),
              asked: Math.round(params.frontOverlap),
            })}{' '}
            {slower < speedRange.min && t('cp.acq.photoTooSlow', { v: speedRange.min })}
          </Notice>
          {slower >= speedRange.min && (
            <Button data-testid="l3-photo-slower" onClick={() => setParam('speed', slower)}>
              {t('cp.acq.photoSlow', { v: slower })}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
