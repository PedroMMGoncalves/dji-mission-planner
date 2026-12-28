// Checklist de campo: o registo de voos.
import { Button } from '../ui/Button.jsx'
import { COLS_VOO, LARGURA, ORDEM_VOO } from './campos.js'
import { linhaVazia } from './estado.js'
import { IconImport, IconPlus } from './icones.jsx'
import { CARTAO, H2 } from './shared.jsx'
import Tabela from './Tabela.jsx'
import { fmt, UI } from './textos.js'

/**
 * O registo de voos: importar os blocos do plano, juntar e tirar linhas, e a tabela.
 * @param {{
 *   prefixo: string,
 *   L: (v: any) => string,
 *   blocks: any,
 *   importarBlocos: (...args: any[]) => any,
 *   setVoos: (...args: any[]) => any,
 *   voos: any,
 *   setCelulaVoo: (...args: any[]) => any,
 *   sairCelulaVoo: (...args: any[]) => any,
 *   corDoVoo: (...args: any[]) => any,
 *   notaDoVoo: (row: any) => {text: string, title: string}|null,
 *   entrarCelulaVoo: (...args: any[]) => any,
 *   emBranco?: boolean,
 *   escondidas?: string[],
 * }} props
 */
export default function RegistoVoosCard({
  prefixo,
  L,
  blocks,
  importarBlocos,
  setVoos,
  voos,
  setCelulaVoo,
  sairCelulaVoo,
  corDoVoo,
  notaDoVoo,
  entrarCelulaVoo,
  emBranco = false,
  escondidas = [],
}) {
  // uma coluna que não se aplica só fica se alguém já lá escreveu
  const colunas = ORDEM_VOO.filter(
    (k) => !escondidas.includes(k) || voos.some((l) => String(l[k] ?? '').trim() !== ''),
  )
  return (
    <section
      aria-labelledby={`${prefixo}-voos`}
      className={`chk-registo ${CARTAO} px-5 pb-5 pt-3.5`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <h2 id={`${prefixo}-voos`} className={H2}>
            {L(UI.flightsSection)}
          </h2>
          <p className="no-print m-0 mt-0.5 text-[12.5px] text-slate-400">{L(UI.flightsHint)}</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          {blocks && blocks.length > 0 && (
            <Button
              size="lg"
              onClick={importarBlocos}
              icon={<IconImport className="h-4 w-4 text-slate-300" />}
            >
              {L(UI.importBlocks)} ({blocks.length})
            </Button>
          )}
          <Button
            size="lg"
            aria-label={L(UI.addFlightFull)}
            title={L(UI.addFlightFull)}
            onClick={() => setVoos((v) => [...v, linhaVazia(COLS_VOO)])}
            icon={<IconPlus className="h-4 w-4" />}
          >
            {L(UI.addFlight)}
          </Button>
          <Button
            size="lg"
            variant="danger"
            aria-label={L(UI.removeFlightFull)}
            title={L(UI.removeFlightFull)}
            disabled={voos.length === 0}
            onClick={() => setVoos((v) => v.slice(0, -1))}
          >
            {L(UI.removeLast)}
          </Button>
        </div>
      </div>
      <Tabela
        label={L(UI.flightsSection)}
        emBranco={emBranco}
        cols={colunas.map((k) => COLS_VOO.find((c) => c.key === k))}
        linhas={voos}
        onCell={setCelulaVoo}
        onEnter={entrarCelulaVoo}
        onLeave={sairCelulaVoo}
        largura={LARGURA.voo}
        separador="inicio"
        plano={new Set(['n', 'area', 'previsto'])}
        corDe={corDoVoo}
        notaDe={notaDoVoo}
        nomeCelula={(col, linha, i) =>
          String(linha.n ?? '').trim()
            ? fmt(L(UI.cellFlight), { col, v: String(linha.n).trim() })
            : fmt(L(UI.cellRow), { col, i: i + 1 })
        }
        L={L}
      />
    </section>
  )
}
