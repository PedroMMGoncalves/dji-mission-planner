// O varrimento da Zenmuse L3: escolhe-se numa lista, cada forma com o desenho e o uso dela.
import { useId } from 'react'
import { Help } from '../ui/Help.jsx'

/** O desenho de cada forma, esquemático (24 × 24). */
const SHAPES = {
  linear: 'M3 5h18M3 9.7h18M3 14.3h18M3 19h18',
  star: 'M3 12h18M7.5 4.2l9 15.6M16.5 4.2l-9 15.6',
  nonRepetitive:
    'M12 12c-7-3-7-9 0-9s7 6 0 9c-7 3-7 9 0 9s7-6 0-9c3-7 9-7 9 0s-6 7-9 0c-3-7-9-7-9 0s6 7 9 0',
}

/**
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   modes: string[],
 *   value: string,
 *   onChange: (mode: string) => any,
 * }} props
 */
export default function ScanPicks({ t, modes, value, onChange }) {
  const id = useId()
  return (
    <div className="col-span-2 flex flex-col gap-2" data-testid="acq-scan">
      <Help about={t('cp.acq.scan')} text={t('cp.acq.scanHelp')} id={`${id}-help`}>
        <span id={`${id}-name`} className="block text-xs text-slate-400">
          {t('cp.acq.scan')}
        </span>
      </Help>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-help`}
        className="flex flex-col gap-1 rounded-[9px] border border-slate-800 bg-field p-[3px]"
      >
        {modes.map((m) => (
          <label
            key={m}
            data-testid={`acq-scan-${m}`}
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 transition-colors focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-sky-400 ${
              m === value ? 'bg-[#1E3A52]' : 'hover:bg-raised'
            }`}
          >
            <input
              type="radio"
              name={`${id}-scan`}
              value={m}
              checked={m === value}
              onChange={() => onChange(m)}
              aria-describedby={`${id}-${m}`}
              className="shrink-0 accent-sky-400"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-slate-100">
                {t(`cp.acq.scan.${m}`)}
              </span>
              <span id={`${id}-${m}`} className="block text-xs leading-snug text-slate-300">
                {t(`cp.acq.scanUse.${m}`)}
              </span>
            </span>
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden="true"
              className="shrink-0 text-slate-300"
            >
              <path d={SHAPES[m]} />
            </svg>
          </label>
        ))}
      </div>
    </div>
  )
}
