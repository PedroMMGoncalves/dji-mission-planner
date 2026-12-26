// Relatório da missão: as assinaturas e o aviso final.
import { IconWarning } from '../Icons.jsx'
import { UI } from './texts.js'

/**
 * As linhas para assinar e o aviso.
 * @param {{
 *   L: (v: any, vars?: any) => string,
 * }} props
 */
export default function ReportFooter({ L }) {
  return (
    <footer className="rep-card rep-footer rounded-xl border border-slate-800 bg-slate-900 px-6 pb-5 pt-6">
      <div className="grid grid-cols-2 gap-12">
        {[UI.sigPilot, UI.sigSupervisor].map((papel) => (
          <div key={papel.pt}>
            <div className="rep-sig h-10 border-b border-[#3A4A66]" />
            <p className="m-0 mt-1.5 text-xs text-slate-400">{L(papel)}</p>
          </div>
        ))}
      </div>
      <p className="m-0 mt-[18px] flex items-center gap-2 text-[13px] font-medium text-amber-300">
        <IconWarning className="h-4 w-4 flex-none text-amber-500" />
        {L(UI.warning)}
      </p>
    </footer>
  )
}
