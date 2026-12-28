// Checklist de campo: o aviso de que há uma checklist de outra missão.
import { Button } from '../ui/Button.jsx'
import { UI } from './textos.js'

/**
 * Há uma checklist de outra missão: começar uma nova ou continuar com ela.
 * @param {{
 *   L: (v: any) => string,
 *   outraMissao: any,
 *   esquecerOutra: (...args: any[]) => any,
 *   continuarOutra: (...args: any[]) => any,
 * }} props
 */
export default function OutraMissao({ L, outraMissao, esquecerOutra, continuarOutra }) {
  return (
    <div
      data-testid="checklist-other-mission"
      className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-[#6B4A12] bg-[#1F170A] px-4 py-3 text-[13px] text-amber-100"
    >
      <span className="min-w-0 flex-1">
        {L(outraMissao.nome ? UI.otherMission : UI.otherUnknown)
          .replaceAll('{m}', outraMissao.nome)
          .replace('{d}', outraMissao.savedAt ?? outraMissao.missao?.data ?? '—')}
      </span>
      <Button size="md" variant="primary" onClick={esquecerOutra}>
        {L(UI.startNew)}
      </Button>
      <Button size="md" onClick={continuarOutra}>
        {L(outraMissao.nome ? UI.continueOld : UI.continueUnknown).replace('{m}', outraMissao.nome)}
      </Button>
    </div>
  )
}
