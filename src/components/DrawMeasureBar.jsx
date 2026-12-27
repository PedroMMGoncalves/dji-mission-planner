/**
 * A barra das medidas de um desenho por acabar (#274), em baixo ao centro do
 * mapa, a partir do primeiro vértice: os campos da distância e do azimute (os
 * mesmos valores que se escrevem com o foco no mapa), «Pôr vértice», os ângulos
 * de 45°, o perímetro e a área até ao cursor e a distância à base mais próxima.
 * Num círculo, o raio só se lê: o campo dele é o do cartão da área.
 * Com os campos o desenho faz-se também sem rato. Os valores presos ficam a âmbar.
 */
import { useRef, useSyncExternalStore } from 'react'
import { focusMap, nextOf } from '../hooks/useDraftEntry.js'
import {
  azimuthText,
  hasTyped,
  nearestBase,
  radiusOf,
  shapeTotals,
  typedValue,
} from '../mission/drawMeasure.js'
import { useT } from '../i18n.jsx'
import { FOCUS } from './MapOverlay.jsx'
import { Button } from './ui/Button.jsx'

const LOCKED = 'text-[#fbbf24]'

/**
 * @param {{entry: ReturnType<typeof import('../hooks/useDraftEntry.js').useDraftEntry>,
 *   bases: Array<{label: string, color: string, point: number[], reachM: number|null}>}} props
 */
export default function DrawMeasureBar({ entry, bases }) {
  const t = useT()
  const { store, place, finish, type } = entry
  const s = useSyncExternalStore(store.subscribe, store.get)
  const distanceRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  if (!s.shape || s.vertices.length === 0) return null

  const next = nextOf(s)
  const { circle, strip } = s.shape
  const radiusM = circle ? radiusOf(s) : null
  const totals = shapeTotals({ ...s, shape: s.shape, radiusM }, next?.point)
  const near = nearestBase((!circle && next?.point) || s.vertices[s.vertices.length - 1], bases)
  const unit = { d: 'm', a: '°' }
  const status = s.notice ? t(s.notice.key, s.notice.vars) : ''
  const said = (f) => (s.typed[f] === '' ? t('draw.free') : `${s.typed[f]} ${unit[f]}`)
  const typing = circle
    ? hasTyped(s)
      ? t('draw.typingRadius', { r: s.typed.d })
      : ''
    : hasTyped(s) || s.field === 'a'
      ? t('draw.typing', {
          d: said('d'),
          a: said('a'),
          field: t(s.field === 'd' ? 'draw.fieldD' : 'draw.fieldA'),
        })
      : ''

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      // o Esc num campo só volta ao mapa; aí, outro cancela o desenho
      e.stopPropagation()
      focusMap()
    } else if (e.key === 'Enter' && !e.repeat) {
      e.preventDefault()
      if (!hasTyped(s)) finish()
      else if (place()) distanceRef.current?.focus()
    }
  }
  const field = (f, label, live) => {
    const bad = Number.isNaN(typedValue(f, s.typed[f]))
    const active = s.field === f
    return (
      <label className="flex items-center gap-2 text-xs text-slate-300">
        <span className="whitespace-nowrap">{label}</span>
        <input
          ref={f === 'd' ? distanceRef : undefined}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          data-testid={`draw-${f === 'd' ? 'distance' : 'azimuth'}`}
          data-active={active}
          aria-invalid={bad}
          value={s.typed[f]}
          placeholder={live}
          onFocus={() => store.set({ field: f })}
          onChange={(e) => type(f, e.target.value)}
          onKeyDown={onKeyDown}
          className={`h-9 w-[72px] rounded-lg border bg-field px-1.5 text-right text-sm font-semibold tabular-nums outline-hidden placeholder:font-medium placeholder:text-slate-400 focus:ring-1 focus:ring-sky-400 ${
            bad
              ? 'border-red-400 text-red-300'
              : `${active ? 'border-sky-400' : 'border-slate-700'} ${LOCKED}`
          }`}
        />
      </label>
    )
  }
  const areaText = (m2) => (m2 < 10000 ? `${Math.round(m2)} m²` : `${(m2 / 10000).toFixed(2)} ha`)
  const total = (label, value, testId, held = false) => (
    <span className="whitespace-nowrap">
      {label}{' '}
      <b
        data-testid={testId}
        className={`font-semibold tabular-nums ${held ? LOCKED : 'text-slate-100'}`}
      >
        {value}
      </b>
    </span>
  )
  const snapping = s.shift || s.snapOn
  return (
    <div
      role="group"
      aria-label={t('draw.bar')}
      data-testid="draw-measures"
      className="absolute bottom-[68px] left-1/2 z-1000 flex w-max max-w-[calc(100%-32px)] -translate-x-1/2 flex-col gap-1.5 rounded-[10px] border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
    >
      {!circle && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {field('d', t('draw.distance'), next?.m?.toFixed(1))}
          {field('a', t('draw.azimuth'), next?.deg == null ? undefined : azimuthText(next.deg))}
          <Button onClick={place}>{t('draw.place')}</Button>
          <button
            type="button"
            aria-pressed={s.snapOn}
            title={t('draw.snapTitle')}
            onClick={() => store.set({ snapOn: !s.snapOn })}
            className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors ${FOCUS} ${
              snapping
                ? `border-[#fbbf24]/60 bg-[#fbbf24]/10 ${LOCKED}`
                : 'border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {t('draw.snap')}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span
          className="flex flex-wrap gap-x-4 gap-y-1"
          title={
            circle || strip
              ? t('draw.zoneTotalsTitle')
              : s.shape.closed
                ? t('draw.totalsTitle')
                : undefined
          }
        >
          {circle &&
            total(
              t('draw.radius'),
              `${hasTyped(s) ? s.typed.d : radiusM.toFixed(1)} m`,
              'draw-radius',
              hasTyped(s),
            )}
          {totals &&
            total(
              t(totals.areaM2 == null || strip ? 'draw.length' : 'draw.perimeter'),
              `${totals.lengthM.toFixed(1)} m`,
              'draw-length',
            )}
          {totals?.areaM2 != null && total(t('draw.area'), areaText(totals.areaM2), 'draw-area')}
        </span>
        {near && (
          <span
            data-testid="draw-base"
            data-beyond={near.beyond}
            className={near.beyond ? 'font-semibold text-red-300' : ''}
          >
            {t(near.beyond ? 'draw.baseBeyond' : 'draw.base', {
              label: near.base.label,
              m: Math.round(near.m),
            })}
          </span>
        )}
      </div>
      <p role="status" data-testid="draw-status" className={s.notice?.fix ? LOCKED : 'sr-only'}>
        {status || typing}
      </p>
    </div>
  )
}
