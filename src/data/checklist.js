/**
 * Pure helpers for the field checklist (T2.4/R2.6).
 *
 * A checklist group may carry `appliesTo: 'camera' | 'lidar' | 'face' |
 * 'corridor'`; groups without it are universal. 'camera'/'lidar' follow the
 * active sensor type; 'face' and 'corridor' show only when a mission of that
 * mode is active (opts.face / opts.corridor). Filtering happens inside the iteration loops WITHOUT
 * re-indexing the groups array — the persisted check state is keyed by
 * phase/group-index/item-index, so indices must stay stable whichever
 * payload or mission mode is active.
 */
import {
  matchFlightLog,
  planMode,
  rowBlock,
  rowEnd as horaFim,
  rowFilled as escrita,
  rowLabel as rotulo,
  rowMode,
  staleBlock,
} from '../mission/flownBlock.js'
import { flightOwnS } from '../mission/opsSummary.js'

export function groupApplies(group, sensorType, opts = {}) {
  // um grupo de que não sobrou nenhum item para este payload (fasesPara)
  if (group.itens?.length === 0) return false
  if (!group.appliesTo) return true
  if (group.appliesTo === 'face') return Boolean(opts.face)
  if (group.appliesTo === 'corridor') return Boolean(opts.corridor)
  return group.appliesTo === sensorType
}

/**
 * Linhas do registo de voos a partir dos blocos do plano («Importar blocos
 * do plano»): pela ordem de voo, com o rótulo do voo (A-1) em «#», a área
 * e o tempo previsto (o do bloco com o trânsito da sua base) em «Previsto
 * (min)». «Duração (min)» é o tempo realmente voado e fica em branco para
 * o piloto: o previsto escrito aí saía no registo como se tivesse sido
 * voado. Só as colunas preenchidas; quem chama junta as restantes.
 * @param {Array<{id?: number, areaHa?: number, timeS?: number, flownMission?: any}>} blocks
 * @param {Record<string, {flight?: number, flightLabel?: string, transitS?: number}>|null} [flightLabels]
 *   voo de cada bloco (layoutBlocks: byBlock)
 * @returns {Array<{n: string, area: string, previsto: string, duracao: string, modo?: string}>}
 *   `modo`: fora da Área, o do plano de que a linha é
 */
export function flightLogRows(blocks, flightLabels = null) {
  if (!Array.isArray(blocks) || blocks.length === 0) return []
  const voo = (b) => flightLabels?.[b.id] ?? null
  const ordenados = [...blocks].sort((a, b) => (voo(a)?.flight ?? a.id) - (voo(b)?.flight ?? b.id))
  return ordenados.map((b, i) => ({
    n: voo(b)?.flightLabel || String(b.id ?? i + 1),
    area: Number.isFinite(b.areaHa) ? b.areaHa.toFixed(1) : '',
    previsto: Number.isFinite(b.timeS)
      ? String(Math.round((flightOwnS(b) + (voo(b)?.transitS ?? 0)) / 60))
      : '',
    duracao: '',
    ...(b.flownMission?.modo ? { modo: b.flownMission.modo } : {}),
  }))
}

/** As colunas que vêm do plano; as outras são o que o piloto escreveu. */
const DO_PLANO = ['area', 'previsto']
const doPlano = (l) => DO_PLANO.some((k) => String(l?.[k] ?? '').trim() !== '')
/** Uma linha do plano em que ninguém escreveu nada. */
const porEscrever = (l) =>
  !horaFim(l) &&
  doPlano(l) &&
  !escrita({ ...l, n: '', ...Object.fromEntries(DO_PLANO.map((k) => [k, ''])) })

/**
 * As linhas de um plano anterior: as feitas cujo bloco já não é o de nenhum
 * voo (matchFlightLog) e as por fazer em que se escreveu alguma coisa, de um
 * voo que o plano já não tem. O rótulo sozinho não as põe num voo de agora.
 * @param {any[]|null|undefined} linhas
 * @param {import('../mission/flownBlock.js').PlanFlight[]} voos planFlights; sem voos não há com que comparar
 * @returns {Set<any>}
 */
