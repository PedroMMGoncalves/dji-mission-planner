// Checklist de campo: a folha A4 de uma base, para ver e imprimir.
import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { BaseSheetPage } from '../BaseFieldSheets.jsx'
import { IconChevronRight } from '../Icons.jsx'
import { Button } from '../ui/Button.jsx'
import { IconArrowLeft, IconChevronLeft, IconPrinter } from './icones.jsx'
import { VOLTAR } from './shared.jsx'
import { fmt, UI } from './textos.js'

/**
 * A folha A4 de uma base, por cima da checklist (que fica inerte): voltar,
 * a base anterior e a seguinte, imprimir esta folha ou todas. Esc volta.
 */
export default function FichaVista({
  sheets,
  index,
  onIndex,
  onClose,
  onPrintAll,
  sheetProps,
  t,
  L,
}) {
  const s = sheets[index]
  const voltar = useRef(/** @type {HTMLButtonElement|null} */ (null))
  const anterior = useRef(/** @type {HTMLButtonElement|null} */ (null))
  const seguinte = useRef(/** @type {HTMLButtonElement|null} */ (null))
  const corpo = useRef(/** @type {HTMLDivElement|null} */ (null))
  useEffect(() => {
    voltar.current?.focus()
  }, [])
  // na primeira e na última base o botão usado fica desactivado: o foco passa
  // ao do outro lado (com uma só base não há para onde ir: «Voltar»)
  const ir = (i) => {
    flushSync(() => onIndex(i))
    const foco = /** @type {HTMLButtonElement|null} */ (document.activeElement)
    if (foco && foco !== document.body && !foco.disabled) return
    const outro = i === 0 ? seguinte.current : anterior.current
    ;(outro && !outro.disabled ? outro : voltar.current)?.focus()
  }
  // cada base abre a folha no topo
  useEffect(() => {
    corpo.current?.scrollTo?.(0, 0)
  }, [index])
  // Esc volta à checklist, também com o foco fora dos botões (um clique na folha)
  useEffect(() => {
    const tecla = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onClose])
  const titulo = t(s.calibration ? 'bases.a4.calTitle' : 'bases.a4.title', { label: s.label })
  const quadrado = 'h-11 w-11 px-0'
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      data-testid="sheet-view"
      className="chk-vista fixed inset-0 z-50 flex flex-col bg-slate-950 text-slate-100"
    >
      <header className="no-print flex min-h-[72px] flex-none flex-wrap items-center gap-3 border-b border-slate-800 py-3 pl-5 pr-8">
        <button ref={voltar} type="button" onClick={onClose} className={VOLTAR}>
          <IconArrowLeft className="h-[18px] w-[18px]" />
          {L(UI.sheetBack)}
        </button>
        <span aria-hidden="true" className="h-8 w-px bg-slate-800" />
        <div className="min-w-0 pl-1">
          <h1 className="m-0 truncate text-lg font-semibold tracking-[-0.01em]">{titulo}</h1>
          <div className="mt-[3px] text-[12.5px] tabular-nums text-slate-400">
            {fmt(L(UI.sheetOf), { n: index + 1, t: sheets.length })}
          </div>
        </div>
        <div className="flex-1" />
        <Button
          ref={anterior}
          size="lg"
          variant="ghost"
          className={quadrado}
          aria-label={L(UI.sheetPrev)}
          title={L(UI.sheetPrev)}
          disabled={index === 0}
          onClick={() => ir(index - 1)}
          icon={<IconChevronLeft className="h-5 w-5" />}
        />
        <Button
          ref={seguinte}
          size="lg"
          variant="ghost"
          className={quadrado}
          aria-label={L(UI.sheetNext)}
          title={L(UI.sheetNext)}
          disabled={index === sheets.length - 1}
          onClick={() => ir(index + 1)}
          icon={<IconChevronRight className="h-5 w-5" />}
        />
        <Button
          size="lg"
          variant="primary"
          data-testid="sheet-print"
          onClick={() => window.print()}
          icon={<IconPrinter className="h-4 w-4" />}
        >
          {L(UI.printThis)}
        </Button>
        {sheets.length > 1 && (
          <Button
            size="lg"
            onClick={onPrintAll}
            icon={<IconPrinter className="h-4 w-4 text-slate-300" />}
          >
            {fmt(L(UI.printSheets), { n: sheets.length })}
          </Button>
        )}
      </header>
      <div ref={corpo} className="chk-vista-corpo flex-1 overflow-auto px-4 py-6">
        <div className="chk-papel mx-auto w-[794px]">
          <BaseSheetPage sheet={s} index={index} total={sheets.length} {...sheetProps} />
        </div>
      </div>
    </div>
  )
}
