// Vista 3D: a barra de cima (o resumo, o estado da imagem, o exagero e fechar).
import { IconCube } from '../Icons.jsx'
import { Icon } from '../MapOverlay.jsx'
import { buttonClass } from '../ui/Button.jsx'
import { CloseKeyButton } from '../ui/Window.jsx'
import { EXAG_OPTIONS } from './options.js'

/**
 * A barra de cima; `apiRef` é a cena viva, para repor a vista.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   missionName: string,
 *   summary: string,
 *   hasTerrain: boolean,
 *   imagery: string,
 *   status: string,
 *   exag: number,
 *   setExag: (...args: any[]) => any,
 *   apiRef: any,
 *   onClose: (...args: any[]) => any,
 * }} props
 */
export default function Header3D({
  t,
  missionName,
  summary,
  hasTerrain,
  imagery,
  status,
  exag,
  setExag,
  apiRef,
  onClose,
}) {
  return (
    <div className="flex h-14 flex-none items-center gap-3 border-b border-slate-800 bg-slate-950 px-4">
      <div className="flex items-center gap-2.5 whitespace-nowrap">
        <IconCube className="h-5 w-5 text-sky-400" />
        <h2 id="map3d-title" className="m-0 text-[17px] font-semibold tracking-[-0.01em]">
          {t('map3d.title')}
        </h2>
      </div>
      {(missionName || summary) && (
        <>
          <span aria-hidden="true" className="hidden h-6 w-px bg-slate-800 xl:block" />
          <div className="hidden min-w-0 items-baseline gap-2 whitespace-nowrap xl:flex">
            {missionName && (
              <span className="truncate text-[13.5px] font-medium">{missionName}</span>
            )}
            {summary && (
              <span data-testid="map3d-summary" className="truncate text-[12.5px] text-slate-400">
                {summary}
              </span>
            )}
          </div>
        </>
      )}
      {hasTerrain && (
        <span
          role="status"
          className={`hidden h-7 min-w-0 items-center gap-[7px] truncate whitespace-nowrap rounded-full border px-2.5 text-[12.5px] font-medium md:inline-flex ${
            imagery === 'loading'
              ? 'border-[#1E2E4A] bg-[#0F1A2E] text-blue-300'
              : 'border-slate-700 bg-surface text-slate-300'
          }`}
        >
          {imagery === 'loading' && (
            <Icon d="M21 12a9 9 0 1 1-6.2-8.6" size={14} sw={2.2} className="animate-spin" />
          )}
          {status}
        </span>
      )}
      <span className="flex-1" />
      <span className="hidden whitespace-nowrap text-[12.5px] text-slate-400 xl:inline">
        {t('map3d.exaggeration')}
      </span>
      <div
        role="group"
        aria-label={t('map3d.exaggeration')}
        className="grid flex-none grid-cols-[repeat(3,48px)] gap-0.5 rounded-[9px] border border-slate-800 bg-field p-[3px]"
      >
        {EXAG_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={exag === opt.value}
            onClick={() => setExag(opt.value)}
            className={`h-7 rounded-md text-[13px] tabular-nums transition-colors ${
              exag === opt.value
                ? 'bg-[#1E3A52] font-semibold text-sky-100'
                : 'font-medium text-slate-200 hover:bg-raised'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        title={t('map3d.resetTitle')}
        onClick={() => apiRef.current?.resetView()}
        className={`${buttonClass('secondary', 'md')} flex-none`}
      >
        <Icon size={16} sw={1.9}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </Icon>
        {t('map3d.reset')}
      </button>
      <span aria-hidden="true" className="h-6 w-px flex-none bg-slate-800" />
      <CloseKeyButton text={t('map3d.close')} onClick={onClose} />
    </div>
  )
}