export function previousPlanRows(linhas, voos) {
  const list = Array.isArray(linhas) ? linhas : []
  if (!voos?.length) return new Set()
  const antes = new Set(matchFlightLog(list, voos).unmatched)
  const labels = new Set(voos.map((v) => v.label))
  const modo = planMode(voos)
  for (const l of list) {
    if (horaFim(l) || !rotulo(l) || rowMode(l) !== modo) continue
    if (staleBlock(l, voos) || (!labels.has(rotulo(l)) && doPlano(l))) antes.add(l)
  }
  return antes
}

/**
 * O registo de voos em dia com o plano, sem perder o que se voou nem o que se
 * escreveu (matchFlightLog diz de que voo é cada linha feita):
 *  - as linhas de um plano anterior (previousPlanRows) ficam, à frente, tal
 *    como estão; as que ninguém escreveu saem;
 *  - cada voo do plano tem a sua linha, uma só, pela ordem de voo: a feita, ou
 *    a por fazer com o rótulo dele, com a área e o tempo previsto de agora;
 *  - as linhas escritas à mão sem voo ficam, e as feitas ou escritas de outro modo também,
 *    à frente; as do plano dele que ninguém escreveu dão o lugar às deste.
 * Os voos sem linha só ganham uma com `add` («Importar blocos do plano»), quando o
 * plano mudou desde que as outras se importaram, ou quando são para repetir (o registo tem
 * o mesmo rótulo feito com outro plano, ou só tem voos de outro plano): uma linha que o
 * piloto tirou não volta sozinha.
 * @param {any[]|null|undefined} linhas o registo de voos
 * @param {any[]|null|undefined} plano as linhas do plano (flightLogRows)
 * @param {import('../mission/flownBlock.js').PlanFlight[]} [voos] planFlights
 * @param {{add?: boolean}} [opts]
 * @returns {any[]} o mesmo array quando nada muda
 */
export function syncFlightLog(linhas, plano, voos = [], { add = false } = {}) {
  const list = Array.isArray(linhas) ? linhas : []
  if (!Array.isArray(plano) || plano.length === 0) return list
  const { done, flightOf, labelOnly } = matchFlightLog(list, voos)
  const antes = previousPlanRows(list, voos)
  const modo = voos.length ? planMode(voos) : (plano[0].modo ?? 'area')
  const doVoo = new Map(plano.map((p) => [rotulo(p), { p, rows: [] }]))
  const historico = []
  const outras = []
  let mudou = false
  for (const l of list) {
    if (escrita(l) && rowMode(l) !== modo) {
      if (porEscrever(l)) mudou = true
      else historico.push(l)
      continue
    }
    const voo = doVoo.get(flightOf.get(l)?.label ?? rotulo(l))
    if (antes.has(l)) {
      if (porEscrever(l)) mudou = true
      else historico.push(l)
    } else if (!voo) outras.push(l)
    else if (horaFim(l)) {
      // feita: a do seu bloco, ou só com o rótulo (por confirmar; sem blocos, só há ele)
      if (!voos.length || flightOf.has(l) || labelOnly.includes(l)) voo.rows.push(l)
      else historico.push(l)
    } else if (porEscrever(l) && (done.has(rotulo(l)) || voo.rows.length > 0)) mudou = true
    else {
      const velha = doPlano(l) && DO_PLANO.some((k) => (l[k] ?? '') !== (voo.p[k] ?? ''))
      if (velha) mudou = true
      voo.rows.push(velha ? { ...l, ...Object.fromEntries(DO_PLANO.map((k) => [k, voo.p[k]])) } : l)
    }
  }
  const falta = [...doVoo.values()].filter((v) => v.rows.length === 0)
  const deAntes = new Set(historico.filter(horaFim).map(rotulo))
  const soDeAntes = deAntes.size > 0 && falta.length === doVoo.size
  const repetir = new Set(
    falta.map(({ p }) => p).filter((p) => soDeAntes || deAntes.has(rotulo(p))),
  )
  const juntar = add || mudou
  if (!mudou && repetir.size === 0 && !(add && falta.length)) return list
  return [
    ...historico,
    ...outras.filter(escrita),
    ...[...doVoo.values()].flatMap(({ p, rows }) =>
      rows.length ? rows : juntar || repetir.has(p) ? [p] : [],
    ),
  ]
}

