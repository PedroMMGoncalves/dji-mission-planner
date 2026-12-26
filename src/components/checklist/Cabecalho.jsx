// Checklist de campo: a barra de cima, com o título e as acções da página.
import { IconDownload, IconTrash } from '../Icons.jsx'
import { Button } from '../ui/Button.jsx'
import { IconArrowLeft, IconFile, IconPrinter } from './icones.jsx'
import { VOLTAR } from './shared.jsx'
import { UI } from './textos.js'

/**
 * A barra de cima: voltar, o título com a missão, exportar, imprimir e limpar.
 * @param {{
 *   onBack: (...args: any[]) => any,
 *   L: (v: any) => string,
 *   subtitulo: string,
 *   exportarJSON: (...args: any[]) => any,
 *   imprimirPreenchido: (...args: any[]) => any,
 *   imprimirEmBranco: (...args: any[]) => any,
 *   limpar: (...args: any[]) => any,
 * }} props
 */
export default function Cabecalho({
  onBack,
  L,
  subtitulo,
  exportarJSON,
  imprimirPreenchido,
  imprimirEmBranco,
  limpar,
}) {
  return (
    <header className="chk-cabecalho flex min-h-[72px] flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-950 py-3 pl-5 pr-8">
      <button type="button" onClick={onBack} className={`no-print ${VOLTAR}`}>
        <IconArrowLeft className="h-[18px] w-[18px]" />
        {L(UI.back)}
      </button>
      <span aria-hidden="true" className="no-print h-8 w-px bg-slate-800" />
      <div className="min-w-0 pl-1">
        <h1 className="m-0 text-lg font-semibold tracking-[-0.01em]">{L(UI.title)}</h1>
        {subtitulo && <div className="mt-[3px] text-[12.5px] text-slate-400">{subtitulo}</div>}
      </div>
      <div className="flex-1" />
      <div className="no-print flex flex-wrap items-center gap-2.5">
        <Button
          size="lg"
          variant="primary"
          onClick={exportarJSON}
          icon={<IconDownload className="h-4 w-4" />}
        >
          {L(UI.exportJson)}
        </Button>
        <Button
          size="lg"
          onClick={imprimirPreenchido}
          icon={<IconPrinter className="h-4 w-4 text-slate-300" />}
        >
          {L(UI.printFilled)}
        </Button>
        <Button
          size="lg"
          onClick={imprimirEmBranco}
          icon={<IconFile className="h-4 w-4 text-slate-300" />}
        >
          {L(UI.printBlank)}
        </Button>
        <span aria-hidden="true" className="mx-1.5 h-8 w-px bg-slate-700" />
        <Button
          size="lg"
          variant="danger"
          onClick={limpar}
          icon={<IconTrash className="h-4 w-4" />}
        >
          {L(UI.clear)}
        </Button>
      </div>
    </header>
  )
}
