// Relatório da missão: a barra de cima (as secções, imprimir e fechar).
import { IconReport } from '../Icons.jsx'
import { Button } from '../ui/Button.jsx'
import { CloseKeyButton } from '../ui/Window.jsx'
import { UI } from './texts.js'

/** Impressora (o botão de imprimir). */
function PrintIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 flex-none"
    >
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </svg>
  )
}

/**
 * A barra de cima, que não se imprime.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   missionName: string,
 *   L: (v: any, vars?: any) => string,
 *   sections: any,
 *   goTo: (...args: any[]) => any,
 *   onClose: (...args: any[]) => any,
 * }} props
 */
export default function ReportBar({ t, missionName, L, sections, goTo, onClose }) {
  return (
    <header className="no-print sticky top-0 z-10 flex h-16 items-center gap-4 border-b border-slate-800 bg-slate-950 px-4 sm:px-6">
      <div className="flex min-w-0 flex-none items-center gap-2.5">
        <IconReport className="h-5 w-5 text-sky-400" />
        <span className="text-[15px] font-semibold">{t('app.report')}</span>
        <span className="hidden truncate text-[13px] text-slate-400 sm:inline">
          {missionName || L(UI.untitled)}
        </span>
      </div>
      <nav
        aria-label={L(UI.sectionsNav)}
        className="hidden min-w-0 flex-1 justify-center gap-0.5 xl:flex"
      >
        {sections.map((x) => (
          <a
            key={x.id}
            href={`#${x.id}`}
            onClick={(e) => goTo(e, x.id)}
            className="flex h-9 items-center whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium text-slate-200 no-underline transition-colors hover:bg-raised hover:text-slate-100"
          >
            {x.label}
          </a>
        ))}
      </nav>
      <span className="flex-1 xl:hidden" />
      <span className="hidden flex-none text-xs text-slate-400 min-[1400px]:inline">
        {L(UI.a4)}
      </span>
      <Button
        variant="primary"
        size="md"
        onClick={() => window.print()}
        title={L(UI.printTitle)}
        icon={<PrintIcon />}
      >
        {L(UI.print)}
      </Button>
      <CloseKeyButton text={L(UI.close)} title={L(UI.closeTitle)} onClick={onClose} />
    </header>
  )
}