/**
 * A chave do bloco gravado numa linha ('' sem ele), com a missão em que se
 * voou: o mesmo bloco a duas alturas são dois voos.
 */
const chaveBloco = (l) =>
  l?.bloco
    ? JSON.stringify([l.bloco.id, l.bloco.contorno, l.bloco.linhas ?? null, l.bloco.missao ?? null])
    : ''

/**
 * O mesmo bloco em duas linhas, uma delas gravada antes de se guardar a
 * missão: o que essa não tem não as separa.
 */
function mesmoBlocoAntigo(l, g) {
  const [a, b] = [l?.bloco, g?.bloco]
  if (!a || !b || Boolean(a.missao) === Boolean(b.missao)) return false
  const linhas = (x) => JSON.stringify([x.linhas.rumo, x.linhas.m, x.linhas.nadir])
  return (
    JSON.stringify([a.id, a.contorno]) === JSON.stringify([b.id, b.contorno]) &&
    (!a.linhas || !b.linhas || linhas(a) === linhas(b))
  )
}

/**
 * A linha de `linhas` que corresponde à linha gravada `g`: a do mesmo bloco
 * e missão; senão a do mesmo bloco gravada antes de haver missão, se não for
 * a de outra linha gravada (`feitas`: as chaves delas); senão a primeira do
 * mesmo rótulo, a menos que as duas estejam feitas e sejam de blocos
 * diferentes (o rótulo repetiu-se: são dois voos).
 */
function par(linhas, g, feitas, usadas = null) {
  const livres = (Array.isArray(linhas) ? linhas : []).filter(
    (l) => !usadas?.has(l) && (rowMode(l) === rowMode(g) || !(l.modo || l.bloco)),
  )
  const chave = chaveBloco(g)
  const n = rotulo(g)
  const antiga = (l) => mesmoBlocoAntigo(l, g) && !feitas.has(chaveBloco(l))
  return (
    (chave &&
      (livres.find((l) => chaveBloco(l) === chave && rotulo(l) === n) ??
        livres.find((l) => chaveBloco(l) === chave) ??
        livres.find((l) => antiga(l) && rotulo(l) === n) ??
        livres.find(antiga))) ||
    livres.find((l) => rotulo(l) === n && !(horaFim(l) && horaFim(g) && chave && chaveBloco(l)))
  )
}

/**
 * O registo de voos da página com o que outro separador gravou entretanto,
 * numa fusão a três voo a voo (pelo bloco gravado na linha; sem ele, pelo
 * rótulo): `base` é o registo gravado que a
 * página conhece (o que leu ao abrir ou escreveu por último), `gravado` o
 * que está gravado agora e `local` o da página, talvez com edições por
 * gravar. O planeador («Operação do dia») marca um voo feito escrevendo a
 * «Hora fim» na linha do voo e, sem ela, junta antes as linhas do plano que
 * faltam, como «Importar blocos do plano»; desmarcar apaga a hora.
 *
 * - Uma «Hora fim» que mudou no gravado entra na linha local do voo que a
 *   tem vazia, ou que ainda tem a da base (a página não lhe mexeu: o voo foi
 *   desmarcado e marcado outra vez); apagada no gravado, sai da local só
 *   neste segundo caso. Escrita dos dois lados e diferente, fica a local: foi
 *   escrita à mão. Com a hora vêm o bloco voado e o rótulo que o planeador
 *   gravou; um bloco confirmado lá (registos antigos), ou que lá ganhou a
 *   missão, também.
 * - A linha gravada de um voo que a página não tem junta-se ao fim (e saem
 *   as linhas vazias, como em «Importar blocos do plano») quando a base não
 *   a tinha (o planeador juntou-a) ou quando lhe escreveram uma hora nova;
 *   uma linha que a página apagou, sem hora nova, não volta.
 *
 * Nada do que a página escreveu se perde, nem as horas novas do gravado; e
 * a fusão repetida não muda mais nada (pode correr em cada evento e de novo
 * antes de gravar).
 * @param {any[]} local
 * @param {any[]|null|undefined} gravado
 * @param {any[]|null|undefined} base
 * @param {(linha: any) => any} [nova] a linha local feita de uma linha gravada
 * @returns {any[]} `local`, o mesmo array, quando nada muda
 */
