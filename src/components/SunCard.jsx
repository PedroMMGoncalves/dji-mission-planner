/**
 * A janela de sol da missão (#187), por baixo das métricas: num botão, as
 * horas em que o sol está alto; aberto, a data, a altura mínima, a maior do dia
 * e a sombra. As horas são as deste aparelho. Só informa: não entra no
 * preflight nem no projecto. A altura escolhida fica neste aparelho.
 */
import { useId, useMemo, useState } from 'react'
import { useT } from '../i18n.jsx'
import {
  DEFAULT_SUN_LIMIT,
  SUN_LIMITS,
  localDate,
  localNoon,
  shadowPerMetre,
  sunWindow,
} from '../mission/sun.js'
import { CARD, ICON_BUTTON, Icon, PILL, useToggleFocus } from './MapOverlay.jsx'
import { fmtTime } from './StatsPanel.jsx'

const LIMIT_KEY = 'dji-mission-planner:sun-limit'

const SUN = (
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </>
)
const FIELD =
  'h-9 rounded-lg border border-slate-700 bg-field px-2 text-[12.5px] text-slate-100 outline-hidden scheme-dark focus-visible:border-sky-400'

const clock = (ms) => {
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}

function storedLimit() {
  try {
    const v = Number(localStorage.getItem(LIMIT_KEY))
    return SUN_LIMITS.includes(v) ? v : DEFAULT_SUN_LIMIT
  } catch {
    return DEFAULT_SUN_LIMIT
  }
}

/** @param {{lon: number, lat: number, totalS?: number|null}} props `totalS`: a operação inteira */
export default function SunCard({ lon, lat, totalS = null }) {
  const t = useT()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(() => localDate())
  const [limit, setLimit] = useState(storedLimit)
  const { ref, mark } = useToggleFocus(open)
  const noon = localNoon(date)
  const w = useMemo(
    () => (noon == null ? null : sunWindow(noon, [lon, lat], limit)),
    [noon, lon, lat, limit],
  )
  const span = w?.startMs != null ? `${clock(w.startMs)}–${clock(w.endMs)}` : null
  const toggle = () => {
    mark()
    setOpen(!open)
  }
  const chooseLimit = (v) => {
    setLimit(v)
    try {
      localStorage.setItem(LIMIT_KEY, String(v))
    } catch {
      /* sem armazenamento: fica só nesta sessão */
    }
  }
  if (!open)
    return (
      <button
        type="button"
        ref={ref}
        data-testid="sun-open"
        onClick={toggle}
        aria-expanded="false"
        title={t('sun.openTitle')}
        className={`pointer-events-auto flex-none ${PILL}`}
      >
        <Icon className="text-amber-300">{SUN}</Icon>
        {t('sun.title')}
        <span className="tabular-nums text-slate-400">· {span ?? t('sun.none')}</span>
        <Icon d="m6 9 6 6 6-6" className="text-slate-400" />
      </button>
    )
  const row = 'flex items-baseline justify-between gap-3 text-[12.5px]'
  return (
    <section
      data-testid="sun-card"
      aria-labelledby={`${id}-title`}
      className={`pointer-events-auto w-72 flex-none ${CARD}`}
    >
      <div className="flex items-center border-b border-slate-800 py-2 pl-3.5 pr-2">
        <h2 id={`${id}-title`} className="m-0 flex-1 text-[13.5px] font-semibold">
          {t('sun.title')}
        </h2>
        <button
          type="button"
          ref={ref}
          data-testid="sun-close"
          onClick={toggle}
          aria-expanded="true"
          aria-label={t('sun.close')}
          title={t('sun.close')}
          className={`h-8 w-8 ${ICON_BUTTON}`}
        >
          <Icon d="m18 15-6-6-6 6" />
        </button>
      </div>
      <div className="flex flex-col gap-2 px-3.5 py-3">
        <div className="flex items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-slate-400">
            {t('sun.date')}
            <input
              type="date"
              data-testid="sun-date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={FIELD}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            {t('sun.above')}
            <select
              data-testid="sun-limit"
              value={limit}
              onChange={(e) => chooseLimit(Number(e.target.value))}
              className={FIELD}
            >
              {SUN_LIMITS.map((v) => (
                <option key={v} value={v}>
                  {v}°
                </option>
              ))}
            </select>
          </label>
        </div>
        {w && w.maxDeg > 0 && (
          <>
            <div className={row}>
              <span className="text-slate-300">
                {t(w.reached ? 'sun.window' : 'sun.best', { deg: Math.round(w.limitDeg) })}
              </span>
              <strong data-testid="sun-window" className="font-semibold tabular-nums">
                {span ?? t('sun.allDay')}
              </strong>
            </div>
            <div className={row}>
              <span className="text-slate-300">{t('sun.max')}</span>
              <span className="tabular-nums">
                {t('sun.maxAt', { deg: w.maxDeg.toFixed(0), at: clock(w.noonMs) })}
              </span>
            </div>
            <div className={row}>
              <span className="text-slate-300">{t('sun.shadow')}</span>
              <span className="tabular-nums">
                {t('sun.shadowRange', {
                  a: shadowPerMetre(w.maxDeg).toFixed(1),
                  b: shadowPerMetre(w.limitDeg).toFixed(1),
                })}
              </span>
            </div>
            {!w.reached && (
              <p data-testid="sun-low" className="m-0 text-xs leading-snug text-amber-300">
                {t('sun.low', { deg: limit })}
              </p>
            )}
            {totalS > 0 && w.hours > 0 && totalS > w.hours * 3600 && (
              <p data-testid="sun-long" className="m-0 text-xs leading-snug text-amber-300">
                {t('sun.long', { op: fmtTime(totalS), win: fmtTime(w.hours * 3600) })}
              </p>
            )}
          </>
        )}
        {w && w.maxDeg <= 0 && <p className="m-0 text-xs text-amber-300">{t('sun.night')}</p>}
        <p className="m-0 text-xs leading-snug text-slate-400">{t('sun.note')}</p>
      </div>
    </section>
  )
}
