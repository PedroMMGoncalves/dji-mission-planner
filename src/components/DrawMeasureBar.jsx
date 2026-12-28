/**
 * A barra das medidas de um desenho por acabar (#274), em baixo ao centro do
 * mapa, a partir do primeiro vértice: os campos da distância e do azimute (os
 * mesmos valores que se escrevem com o foco no mapa), «Pôr vértice», os ângulos
 * de 45°, o perímetro e a área até ao cursor e a distância à base mais próxima.
 * Num círculo, o raio só se lê: o campo dele é o do cartão da área.
 * Com os campos o desenho faz-se também sem rato. Os valores presos ficam a âmbar.
 * «Por coordenadas…» escreve o vértice seguinte, e é só o que há antes do primeiro.
 * Num rectângulo com a linha de base posta, o campo é o da profundidade.
 *
 * Recolhida (#280), fica só a distância e o azimute, e o que se escreve com o foco no mapa
 * continua a valer; a escolha fica até se fechar a página.
 */
import { useRef, useState, useSyncExternalStore } from 'react'
import { focusMap, nextOf, pulling, rectOf } from '../hooks/useDraftEntry.js'
import {
  areaText,
  azimuthText,
  draftTotals,
  hasTyped,
  nearestBase,
  radiusOf,
  shapeTotals,
  typedValue,
  worstBase,
} from '../mission/drawMeasure.js'
import { useT } from '../i18n.jsx'
import DrawCoordinates from './DrawCoordinates.jsx'
import { IconChevronDown } from './Icons.jsx'
import { FOCUS, ICON_BUTTON } from './MapOverlay.jsx'
import MapBar from './MapBar.jsx'
import SnapToggle from './SnapToggle.jsx'
import { Button } from './ui/Button.jsx'
import { Help } from './ui/Help.jsx'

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
 * Recolhe ou mostra a barra: sempre no mesmo sítio dela, para o foco não se perder.
 * Com `corner` fica ao canto, na linha dos totais, e não tira largura aos campos.
 */
function CollapseToggle({ store, collapsed, corner = false }) {
  const t = useT()
  return (
    <button
      type="button"
      data-testid="draw-collapse"
      aria-expanded={!collapsed}
      aria-label={t('draw.details')}
      title={t(collapsed ? 'draw.expand' : 'draw.collapse')}
      onClick={(e) => {
        store.set({ collapsed: !collapsed })
        // com o rato, o teclado volta ao desenho; com o teclado, o foco fica no botão
        if (e.detail > 0) focusMap()
      }}
      className={`h-7 w-7 flex-none ${
        collapsed ? '-my-0.5' : corner ? 'absolute right-2 bottom-2' : 'my-1'
      } ${ICON_BUTTON}`}
    >
      <IconChevronDown className={`h-4 w-4 ${collapsed ? 'rotate-180' : ''}`} />
    </button>
  )
}

/** O que fica à vista com a barra recolhida: as medidas de agora e o que as prende. */
function Pill({ s, next, rect, radiusM }) {
  const t = useT()
  const bit = (text, held = false) => (
    <b className={`font-semibold ${held ? LOCKED : 'text-slate-100'}`}>{text}</b>
  )
  const caught = (on) =>
    on && <> · {bit(t(on === 'vertex' ? 'draw.onVertex' : 'draw.onSide'), true)}</>
  const { d, a } = s.typed
  let body
  if (!s.vertices.length) body = t('draw.bar')
  else if (s.shape.circle)
    body = (
      <>
        {t('draw.radius')} {bit(d ? `${d} m` : `${radiusM.toFixed(1)} m`, d !== '')}
      </>
    )
  else if (pulling(s))
    body = (
      <>
        {t('draw.depthName')}{' '}
        {bit(d ? `${d} m` : rect ? `${rect.m.toFixed(1)} m` : '— m', d !== '')}
        {caught(rect?.on)}
      </>
    )
  else
    body = (
      <>
        {bit(d ? `${d} m` : next ? `${next.m.toFixed(1)} m` : '— m', d !== '')} ·{' '}
        {bit(a ? `${a}°` : next ? `${azimuthText(next.deg)}°` : '—°', a !== '' || next?.snapped)}
        {next?.snapped && <> · {bit(t('draw.snapped'), true)}</>}
        {caught(next?.on)}
      </>
    )
  return (
    <span data-testid="draw-pill" className="whitespace-nowrap text-[13px] tabular-nums">
      {body}
    </span>
  )
}

const FRAME = 'flex items-start gap-2'
const PILL_FRAME = 'flex items-center gap-2 py-1!'

