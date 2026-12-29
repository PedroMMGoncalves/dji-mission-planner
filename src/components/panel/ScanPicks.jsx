// O varrimento da Zenmuse L3: as formas lado a lado, com o desenho e para que serve cada uma.
import { Segmented } from '../ui/Segmented.jsx'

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
  return (
    <div className="col-span-2 flex flex-col gap-2" data-testid="acq-scan">
      <Segmented
        caption
        label={t('cp.acq.scan')}
        help={t('cp.acq.scanHelp')}
        value={value}
        onChange={onChange}
        options={modes.map((m) => ({
          value: m,
          testId: `acq-scan-${m}`,
          className: 'min-h-14 py-1.5',
          label: (
            <span className="flex flex-col items-center gap-1">
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d={SHAPES[m]} />
              </svg>
              {t(`cp.acq.scan.${m}`)}
            </span>
          ),
        }))}
      />
      <p className="text-xs leading-relaxed text-slate-300" data-testid="acq-scan-use">
        {t(`cp.acq.scanUse.${value}`)}
      </p>
    </div>
  )
}
