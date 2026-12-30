// Checklist de campo: a checklist em fases (separadores, grupos e itens).
import { groupApplies } from '../../data/checklist.js'
import FaseTab from './FaseTab.jsx'
import Grupo from './Grupo.jsx'
import { Svg } from './icones.jsx'
import SeletorVoo from './SeletorVoo.jsx'
import { CARTAO, CritPill, H2 } from './shared.jsx'
import { critText, fmt, UI } from './textos.js'

/**
 * A checklist: o progresso, um separador por fase e os grupos de cada uma.
 * @param {{
 *   prefixo: string,
 *   L: (v: any) => string,
 *   resumo: any,
 *   pctGlobal: number,
 *   critPorFazer: number,
 *   FASES: any,
 *   ids: (id: string) => any,
 *   contagens: any,
 *   fase: string,
 *   setFase: (...args: any[]) => any,
 *   teclaFase: (...args: any[]) => any,
 *   voosPlano: any,
 *   vooAtual: string,
 *   setVooEscolhido: (...args: any[]) => any,
 *   infoVoo: string,
 *   sensorType: string,
 *   faceMode: boolean,
 *   corridorMode: boolean,
 *   checked: any,
 *   toggle: (...args: any[]) => any,
 *   abertos: any,
 *   setAbertos: (...args: any[]) => any,
 * }} props
 */
export default function FasesCard({
  prefixo,
  L,
  resumo,
  pctGlobal,
  critPorFazer,
  FASES,
  ids,
  contagens,
  fase,
  setFase,
  teclaFase,
  voosPlano,
  vooAtual,
  setVooEscolhido,
  infoVoo,
  sensorType,
  faceMode,
  corridorMode,
  checked,
  toggle,
  abertos,
  setAbertos,
}) {
  return (
    <section
      aria-labelledby={`${prefixo}-checklist`}
      className={`${CARTAO} flex min-w-0 flex-col gap-3 px-[18px] pb-[18px] pt-4`}
    >
      <div className="flex min-h-[30px] flex-wrap items-center gap-3">
        <h2 id={`${prefixo}-checklist`} className={H2}>
          {L(UI.checklist)}
        </h2>
        <span className="chk-progresso text-[13px] tabular-nums text-slate-300">
          {fmt(L(UI.overall), { f: resumo.feitos, t: resumo.total, p: pctGlobal })}
        </span>
        <span className="flex-1" />
        {critPorFazer > 0 ? (
          <CritPill>{critText(critPorFazer, L)}</CritPill>
        ) : (
          <span className="chk-crit-pill inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#1F5C47] bg-[#0D2A21] px-[11px] text-[12.5px] font-semibold text-emerald-200">
            <Svg className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2.2}>
              <path d="M20 6 9 17l-5-5" />
            </Svg>
            {L(UI.critAllDone)}
          </span>
        )}
      </div>

      <div
        role="tablist"
        aria-label={L(UI.phases)}
        className="no-print grid grid-cols-1 gap-2 sm:grid-cols-3"
      >
        {FASES.map((f, i) => (
          <FaseTab
            key={f.id}
            ids={ids(f.id)}
            fase={f}
            n={i + 1}
            c={contagens[i]}
            sel={f.id === fase}
            onSelect={() => setFase(f.id)}
            onKeyDown={(e) => teclaFase(e, i)}
            L={L}
          />
        ))}
      </div>

      <div className="chk-fases">
        {FASES.map((f, fi) => {
          const sel = f.id === fase
          return (
            <div
              key={f.id}
              role="tabpanel"
              id={ids(f.id).painel}
              aria-labelledby={ids(f.id).tab}
              // só pela classe: o atributo `hidden` leva um `!important` do reset que o papel
              // não vence, e as outras duas fases não se imprimiam
              className={`chk-fase flex-col gap-2 ${sel ? 'flex' : 'hidden'}`}
            >
              <h3 className="chk-fase-titulo hidden">
                {L(f.titulo)}
                <span className="chk-progresso">
                  {' '}
                  ·{' '}
                  {fmt(L(contagens[fi].total === 1 ? UI.itemsOfOne : UI.itemsOf), {
                    f: contagens[fi].feitos,
                    t: contagens[fi].total,
                  })}
                </span>
              </h3>
              {f.id === 'durante' && voosPlano.length > 0 && (
                <SeletorVoo
                  voos={voosPlano}
                  valor={vooAtual}
                  onChange={setVooEscolhido}
                  info={infoVoo}
                  L={L}
                />
              )}
              {/* filtragem sem reindexar: gi original preserva as chaves gravadas */}
              {f.grupos.map(
                (grupo, gi) =>
                  groupApplies(grupo, sensorType, {
                    face: faceMode,
                    corridor: corridorMode,
                  }) && (
                    <Grupo
                      key={`${f.id}.${gi}`}
                      id={`${prefixo}-grupo-${f.id}-${gi}`}
                      grupo={grupo}
                      faseId={f.id}
                      gi={gi}
                      c={contagens[fi].grupos[gi]}
                      checked={checked}
                      onToggle={toggle}
                      aberto={abertos[`${f.id}.${gi}`] ?? true}
                      onAbrir={() =>
                        setAbertos((a) => ({
                          ...a,
                          [`${f.id}.${gi}`]: !(a[`${f.id}.${gi}`] ?? true),
                        }))
                      }
                      L={L}
                    />
                  ),
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
