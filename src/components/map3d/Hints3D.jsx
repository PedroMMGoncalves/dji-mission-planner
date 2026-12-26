// Vista 3D: as dicas de como mexer na vista.
import { CARD, Icon } from '../MapOverlay.jsx'

/** Rato com um botão (ou a roda) aceso, para as dicas de como mexer na vista. */
function MouseIcon({ part }) {
  return (
    <Icon size={16} sw={1.8} className="text-slate-300">
      <rect x="6" y="2.5" width="12" height="19" rx="6" />
      {part === 'wheel' ? (
        <path d="M12 6v3.5" stroke="#7DD3FC" strokeWidth="2.8" />
      ) : (
        <>
          <path d="M12 2.5V10M6 10h12" />
          <path
            d={
              part === 'left' ? 'M12 2.5A6 6 0 0 0 6 8.5V10h6z' : 'M12 2.5A6 6 0 0 1 18 8.5V10h-6z'
            }
            fill="#7DD3FC"
            stroke="none"
          />
        </>
      )}
    </Icon>
  )
}

/**
 * Arrastar, roda, botão direito e toque.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 * }} props
 */
export default function Hints3D({ t }) {
  return (
    <div
      role="note"
      aria-label={t('map3d.hints')}
      className={`pointer-events-none absolute bottom-4 left-4 max-w-[calc(100%-32px)] px-3.5 py-2.5 text-[12.5px] text-slate-200 ${CARD}`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-[7px]">
          <MouseIcon part="left" />
          {t('map3d.hintDrag')}
        </span>
        <span className="inline-flex items-center gap-[7px]">
          <MouseIcon part="wheel" />
          {t('map3d.hintWheel')}
        </span>
        <span className="inline-flex items-center gap-[7px]">
          <MouseIcon part="right" />
          {t('map3d.hintRight')}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-[7px] text-slate-300">
        <Icon size={16} sw={1.8}>
          <path d="M22 14a8 8 0 0 1-8 8" />
          <path d="M18 11v-1a2 2 0 0 0-4 0" />
          <path d="M14 10V9a2 2 0 0 0-4 0v1" />
          <path d="M10 9.5V4a2 2 0 0 0-4 0v10" />
          <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
        </Icon>
        {t('map3d.hintTouch')}
      </div>
    </div>
  )
}
