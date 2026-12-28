/**
 * A operação do dia (o painel «Operação do dia»): os voos da área pela
 * ordem de voo, cada um com a ficha da sua base, e o que já se voou, lido do
 * «Registo de voos» da checklist de campo da missão — um voo está feito
 * quando o seu bloco tem uma linha com a «Hora fim» (flownBlock.js: o rótulo
 * pode mudar, o bloco não). «Marcar feito» escreve-a na linha do voo e, sem linha para o voo, junta antes as linhas do plano que faltam, como
 * «Importar blocos do plano»: o painel e a checklist lêem e escrevem o mesmo
 * registo, sem um estado à parte, e a exportação JSON da checklist não muda
 * enquanto o registo não muda. Lógica pura; a leitura e a escrita no
 * armazenamento do browser estão em src/hooks/useFlightLog.js.
 */
import { missingPlanRows } from '../data/checklist.js'
import { clearedRow, matchFlightLog, rowEnd, rowFilled, rowLabel, stampRow } from './flownBlock.js'

const fin = (v) => typeof v === 'number' && Number.isFinite(v)

/**
 * @typedef {object} DayFlight
 * @property {number} blockId
 * @property {string} label rótulo do voo (A-1), o da coluna «#» do registo
 * @property {number} order posição na ordem de voo (1, 2, …)
 * @property {any} base a ficha de campo da base (baseFieldSheets): rótulo,
 *   cor, zona, voos e conjuntos
 * @property {number} flightS tempo no bloco
 * @property {number} transitS deslocação, ida e volta, no pior caso
 * @property {number} totalS
 * @property {number|null} pctUseful percentagem do tempo útil (com a deslocação)
 * @property {number|null} worstVlosM a maior distância à base
 * @property {boolean} withinVlos
 * @property {number|null} areaHa área do bloco
 * @property {number|null} routeM distância que o KMZ do voo voa (withRouteLengths)
 */

/**
 * Os voos do dia pela ordem de voo (a numeração da disposição por bases:
 * base a base, pela ordem dos rótulos, A-1, B-2, …), cada um com a ficha da
 * sua base e, do bloco, a área e a distância voada (as da tabela dos
 * voos do painel).
 * @param {any[]|null|undefined} sheets fichas de campo por base (baseFieldSheets)
 * @param {{byBlock?: Record<string, {flight?: number}>}|null|undefined} layout
 *   disposição por bases (layoutBlocks)
 * @param {Array<{id: number, areaHa?: number, routeM?: number}>|null|undefined} blocks
 * @returns {DayFlight[]}
 */
export function dayFlights(sheets, layout, blocks) {
  const byId = new Map((blocks ?? []).map((b) => [b.id, b]))
  /** @type {DayFlight[]} */
  const out = []
  for (const base of sheets ?? [])
    for (const f of base?.flights ?? []) {
      const b = byId.get(f.blockId)
      const order = layout?.byBlock?.[f.blockId]?.flight
      out.push({
        blockId: f.blockId,
        label: String(f.flightLabel ?? f.blockId),
        order: fin(order) ? order : out.length + 1,
        base,
        flightS: fin(f.flightS) ? f.flightS : 0,
        transitS: fin(f.transitS) ? f.transitS : 0,
        totalS: fin(f.totalS) ? f.totalS : 0,
        pctUseful: fin(f.pctUseful) ? f.pctUseful : null,
        worstVlosM: fin(f.worstVlosM) ? f.worstVlosM : null,
        withinVlos: f.withinVlos !== false,
        areaHa: fin(b?.areaHa) ? b.areaHa : null,
        routeM: fin(b?.routeM) ? b.routeM : null,
      })
    }
  return out.sort((a, b) => a.order - b.order)
}

/**
 * Os voos feitos: os rótulos actuais dos voos do plano cujo bloco tem uma
 * linha com a «Hora fim» escrita (matchFlightLog; o rótulo sozinho não chega).
 * @param {any[]|null|undefined} rows o registo de voos da checklist (`voos`)
 * @param {import('./flownBlock.js').PlanFlight[]} flights os voos do plano (planFlights)
 * @returns {Set<string>}
 */
