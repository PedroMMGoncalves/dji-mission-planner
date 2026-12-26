// Vista 3D: a legenda, com um interruptor por camada.
import { useT } from '../../i18n.jsx'
import { tCount } from '../../i18n/format.js'
import { CARD, FOCUS, Icon, ICON_BUTTON, PILL, useToggleFocus } from '../MapOverlay.jsx'

/** Interruptor de 40 × 24 (só o desenho: o botão é a linha inteira). */
const Knob = ({ on }) => (
  <span
    aria-hidden="true"
    className={`flex h-6 w-10 flex-none rounded-full p-0.5 transition-colors ${
      on ? 'justify-end bg-sky-400' : 'justify-start bg-slate-700'
    }`}
  >
    <span className={`h-5 w-5 rounded-full ${on ? 'bg-[#06202E]' : 'bg-slate-300'}`} />
  </span>
)

/**
 * Legenda da vista 3D: um cartão no canto de cima, à direita, que se recolhe
 * numa pastilha; cada camada é um interruptor (a linha inteira) com o
 * símbolo nas cores da cena, e o relevo leva a escala das cotas e o exagero
 * vertical.
 * @param {{items: Array<{key: string, label: string, symbol: any, desc?: any, extra?: any}>,
 *   hidden: Set<string>, onToggle: (key: string) => void, open: boolean,
 *   onOpenChange: (open: boolean) => void, colors: string[], note: string}} props
 */
export default function Legend3D({ items, hidden, onToggle, open, onOpenChange, colors, note }) {
  const t = useT()
  const { ref: toggleRef, mark } = useToggleFocus(open)
  const setOpen = (v) => {
    mark()
    onOpenChange(v)
  }
  const testId = 'map3d-legend'
  if (!items.length) return null
  // recolhida, o corpo não existe: a pastilha não tem aria-controls
  if (!open)
    return (
      <div className="absolute right-4 top-4 z-10" data-testid={testId}>
        <button
          type="button"
          ref={toggleRef}
          data-testid={`${testId}-toggle`}
          aria-expanded="false"
          title={t('legend.expand')}
          onClick={() => setOpen(true)}
          className={PILL}
        >
          <span aria-hidden="true" className="flex gap-[3px]">
            {colors.slice(0, 3).map((c) => (
              <span key={c} className="h-2 w-2 rounded-xs" style={{ background: c }} />
            ))}
          </span>
          {t('legend.title')}
          <span className="text-slate-400">
            · {tCount(t, 'map3d.layers', items.length, { n: items.length })}
          </span>
          <Icon d="m6 9 6 6 6-6" size={14} className="text-slate-400" />
        </button>
      </div>
    )
  return (
    <section
      aria-labelledby={`${testId}-title`}
      data-testid={testId}
      className={`absolute right-4 top-4 z-10 flex max-h-[calc(100%-32px)] w-[312px] max-w-[calc(100%-32px)] flex-col overflow-hidden ${CARD}`}
    >
      <div className="flex flex-none items-center gap-2 border-b border-slate-800 py-2 pl-3.5 pr-2">
        <div className="min-w-0 flex-1">
          <h3 id={`${testId}-title`} className="m-0 text-sm font-semibold">
            {t('legend.title')}
          </h3>
          <p className="m-0 mt-px text-xs text-slate-400">{t('map3d.legendHint')}</p>
        </div>
        <button
          type="button"
          ref={toggleRef}
          data-testid={`${testId}-toggle`}
          aria-expanded="true"
          aria-controls={`${testId}-body`}
          aria-label={t('legend.collapse')}
          title={t('legend.collapse')}
          onClick={() => setOpen(false)}
          className={`h-8 w-8 ${ICON_BUTTON}`}
        >
          <Icon d="m18 15-6-6-6 6" />
        </button>
      </div>
      <div id={`${testId}-body`} className="flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5">
        {items.map((it) => {
          const on = !hidden.has(it.key)
          const row = (
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-labelledby={`${testId}-${it.key}-label`}
              aria-describedby={it.desc ? `${testId}-${it.key}-desc` : undefined}
              data-testid={`${testId}-${it.key}`}
              onClick={() => onToggle(it.key)}
              className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-raised ${FOCUS}`}
            >
              <span className={on ? '' : 'opacity-50'}>{it.symbol}</span>
              <span className={`min-w-0 flex-1 ${on ? '' : 'opacity-50'}`}>
                <span
                  id={`${testId}-${it.key}-label`}
                  className="block text-[13px] font-medium text-slate-100"
                >
                  {it.label}
                </span>
                {it.desc && (
                  <span
                    id={`${testId}-${it.key}-desc`}
                    className="mt-px block text-xs text-slate-400"
                  >
                    {it.desc}
                  </span>
                )}
              </span>
              <Knob on={on} />
            </button>
          )
          return it.extra ? (
            <div key={it.key} className="mb-1 rounded-[9px] border border-slate-800 bg-sunken">
              {row}
              <div className={`pb-2.5 pl-[46px] pr-2.5 ${on ? '' : 'opacity-50'}`}>{it.extra}</div>
            </div>
          ) : (
            <div key={it.key}>{row}</div>
          )
        })}
      </div>
      <p className="m-0 flex-none border-t border-slate-800 px-3.5 pb-[11px] pt-[9px] text-xs leading-snug text-slate-400">
        {note}
      </p>
    </section>
  )
}
