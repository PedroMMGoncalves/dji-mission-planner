/**
 * A barra das medidas de um desenho por acabar (#274), em baixo ao centro do
 * mapa, a partir do primeiro vértice: os campos da distância e do azimute (os
 * mesmos valores que se escrevem com o foco no mapa), «Pôr vértice», os ângulos
 * de 45°, o perímetro e a área até ao cursor e a distância à base mais próxima.
 * Num círculo, o raio só se lê: o campo dele é o do cartão da área.
 * Com os campos o desenho faz-se também sem rato. Os valores presos ficam a âmbar.
 * «Por coordenadas…» escreve o vértice seguinte, e é só o que há antes do primeiro.
 */
import { useRef, useState, useSyncExternalStore } from 'react'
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
import DrawCoordinates from './DrawCoordinates.jsx'
import { FOCUS } from './MapOverlay.jsx'
import MapBar from './MapBar.jsx'
import SnapToggle from './SnapToggle.jsx'
import { Button } from './ui/Button.jsx'

const LOCKED = 'text-[#fbbf24]'

/**
 * @param {{entry: ReturnType<typeof import('../hooks/useDraftEntry.js').useDraftEntry>,
 *   bases: Array<{label: string, color: string, point: number[], reachM: number|null}>,
 *   map: any,
 *   columnRef: {current: HTMLElement|null}, near: number[]|null, onTyped: (point: number[]) => void}} props `near`: onde se
 *   desenha, antes do primeiro vértice; `onTyped`: um vértice posto por coordenadas
 */
export default function DrawMeasureBar(props) {
  const { store } = props.entry
  const s = useSyncExternalStore(store.subscribe, store.get)
  // cada desenho começa com os campos das coordenadas fechados
  return s.shape ? <Bar {...props} s={s} shape={s.shape} /> : null
}

/**
 * @param {Parameters<typeof DrawMeasureBar>[0] & {
 *   s: import('../hooks/useDraftEntry.js').DraftState,
 *   shape: import('../mission/drawMeasure.js').DraftShape}} props
 */
function Bar({ entry, bases, map, columnRef, near: site, onTyped, s, shape }) {
  const t = useT()
  const { store, place, placeAt, finish, type } = entry
  const distanceRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const [byCoords, setByCoords] = useState(false)
  const last = s.vertices[s.vertices.length - 1] ?? null
  const coordsButton = (
    <Button aria-expanded={byCoords} onClick={() => setByCoords((v) => !v)}>
      {t('draw.coords')}
    </Button>
  )
  const coords = byCoords && (
    <DrawCoordinates
      near={last ?? site}
      onFinish={finish}
      onClose={() => setByCoords(false)}
      onPlace={(point) => {
        const problem = placeAt(point)
        if (problem) return problem
        onTyped(point)
        // num círculo só o centro é um vértice: o raio escreve-se no mapa
        if (shape.circle) focusMap()
        return null
      }}
    />
  )
  if (!last)
    return (
      <MapBar map={map} columnRef={columnRef} label={t('draw.bar')} testId="draw-start">
        <div className="flex flex-wrap items-center gap-3">
          {coordsButton}
          <SnapToggle store={store} />
        </div>
        {coords}
        {s.notice && (
          <p role="status" data-testid="draw-status" className={s.notice.fix ? LOCKED : 'sr-only'}>
            {t(s.notice.key, s.notice.vars)}
          </p>
        )}
      </MapBar>
    )

  const next = nextOf(s)
  const { circle, strip } = shape
  const radiusM = circle ? radiusOf(s) : null
  const totals = shapeTotals({ ...s, shape, radiusM }, next?.point)
  const near = nearestBase((!circle && next?.point) || last, bases)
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
    <MapBar map={map} columnRef={columnRef} label={t('draw.bar')} testId="draw-measures">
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
          <SnapToggle store={store} />
          {coordsButton}
        </div>
      )}
      {!circle && coords}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span
          className="flex flex-wrap gap-x-4 gap-y-1"
          title={
            circle || strip
              ? t('draw.zoneTotalsTitle')
              : shape.closed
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
    </MapBar>
  )
}
