import { focusMap } from '../hooks/useDraftEntry.js'
import { useT } from '../i18n.jsx'

/** A barra do mapa num só Tab: o botão dela em que o foco entra, ou o mapa nos modos sem ela. */
function skipToMap() {
  const tool = document.querySelector('.map-tools button[tabindex="0"]')
  if (tool instanceof HTMLElement) tool.focus()
  else focusMap()
}

/**
 * «Saltar para o mapa»: o primeiro Tab da página, que só se vê com o foco. Sem ele, chegar a
 * «Polígono» pelo teclado passava por todo o cabeçalho e pelo painel (34 Tabs).
 */
export default function SkipLink() {
  const t = useT()
  return (
    <button
      type="button"
      onClick={skipToMap}
      data-testid="skip-to-map"
      className="sr-only focus:not-sr-only focus:fixed! focus:left-4 focus:top-2 focus:z-1300 focus:rounded-lg focus:border focus:border-sky-400 focus:bg-slate-900 focus:px-4 focus:py-2.5 focus:text-[13px] focus:font-semibold focus:text-sky-100"
    >
      {t('map.skip')}
    </button>
  )
}
