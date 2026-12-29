import { useId, useState } from 'react'
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { dayCapacity } from '../mission/equipment.js'
import { SubSection } from './Cards.jsx'
import { buttonClass } from './ui/Button.jsx'
import { Help } from './ui/Help.jsx'

/**
 * O resultado da divisão, no cartão 4 (#177): quantos voos e de quantos minutos, os dias
 * com este equipamento, e o que não cabe na bateria. Como a divisão corta, o mínimo da
 * área, os hectares por bateria e o que fica por usar vão para o «?».
 * @param {{batteries: ReturnType<typeof import('../hooks/useSplitBatteries.js').useSplitBatteries>,
 *   hw: any, planOk: any, ops: any, usefulMin: number, minutes: number[], linked: boolean,
 *   how?: any}} props `minutes`: os de cada voo; `linked`: os voos ficam num só grupo; `how`:
 *   como a divisão em uso corta
 */
export function SplitResult({
  batteries: b,
  hw,
  planOk,
  ops,
  usefulMin,
  minutes,
  linked,
  how = null,
}) {
  const t = useT()
  if (!planOk)
    return (
      <Help about={t('bat.title')} text={how}>
        <p className="text-[13px] text-slate-400">{t('cards.sum.noPlan')}</p>
      </Help>
    )
  const { use, minimum, areaHa } = b
  const ha = (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(1))
  const capacity = dayCapacity(hw.missionBatteryType)
  // uma rota sem divisão que passa o tempo útil não gasta uma bateria só
  const whole = !use && ops?.longestFrac > 1
  const flights = use?.flights ?? 1
  const days = !whole && capacity > 0 ? Math.ceil(flights / capacity) : null
  const perBattery = use?.haPerBattery ?? (whole ? null : areaHa)
  const times = minutes.length > 0 ? minutes : ops ? [Math.round(ops.longest.timeS / 60)] : []
  const [a, z] = [Math.min(...times), Math.max(...times)]
  const figures = [
    minimum ? tCount(t, 'bat.min', minimum.batteries, { n: minimum.batteries }) : null,
    perBattery > 0
      ? t('bat.ha', { ha: ha(perBattery) })
      : whole && minimum?.exact > 0
        ? t('bat.haMax', { ha: ha(areaHa / Math.max(1, minimum.exact)) })
        : null,
  ].filter(Boolean)
  return (
    <div
      data-testid="split-batteries"
      data-flights={whole ? '' : flights}
      data-min={minimum?.batteries ?? ''}
      className="flex flex-col gap-1.5"
    >
      <Help
        about={t('bat.title')}
        text={
          <>
            {how}
            {figures.length > 0 && <p data-testid="split-figures">{figures.join(' · ')}.</p>}
            {use && (
              <p>
                {t('bat.use', {
                  p: Math.round(100 * use.usedFrac),
                  min: Math.round(use.unusedS / 60),
                })}
              </p>
            )}
            <p>{t('bat.help')}</p>
            <p>{t(b.measured ? 'bat.helpNoMin' : 'bat.helpMin')}</p>
          </>
        }
      >
        <p className="text-xl font-semibold leading-tight tabular-nums text-slate-100">
          {[
            tCount(t, 'stats.flightsN', flights, { n: flights }),
            days ? tCount(t, 'sets.days', days, { n: days }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {times.length > 0 && (
          <p
            data-testid="split-minutes"
            className="mt-1 text-[13px] leading-snug tabular-nums text-slate-300"
          >
            {flights === 1
              ? t('cp.split.oneFlight', { a })
              : a === z
                ? t('cp.split.eachFlight', { a })
                : t('cp.split.eachFlightRange', { a, z })}
            {linked && t('cp.split.linked')}
          </p>
        )}
      </Help>
      {(whole || use?.over > 0) && (
        <p data-testid="split-over" className="text-[12.5px] leading-relaxed text-amber-300">
          {whole
            ? t('bat.overWhole', { min: usefulMin })
            : tCount(t, 'bat.over', use.over, { n: use.over, min: usefulMin })}
        </p>
      )}
    </div>
  )
}

/**
 * As divisões lado a lado, numa caixa fechada: abri-la planeia cada uma. Escolher uma é um
 * clique e um passo do Ctrl+Z.
 * @param {{batteries: ReturnType<typeof import('../hooks/useSplitBatteries.js').useSplitBatteries>,
 *   geom: any, bases: any[], splitName: Record<string, string>}} props
 */
export function SplitComparison({ batteries: b, geom, bases, splitName }) {
  const t = useT()
  const noteId = useId()
  const [open, setOpen] = useState(false)
  const mode = geom.split.mode
  if (!b.canCompare) return null
  const toggle = () => {
    if (!open && !b.comparison) b.compare()
    setOpen(!open)
  }
  return (
    <SubSection title={t('bat.compare')} open={open} onToggle={toggle} testId="split-compare-box">
      {open && !b.comparison && (
        <>
          {/* o que mudou na missão deixou a comparação sem efeito */}
          <p id={noteId} className="text-xs leading-relaxed text-slate-300">
            {t('bat.stale')}
          </p>
          <button
            type="button"
            data-testid="split-compare"
            aria-describedby={noteId}
            onClick={b.compare}
            className={`${buttonClass('secondary', 'lg')} self-start`}
          >
            {t('bat.compareAgain')}
          </button>
        </>
      )}
      {b.comparison && (
        <>
          <table
            data-testid="split-comparison"
            aria-busy={b.comparing}
            className="w-full table-fixed border-collapse text-[12.5px] tabular-nums"
          >
            <thead className="text-[11.5px] text-slate-400">
              <tr>
                <th scope="col" className="py-1 text-left font-normal">
                  {t('bat.col.split')}
                </th>
                <th scope="col" className="w-[58px] py-1 text-right font-normal">
                  {t('bat.col.batteries')}
                </th>
                <th scope="col" className="w-[52px] py-1 text-right font-normal">
                  {t('bat.col.use')}
                </th>
                <th scope="col" className="w-[86px]">
                  <span className="sr-only">{t('bat.col.choose')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {b.comparison.map((r) => {
                const on = r.mode === mode
                const u = r.use
                const name = splitName[r.mode]
                return (
                  <tr
                    key={r.mode}
                    data-testid="split-option"
                    data-mode={r.mode}
                    data-flights={u?.flights ?? ''}
                    data-over={u?.over ?? ''}
                    className="border-t border-raised"
                  >
                    <th scope="row" className="py-1.5 pr-1 text-left font-medium text-slate-100">
                      {name}
                      {r.error && (
                        <span className="block text-xs font-normal text-amber-300">
                          {t('bat.noPlan')}
                        </span>
                      )}
                      {u?.over > 0 && (
                        <span className="block text-xs font-normal text-amber-300">
                          {tCount(t, 'bat.overShort', u.over, { n: u.over })}
                        </span>
                      )}
                    </th>
                    <td className="text-right text-slate-100">{u ? u.flights : '…'}</td>
                    <td className="text-right text-slate-200">
                      {u ? `${Math.round(100 * u.usedFrac)} %` : ''}
                    </td>
                    <td className="py-1 text-right">
                      <button
                        type="button"
                        aria-pressed={on}
                        disabled={!on && !u}
                        aria-label={t(on ? 'bat.inUseAria' : 'bat.chooseAria', { name })}
                        onClick={() => {
                          if (!on) geom.chooseSplit({ mode: r.mode })
                        }}
                        className={`${buttonClass('secondary', 'field')} px-2.5! ${
                          on ? 'border-sky-400/40! bg-sky-400/15 text-sky-300' : ''
                        }`}
                      >
                        {t(on ? 'bat.inUse' : 'bat.choose')}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!bases.length && (
            <p className="text-xs leading-relaxed text-slate-300">{t('bat.noBases')}</p>
          )}
          {b.cellsOff && (
            <p className="text-xs leading-relaxed text-slate-300">{t('bat.cellsOff')}</p>
          )}
        </>
      )}
    </SubSection>
  )
}
