/** O botão que liga a prisão do cursor a vértices e lados que já existem (#274). */
import { useSyncExternalStore } from 'react'
import { useT } from '../i18n.jsx'
import { FOCUS } from './MapOverlay.jsx'

/** @param {{store: any}} props `store`: o do desenho (useDraftEntry) */
export default function SnapToggle({ store }) {
  const t = useT()
  const s = useSyncExternalStore(store.subscribe, store.get)
  return (
    <button
      type="button"
      aria-pressed={s.catchOn}
      title={t('draw.catchTitle')}
      onClick={() => store.set({ catchOn: !s.catchOn })}
      className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors ${FOCUS} ${
        s.catchOn && !s.alt
          ? 'border-[#fbbf24]/60 bg-[#fbbf24]/10 text-[#fbbf24]'
          : 'border-slate-700 text-slate-200 hover:bg-slate-800'
      }`}
    >
      {t('draw.catch')}
    </button>
  )
}