export function mergeFlightLog(local, gravado, base, nova = (l) => ({ ...l })) {
  if (!Array.isArray(local) || !Array.isArray(gravado)) return local
  const mudadas = new Map()
  const usadas = new Set()
  const vistas = new Set()
  const novas = []
  const feitas = new Set(gravado.filter((g) => horaFim(g)).map(chaveBloco))
  for (const g of gravado) {
    const n = rotulo(g)
    // a primeira linha de cada voo (as linhas sem rótulo ficam de fora)
    const id = `${rowMode(g)}|${n}|${horaFim(g) ? chaveBloco(g) : ''}`
    if (!n || vistas.has(id)) continue
    vistas.add(id)
    const b = par(base, g, feitas)
    const hb = b ? horaFim(b) : ''
    const hg = horaFim(g)
    const l = par(local, g, feitas, usadas)
    if (!l) {
      if (!b || (hg && hg !== hb)) novas.push(nova(g))
      continue
    }
    usadas.add(l)
    const hl = horaFim(l)
    // o bloco e o rótulo do gravado, se a página não mudou o rótulo
    const deLa =
      g.bloco && (rotulo(l) === n || (b && rotulo(l) === rotulo(b)))
        ? { n: g.n, bloco: g.bloco }
        : {}
    if (hg === hb) {
      const confirmado = rowBlock(g) && !rowBlock(l) && !(b && rowBlock(b))
      const comMissao = g.bloco?.missao && l.bloco && !l.bloco.missao
      if (hg && hl === hg && rotulo(l) === n && (confirmado || comMissao)) mudadas.set(l, deLa)
    } else if (hg && (!hl || (hl === hb && deLa.bloco))) mudadas.set(l, { ...deLa, fim: g.fim })
    else if (!hg && hl && hl === hb) mudadas.set(l, { ...deLa, fim: '' })
  }
  if (mudadas.size === 0 && novas.length === 0) return local
  const linhas = local.map((l) => (mudadas.has(l) ? { ...l, ...mudadas.get(l) } : l))
  return novas.length ? [...linhas.filter(escrita), ...novas] : linhas
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
/** As linhas de um registo sem o que é só do ecrã. */
const bare = (rows) =>
  JSON.stringify((Array.isArray(rows) ? rows : []).map(({ _id, ...row }) => row))

/** Os campos de lá onde aqui não se mexeu desde `base`; o mesmo objecto se nada muda. */
function mergeFields(local, stored, base) {
  if (!isObject(stored)) return local
  const changed = Object.entries(stored).filter(
    ([k, v]) => v !== local[k] && (local[k] ?? null) === (base?.[k] ?? null),
  )
  return changed.length ? { ...local, ...Object.fromEntries(changed) } : local
}

/**
 * A checklist da página com a que outro separador gravou entretanto, numa
 * fusão a três: um campo que a página não mudou desde `base` fica com o de
 * lá, um que ela mudou fica com o seu, e o registo de voos junta-se voo a voo
 * (mergeFlightLog). Os GCP, sem nada que os identifique, vão inteiros.
 * @param {Record<string, any>} local as partes a fundir (as que faltam não saem)
 * @param {any} stored o que está gravado agora
 * @param {any} base o que a página conhecia
 * @param {(row: any) => any} [nova] a linha de voo local feita de uma gravada
 * @returns {Record<string, any>} as partes de `local`; cada uma é a mesma quando não muda
 */
export function mergeChecklist(local, stored, base, nova) {
  const out = { ...local }
  for (const k of ['checked', 'missao', 'notas'])
    if (k in local) out[k] = mergeFields(local[k], stored?.[k], base?.[k])
  if ('voos' in local) out.voos = mergeFlightLog(local.voos, stored?.voos, base?.voos, nova)
  if (
    'gcps' in local &&
    Array.isArray(stored?.gcps) &&
    bare(local.gcps) === bare(base?.gcps) &&
    bare(stored.gcps) !== bare(local.gcps)
  )
    out.gcps = stored.gcps
  return out
}
