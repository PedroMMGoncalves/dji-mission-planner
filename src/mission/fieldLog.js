/**
 * A checklist de campo e o registo de voos no ficheiro de projecto: a leitura
 * do que o ficheiro traz e a sua junção com o que o browser já tem para a mesma
 * missão. A campanha faz-se às vezes em dois computadores: abrir o ficheiro não
 * pode apagar os voos marcados num nem no outro. Junta-se o que se soma sem
 * dúvida; quando os dois dizem coisas diferentes do mesmo voo, do mesmo item ou
 * da mesma nota, `conflict` manda perguntar. Lógica pura.
 */
import { matchFlightLog, rowBlock, rowEnd, rowFilled, rowLabel, rowMode } from './flownBlock.js'
import { textMark } from '../utils/textMark.js'
import { MAX_LOG_KEYS, MAX_LOG_ROWS, MAX_LOG_TEXT } from './limits/fieldLog.js'

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const text = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '')
/** Os pares de um objecto cujo valor passa em `read` (undefined: sai). */
const pick = (v, read) =>
  Object.fromEntries(
    Object.entries(isObject(v) ? v : {})
      .filter(([k]) => k.length <= 60 && k !== '__proto__')
      .slice(0, MAX_LOG_KEYS)
      .map(([k, x]) => [k, read(x, k)])
      .filter(([, x]) => x !== undefined),
  )
const asText = (v) =>
  typeof v === 'string' || Number.isFinite(v) ? String(v).slice(0, MAX_LOG_TEXT) : undefined
/** As linhas de uma tabela: texto nas colunas, e o bloco voado (flownBlock.js valida-o ao usar). */
const readRows = (v) =>
  (Array.isArray(v) ? v : [])
    .filter(isObject)
    .slice(0, MAX_LOG_ROWS)
    .map(({ _id, plano: _p, ...row }) =>
      pick(row, (x, k) => (k === 'bloco' ? (isObject(x) ? x : undefined) : asText(x))),
    )

/**
 * A checklist de um ficheiro de projecto, na forma em que se grava no browser
 * (ChecklistPage); null se não a traz ou se não é uma checklist.
 * @param {any} v
 */
export function readFieldLog(v) {
  if (!isObject(v)) return null
  const out = {}
  if (typeof v.savedAt === 'string') out.savedAt = v.savedAt.slice(0, 40)
  if (isObject(v.checked))
    out.checked = pick(v.checked, (x) => (typeof x === 'boolean' ? x : undefined))
  if (isObject(v.missao)) out.missao = pick(v.missao, asText)
  if (Array.isArray(v.voos)) out.voos = readRows(v.voos)
  if (Array.isArray(v.gcps)) out.gcps = readRows(v.gcps)
  if (isObject(v.notas)) out.notas = pick(v.notas, asText)
  return Object.keys(out).some((k) => k !== 'savedAt') ? out : null
}

/** O que uma checklist tem feito, para a dizer: voos feitos e itens marcados. */
export function fieldLogCounts(log) {
  return {
    flights: (Array.isArray(log?.voos) ? log.voos : []).filter((r) => rowLabel(r) && rowEnd(r))
      .length,
    items: Object.values(isObject(log?.checked) ? log.checked : {}).filter((v) => v === true)
      .length,
  }
}

/** O que a checklist preenche sozinha: não é diferença entre as duas. */
const AUTOMATIC = new Set(['missao', 'plataforma', 'data'])
/** As colunas de um voo que vêm do plano. */
const FROM_PLAN = new Set(['n', 'area', 'previsto', 'bloco', 'modo'])
const unwritten = (row) =>
  !rowFilled(Object.fromEntries(Object.entries(row ?? {}).filter(([k]) => !FROM_PLAN.has(k))))

/**
 * O resumo do que alguém escreveu ou marcou numa checklist, para saber se está num ficheiro:
 * '' sem nada escrito. As linhas do plano por voar, que se acertam sozinhas, não contam.
 * @param {any} log
 */
export function fieldLogMark(log) {
  const own = readFieldLog(log)
  if (!own) return ''
  const said = (o, skip = new Set()) =>
    Object.entries(o ?? {})
      .filter(([k, v]) => v && text(String(v)) !== '' && !skip.has(k))
      .sort(([a], [b]) => (a < b ? -1 : 1))
  const parts = [
    said(own.checked),
    said(own.missao, AUTOMATIC),
    (own.voos ?? []).filter((r) => !unwritten(r)).map((r) => said(r, FROM_PLAN)),
    (own.gcps ?? []).filter(rowFilled).map((r) => said(r)),
    said(own.notas),
  ]
  return parts.some((p) => p.length) ? textMark(JSON.stringify(parts)) : ''
}

/**
 * Preenche em `a` o que lhe falta com `b`; `clash` quando os dois têm textos
 * diferentes no mesmo campo.
 */
function fill(a, b, ignore = new Set()) {
  const out = { ...a }
  let clash = false
  for (const [k, v] of Object.entries(b ?? {})) {
    if (k === 'bloco') {
      if (!out.bloco) out.bloco = v
    } else if (text(v) === '') continue
    else if (text(out[k]) === '') out[k] = v
    else if (text(out[k]) !== text(v) && !ignore.has(k)) clash = true
  }
  return { out, clash }
}

