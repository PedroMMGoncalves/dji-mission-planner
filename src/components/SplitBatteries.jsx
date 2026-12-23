import { useSplitBatteries } from '../hooks/useSplitBatteries.js'
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { dayCapacity } from '../mission/equipment.js'
import { buttonClass } from './ui/Button.jsx'
import { Help } from './ui/Help.jsx'

/**
 * A divisão em baterias (#177), no cartão 4: os voos de agora, o mínimo que a
 * área pede, os hectares por bateria e os dias com este equipamento; e, a
 * pedido, as divisões lado a lado. Escolher uma é um clique e um passo do
 * Ctrl+Z.
 * @param {{hw: any, areaParams: any, geom: any, terrainState: any, area: any, bases: any[], ops: any,
 *   splitName: Record<string, string>, active: boolean}} props
 */
export default function SplitBatteries({
  hw,
  areaParams,
  geom,
  terrainState,
  area,
  bases,
  ops,
  splitName,
  active,
}) {
  const t = useT()
  const b = useSplitBatteries({ hw, areaParams, geom, terrainState, area, bases, active })
  const mode = geom.split.mode
  if (!area.planOk) return null
  const { use, minimum, areaHa } = b
  const ha = (v) => (v >= 100 ? v.toFixed(0) : v.toFixed(1))
  const capacity = dayCapacity(hw.missionBatteryType)
  // uma rota sem divisão que passa o tempo útil não é «1 voo»
  const whole = !use && ops?.longestFrac > 1
  const flights = use?.flights ?? (whole ? null : 1)
  const days = flights && capacity > 0 ? Math.ceil(flights / capacity) : null
  const perBattery = use?.haPerBattery ?? (whole ? null : areaHa)
  const parts = [
    flights ? tCount(t, 'stats.flightsN', flights, { n: flights }) : t('bat.noSplit'),
    minimum ? t('bat.min', { n: minimum.batteries }) : null,
    perBattery > 0
      ? t('bat.ha', { ha: ha(perBattery) })
      : whole && minimum?.exact > 0
        ? t('bat.haMax', { ha: ha(areaHa / Math.max(1, minimum.exact)) })
        : null,
    days ? tCount(t, 'sets.days', days, { n: days }) : null,
  ].filter(Boolean)
  return (
    <div
      data-testid="split-batteries"
      data-flights={flights ?? ''}
      data-min={minimum?.batteries ?? ''}
      className="flex flex-col gap-2 rounded-[9px] border border-slate-800 bg-sunken px-3 py-2.5"
    >
      <Help
        about={t('bat.title')}
        text={
          <>
            <p>{t('bat.help')}</p>
            <p className="mt-1.5">{t(b.measured ? 'bat.helpNoMin' : 'bat.helpMin')}</p>
          </>
        }
      >
        <p className="text-[12.5px] font-medium tabular-nums leading-relaxed text-slate-100">
          {parts.join(' · ')}
        </p>
      </Help>
      {use && (
        <p className="text-xs tabular-nums leading-relaxed text-slate-400">
          {t('bat.use', {
            p: Math.round(100 * use.usedFrac),
            min: Math.round(use.unusedS / 60),
          })}
        </p>
      )}
      {use?.over > 0 && (
        <p className="text-xs leading-relaxed text-amber-300">
          {tCount(t, 'bat.over', use.over, { n: use.over })}
        </p>
      )}
      {b.canCompare && !b.comparison && (
        <button
          type="button"
          data-testid="split-compare"
          onClick={b.compare}
          className={`${buttonClass('secondary', 'field')} self-start px-3.5`}
        >
          {t('bat.compare')}
        </button>
      )}
      {b.canCompare && b.comparison && (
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
                          if (!on) geom.applySettings({ mode: r.mode }, () => {})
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
    </div>
  )
}