/**
 * @param {Parameters<typeof DrawMeasureBar>[0] & {
 *   s: import('../hooks/useDraftEntry.js').DraftState,
 *   shape: import('../mission/drawMeasure.js').DraftShape}} props
 */
function Bar({ entry, bases, map, columnRef, near: site, onTyped, s, shape }) {
  const t = useT()
  const { store, place, placeAt, finish, flip, type } = entry
  const distanceRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const [byCoords, setByCoords] = useState(false)
  const last = s.vertices[s.vertices.length - 1] ?? null
  const coordsButton = (
    <Button aria-expanded={byCoords} onClick={() => setByCoords((v) => !v)}>
      {t('draw.coords')}
    </Button>
  )
  // num ecrã estreito, com os campos das coordenadas abertos a barra tapava um terço do
  // mapa: fica só com eles, e o botão que os fecha passa para a linha dos totais
  const folded = byCoords ? 'max-[1100px]:hidden' : ''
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
        // e num rectângulo, com a linha de base posta, falta só a profundidade
        if (shape.circle || (shape.rect && last)) focusMap()
        return null
      }}
    />
  )
  const { collapsed } = s
  const toggle = <CollapseToggle store={store} collapsed={collapsed} corner={last != null} />
  if (!last)
    return (
      <MapBar
        map={map}
        columnRef={columnRef}
        label={t('draw.bar')}
        testId="draw-start"
        className={collapsed ? PILL_FRAME : FRAME}
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          {collapsed ? (
            <Pill s={s} next={null} rect={null} radiusM={null} />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                {coordsButton}
                <SnapToggle store={store} />
              </div>
              {coords}
            </>
          )}
          {s.notice && (
            <p
              role="status"
              data-testid="draw-status"
              className={s.notice.fix ? LOCKED : 'sr-only'}
            >
              {t(s.notice.key, s.notice.vars)}
            </p>
          )}
        </div>
        {toggle}
      </MapBar>
    )

  const next = nextOf(s)
  const { circle, strip } = shape
  const pull = pulling(s)
  const rect = rectOf(s)
  const radiusM = circle ? radiusOf(s) : null
  const totals = rect
    ? draftTotals(rect.ring, true)
    : shapeTotals({ ...s, shape, radiusM }, next?.point)
  const near = rect
    ? worstBase(rect.far, bases)
    : nearestBase((!circle && next?.point) || last, bases)
  const unit = { d: 'm', a: '°' }
  const status = s.notice ? t(s.notice.key, s.notice.vars) : ''
  const said = (f) => (s.typed[f] === '' ? t('draw.free') : `${s.typed[f]} ${unit[f]}`)
  const typing = pull
    ? hasTyped(s)
      ? t('draw.typingDepth', { m: s.typed.d })
      : ''
    : circle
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
    <MapBar
      map={map}
      columnRef={columnRef}
      label={t('draw.bar')}
      testId="draw-measures"
      className={collapsed ? PILL_FRAME : ''}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        {collapsed ? (
          <Pill s={s} next={next} rect={rect} radiusM={radiusM} />
        ) : (
          <>
            {pull && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                {field('d', t('draw.depth'), rect?.m.toFixed(1))}
                <Button onClick={finish}>{t('cp.area.finish')}</Button>
                <Button onClick={flip} title={t('draw.flipTitle')}>
                  {t('draw.flip')}
                </Button>
                <SnapToggle store={store} />
              </div>
            )}
            {!circle && !pull && (
              <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${folded}`}>
                {field('d', t('draw.distance'), next?.m?.toFixed(1))}
                {field(
                  'a',
                  t('draw.azimuth'),
                  next?.deg == null ? undefined : azimuthText(next.deg),
                )}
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
            {!circle && !pull && coords}
            <Help
              about={t('draw.modelAbout')}
              text={t('draw.modelNote')}
              testId="draw-model"
              className="pr-9"
            >
              <div className="flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1">
                {!circle && !pull && byCoords && (
                  <button
                    type="button"
                    aria-expanded="true"
                    onClick={() => {
                      setByCoords(false)
                      focusMap()
                    }}
                    className={`h-7 rounded-lg border border-slate-700 px-2 text-xs font-medium text-slate-200 hover:bg-slate-800 min-[1101px]:hidden ${FOCUS}`}
                  >
                    {t('draw.coords')}
                  </button>
                )}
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
                  {totals?.areaM2 != null &&
                    total(t('draw.area'), areaText(totals.areaM2), 'draw-area')}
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
            </Help>
          </>
        )}
        <p
          role="status"
          data-testid="draw-status"
          className={s.notice?.fix ? `pr-9 ${LOCKED}` : 'sr-only'}
        >
          {status || typing}
        </p>
      </div>
      {toggle}
    </MapBar>
  )
}