/** A linha de `rows` (livres) do mesmo voo que `row`, pelo bloco e pela missão voada. */
function sameFlight(rows, row) {
  if (!rowBlock(row)) return undefined
  // uma linha desmarcada guarda o bloco: é a do mesmo voo, por fazer
  const flights = rows
    .filter(rowBlock)
    .map((r, i) => ({ r, blockId: r.bloco.id, label: String(i), bloco: r.bloco }))
  const asFlown = { ...row, fim: rowEnd(row) || '—' }
  const hit = matchFlightLog([asFlown], flights).flightOf.get(asFlown)
  return /** @type {any} */ (hit)?.r
}

/** Os registos de voos dos dois lados. */
function mergeRows(here, file) {
  const out = [...here]
  const used = new Set()
  let clash = false
  const put = (from, to) => {
    out[out.indexOf(from)] = to
    used.add(to)
  }
  // primeiro os feitos: ficam com a sua linha antes de as por fazer a ocuparem
  const order = [...file].sort((a, b) => Number(!rowEnd(a)) - Number(!rowEnd(b)))
  for (const g of order) {
    if (!rowFilled(g)) continue
    const free = out.filter((r) => !used.has(r) && rowFilled(r))
    const twin =
      sameFlight(
        free.filter((r) => rowEnd(r) === rowEnd(g)),
        g,
      ) ?? sameFlight(free, g)
    if (twin) {
      // feito num lado e desmarcado no outro: não se sabe qual é o último
      const unmarked = Boolean(rowEnd(twin)) !== Boolean(rowEnd(g))
      // a hora de um voo é uma só; o rótulo e o previsto são os de quando se voou
      const { out: row, clash: c } = fill(twin, g, FROM_PLAN)
      clash ||= c || unmarked
      put(twin, row)
      continue
    }
    const sameLabel = free.filter((r) => rowLabel(r) === rowLabel(g) && rowMode(r) === rowMode(g))
    const both = sameLabel.find((r) => rowEnd(r) && rowEnd(g) && !(rowBlock(r) && rowBlock(g)))
    if (both) {
      // sem o bloco num dos lados só há o rótulo: a mesma hora é o mesmo voo
      const { out: row, clash: c } = fill(both, g, FROM_PLAN)
      clash ||= c
      put(both, row)
      continue
    }
    // outra área é outro voo, de outro plano: junta-se à parte
    const sameArea = (r) => !text(r.area) || !text(g.area) || text(r.area) === text(g.area)
    const open = sameLabel.find(
      (r) => !rowEnd(r) && !(rowBlock(r) && rowBlock(g)) && (unwritten(r) || sameArea(r)),
    )
    if (!rowEnd(g) && unwritten(g)) {
      // uma linha do plano em que ninguém escreveu: só falta onde não há registo
      if (sameLabel.length === 0 && !out.some((r) => rowLabel(r))) out.push(g)
      continue
    }
    if (open && unwritten(open)) put(open, g)
    else if (open) {
      const { out: row, clash: c } = fill(open, g, FROM_PLAN)
      clash ||= c
      // o bloco voado é o de quem o voou
      put(open, rowEnd(g) ? { ...row, n: g.n, area: g.area ?? row.area } : row)
    } else {
      out.push(g)
      used.add(g)
    }
  }
  return { rows: out, clash }
}

/** Os GCP, pelo nome (ou pelo número, sem ele). */
function mergeGcps(here, file) {
  const id = (r) => text(r.ident) || text(r.n)
  const out = here.filter(rowFilled)
  let clash = false
  for (const g of file.filter(rowFilled)) {
    const i = id(g) ? out.findIndex((r) => id(r) === id(g)) : -1
    if (i < 0) {
      if (!out.some((r) => JSON.stringify(r) === JSON.stringify(g))) out.push(g)
      continue
    }
    const f = fill(out[i], g)
    clash ||= f.clash
    out[i] = f.out
  }
  return { rows: out.length ? out : here, clash }
}

/**
 * A checklist do browser com a do ficheiro.
 * @param {any} here a gravada no browser (null: nenhuma)
 * @param {any} file a do ficheiro (readFieldLog; null: não a traz)
 * @returns {{log: any, conflict: boolean, changed: boolean}} `log`: as duas juntas (nada se
 *   perde se não há `conflict`); `changed`: o ficheiro acrescentou alguma coisa ao browser
 */
export function mergeFieldLogs(here, file) {
  if (!file) return { log: here ?? null, conflict: false, changed: false }
  // sem as chaves internas, como o ficheiro: comparam-se coisas iguais
  const own = readFieldLog(here)
  if (!own) return { log: file, conflict: false, changed: true }
  let conflict = false
  const checked = { ...own.checked }
  for (const [k, v] of Object.entries(file.checked ?? {})) {
    if (checked[k] === undefined) checked[k] = v
    else if (checked[k] !== v) conflict = true
  }
  const missao = fill(own.missao, file.missao, AUTOMATIC)
  const notas = fill(own.notas, file.notas)
  const voos = mergeRows(own.voos ?? [], file.voos ?? [])
  const gcps = mergeGcps(own.gcps ?? [], file.gcps ?? [])
  conflict ||= missao.clash || notas.clash || voos.clash || gcps.clash
  const log = {
    ...own,
    checked,
    missao: missao.out,
    voos: voos.rows,
    gcps: gcps.rows,
    notas: notas.out,
  }
  const parts = (x) =>
    JSON.stringify([
      Object.entries(x.checked ?? {})
        .filter(([, v]) => v)
        .sort(),
      Object.entries(x.missao ?? {}).filter(([, v]) => text(v)),
      (x.voos ?? []).filter(rowFilled),
      (x.gcps ?? []).filter(rowFilled),
      Object.entries(x.notas ?? {}).filter(([, v]) => text(v)),
    ])
  return { log, conflict, changed: parts(log) !== parts(own) }
}
