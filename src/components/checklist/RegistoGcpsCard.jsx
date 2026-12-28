// Checklist de campo: o registo de GCPs.
import { Button } from '../ui/Button.jsx'
import { COLS_GCP, LARGURA } from './campos.js'
import { linhaVazia } from './estado.js'
import { IconImport, IconPlus } from './icones.jsx'
import { CARTAO, H2 } from './shared.jsx'
import Tabela from './Tabela.jsx'
import { fmt, UI } from './textos.js'

/**
 * O registo de GCPs: importar os planeados, juntar e tirar linhas, e a tabela.
 * @param {{
 *   prefixo: string,
 *   L: (v: any) => string,
 *   plannedGcps: any,
 *   importarGcps: (...args: any[]) => any,
 *   setGcps: (...args: any[]) => any,
 *   gcps: any,
 *   setCelulaGcp: (...args: any[]) => any,
 *   emBranco?: boolean,
 * }} props
 */
export default function RegistoGcpsCard({
  prefixo,
  L,
  plannedGcps,
  importarGcps,
  setGcps,
  gcps,
  setCelulaGcp,
  emBranco = false,
}) {
  return (
    <section
      aria-labelledby={`${prefixo}-gcps`}
      className={`chk-registo ${CARTAO} px-5 pb-5 pt-3.5`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <h2 id={`${prefixo}-gcps`} className={H2}>
            {L(UI.gcpSection)}
          </h2>
          <p className="no-print m-0 mt-0.5 text-[12.5px] text-slate-400">
            {plannedGcps && plannedGcps.length > 0
              ? fmt(L(UI.gcpsHintPlanned), { n: plannedGcps.length })
              : L(UI.gcpsHint)}
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          {plannedGcps && plannedGcps.length > 0 && (
            <Button
              size="lg"
              onClick={importarGcps}
              icon={<IconImport className="h-4 w-4 text-slate-300" />}
            >
              {L(UI.importGcps)} ({plannedGcps.length})
            </Button>
          )}
          <Button
            size="lg"
            aria-label={L(UI.addGcpFull)}
            title={L(UI.addGcpFull)}
            onClick={() => setGcps((g) => [...g, linhaVazia(COLS_GCP)])}
            icon={<IconPlus className="h-4 w-4" />}
          >
            {L(UI.addGcp)}
          </Button>
          <Button
            size="lg"
            variant="danger"
            aria-label={L(UI.removeGcpFull)}
            title={L(UI.removeGcpFull)}
            disabled={gcps.length === 0}
            onClick={() => setGcps((g) => g.slice(0, -1))}
          >
            {L(UI.removeLast)}
          </Button>
        </div>
      </div>
      <Tabela
        emBranco={emBranco}
        label={L(UI.gcpSection)}
        cols={COLS_GCP}
        linhas={gcps}
        onCell={setCelulaGcp}
        largura={LARGURA.gcp}
        nomeCelula={(col, _linha, i) => fmt(L(UI.cellGcp), { col, i: i + 1 })}
        L={L}
      />
    </section>
  )
}