export function doneLabels(rows, flights) {
  return matchFlightLog(rows, flights).done
}

/**
 * O registo com o voo `label` feito à hora `time` («HH:MM»): a hora e o
 * bloco voado vão para a primeira linha por fazer com o rótulo dele. Sem essa
 * linha, juntam-se antes as linhas do plano que faltam (`planRows`: as de
 * «Importar blocos do plano», flightLogRows) e saem as linhas vazias, como
 * nesse botão. Uma linha feita com o mesmo rótulo mas de outro bloco, ou só
 * com o rótulo, fica como está: o voo novo tem a sua. Um voo já feito não
 * muda (a hora escrita fica).
 * @param {any[]|null|undefined} rows
 * @param {string} label
 * @param {string} time
 * @param {Array<Record<string, string>>|null} [planRows]
 * @param {import('./flownBlock.js').PlanFlight[]} [flights]
 * @returns {any[]} o registo novo (as linhas que não mudam são as mesmas)
 */
export function markFlightDone(rows, label, time, planRows = [], flights = []) {
  const list = Array.isArray(rows) ? rows : []
  if (doneLabels(list, flights).has(label)) return list
  const open = (r) => rowLabel(r) === label && !rowEnd(r)
  let next = list
  if (!list.some(open)) {
    const missing = new Set(missingPlanRows(list, planRows, flights))
    next = [
      ...list.filter(rowFilled),
      ...(planRows ?? []).filter((p) => missing.has(p) || rowLabel(p) === label),
    ]
    if (!next.some(open)) next.push({ n: label })
  }
  const target = next.find(open)
  return next.map((r) => (r === target ? stampRow({ ...r, fim: time }, flights) : r))
}

/**
 * O registo com o voo `label` por fazer: a «Hora fim» apagada nas linhas do
 * seu bloco (o resto da linha fica).
 * @param {any[]|null|undefined} rows
 * @param {string} label
 * @param {import('./flownBlock.js').PlanFlight[]} flights
 * @returns {any[]}
 */
export function unmarkFlight(rows, label, flights) {
  const list = Array.isArray(rows) ? rows : []
  const { flightOf } = matchFlightLog(list, flights)
  return list.map((r) => (flightOf.get(r)?.label === label ? clearedRow(r, flightOf.get(r)) : r))
}

/**
 * A hora de `date` como o piloto a escreve na «Hora fim»: «HH:MM», hora local.
 * @param {Date} date
 */
export function clockText(date) {
  const two = (n) => String(n).padStart(2, '0')
  return `${two(date.getHours())}:${two(date.getMinutes())}`
}

/**
 * O que está gravado da checklist de uma missão, com a regra da própria
 * checklist (ChecklistPage): a da chave da missão; sem ela, a da chave
 * antiga (sem missão), quando é desta missão ou não tem nome; senão nada.
 * @param {any} own o objecto gravado na chave da missão (ou null)
 * @param {any} legacy o da chave antiga (ou null)
 * @param {string} missionName
 * @returns {any|null}
 */
export function savedChecklist(own, legacy, missionName) {
  if (own && typeof own === 'object') return own
  if (!legacy || typeof legacy !== 'object') return null
  const name = legacy.missionName ?? legacy.missao?.missao ?? ''
  return !name || name === missionName ? legacy : null
}

/**
 * O objecto a gravar com o registo `rows`, na forma da checklist
 * ({missionName, savedAt, checked, missao, voos, gcps, notas}): o que estava
 * gravado com o registo novo e a data, nos mesmos lugares; o que não havia
 * continua a não haver (a checklist preenche-o quando abrir).
 * @param {any} saved
 * @param {string} missionName
 * @param {any[]} rows
 * @param {string} today AAAA-MM-DD, como a checklist
 */
export function withFlightLog(saved, missionName, rows, today) {
  return {
    ...(saved && typeof saved === 'object' ? saved : {}),
    missionName,
    savedAt: today,
    voos: rows,
  }
}
