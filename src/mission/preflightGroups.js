/**
 * Preflight para o ecrã: os itens de preflight.js por nível — bloqueios,
 * avisos e notas, por esta ordem — e, em cada nível, os do mesmo código
 * juntos num grupo quando há mais de um e o código tem tabela
 * (PREFLIGHT_TABLES): as quinze frases «Zona da base X reduzida…» passam a
 * uma tabela com uma linha por base. Um item sozinho fica com a frase de
 * sempre; um grupo leva um título, a parte comum das frases (a nota) e uma
 * coluna por número, sem perder nenhum. Cada código é um assunto, e conta uma vez.
 * Lógica pura: o ecrã só a mostra.
 */
import { GROUP_MIN } from './limits/preflight.js'

export { GROUP_MIN } from './limits/preflight.js'

/** Ordem dos níveis no ecrã. */
export const PREFLIGHT_LEVELS = /** @type {const} */ (['block', 'warn', 'info'])

/**
 * Colunas das tabelas e o seu alinhamento. Cada coluna tem o cabeçalho em
 * `preflight.col.<coluna>` e a célula em `preflight.cell.<coluna>`, um
 * texto com os params do item (ex.: «{relief} m a {at} m»).
 */
export const PREFLIGHT_COLUMNS = {
  base: 'left',
  flight: 'left',
  block: 'left',
  flights: 'left',
  zone: 'right',
  relief: 'right',
  requested: 'right',
  drop: 'right',
  noData: 'right',
  distance: 'right',
  time: 'right',
  transit: 'right',
  transitAlone: 'right',
  hidden: 'right',
  hiddenAt: 'right',
  radio: 'right',
  radioAt: 'right',
}

/**
 * Os códigos que se repetem, por base ou por voo, e a tabela de cada um:
 * `cols`, as colunas; `sort`, o param pelo qual as linhas vão do pior para
 * o melhor (sem ele ficam pela ordem do preflight, a das bases e a dos
 * voos); `note`, se há uma parte comum a dizer por cima da tabela (em
 * `preflight.groupNote.<código>`, com os params do primeiro item: o tempo
 * útil e o alcance visual são os mesmos em todos); `worst`, se a frase diz o
 * pior caso, o da primeira linha (`preflight.worst.<código>`), com a tabela
 * fechada. O título é `preflight.group.<código>`, com {count}.
 */
export const PREFLIGHT_TABLES = {
  'base-zone-drop': {
    cols: ['base', 'zone', 'relief', 'drop'],
    sort: 'drop',
    note: true,
    worst: true,
  },
  'base-zone-zero': {
    cols: ['base', 'relief', 'requested', 'drop'],
    sort: 'drop',
    note: true,
    worst: true,
  },
  'base-zone-reduced': { cols: ['base', 'zone', 'relief'], note: true },
  'base-zone-partial': { cols: ['base', 'noData'], sort: 'n', note: true },
  'base-zone-no-terrain': { cols: ['base', 'flights'], note: true },
  'block-no-base': { cols: ['flight', 'block'], note: true },
  'block-base-unreachable': {
    cols: ['flight', 'block', 'base', 'transitAlone'],
    sort: 'min',
    note: true,
    worst: true,
  },
  'block-vlos': {
    cols: ['flight', 'block', 'base', 'distance'],
    sort: 'm',
    note: true,
    worst: true,
  },
  'block-vlos-split': {
    cols: ['flight', 'block', 'base', 'distance'],
    sort: 'm',
    note: true,
    worst: true,
  },
  'block-vlos-split-grid': {
    cols: ['flight', 'block', 'base', 'distance'],
    sort: 'm',
    note: true,
    worst: true,
  },
  'block-vlos-detour': {
    cols: ['flight', 'block', 'base', 'distance'],
    sort: 'm',
    note: true,
    worst: true,
  },
  'block-vlos-zone': {
    cols: ['flight', 'block', 'base', 'distance', 'zone'],
    sort: 'm',
    note: true,
    worst: true,
  },
  'battery-block-base': {
    cols: ['flight', 'block', 'base', 'time', 'transit'],
    sort: 'min',
    note: true,
    worst: true,
  },
  'battery-block': { cols: ['flight', 'time'], sort: 'min', note: true, worst: true },
  'battery-block-grid': { cols: ['flight', 'time'], sort: 'min', note: true, worst: true },
  'block-viewshed': {
    cols: ['flight', 'base', 'hidden', 'hiddenAt'],
    sort: 'pct',
    note: true,
    worst: true,
  },
  'block-viewshed-minor': {
    cols: ['flight', 'base', 'hidden', 'hiddenAt'],
    sort: 'pct',
    worst: true,
  },
  'block-radio': {
    cols: ['flight', 'base', 'radio', 'radioAt'],
    sort: 'pct',
    note: true,
    worst: true,
  },
  'block-radio-minor': { cols: ['flight', 'base', 'radio', 'radioAt'], sort: 'pct', worst: true },
}

/**
 * As notas que se mostram à vista, como sugestão, e não com as outras (fechadas):
 * um DSM a baixa altura.
 */
export const PREFLIGHT_SUGGESTIONS = ['mag-coarse-terrain', 'mag-bare-terrain']

/**
 * Do pior para o melhor pelo param `key`; os empates ficam pela ordem que
 * tinham (o sort é estável) e os itens sem número vão para o fim (dois
 * -Infinity dão NaN, que o sort lê como empate).
 */
function worstFirst(items, key) {
  const v = (i) => {
    const n = Number(i.params?.[key])
    return Number.isFinite(n) ? n : -Infinity
  }
  return [...items].sort((a, b) => v(b) - v(a))
}

/**
 * @typedef {{level: string, code: string, params?: object}} PreflightItem
 * @typedef {{kind: 'item', level: string, item: PreflightItem, more: PreflightItem[]}
 *   | {kind: 'group', level: string, code: string, cols: string[], note: boolean,
 *      worst: boolean, items: PreflightItem[]}} PreflightEntry
 *   `more`: os outros do mesmo código sem tabela, cada um com a sua frase no mesmo cartão
 */

/**
 * Os itens por nível, com os grupos. `count`: os assuntos, um por código.
 * @param {PreflightItem[]} items
 * @returns {Array<{level: string, count: number, entries: PreflightEntry[]}>}
 */
export function groupPreflight(items) {
  const list = Array.isArray(items) ? items : []
  return PREFLIGHT_LEVELS.map((level) => {
    const own = list.filter((i) => i?.level === level)
    const repeats = new Map()
    for (const i of own) repeats.set(i.code, (repeats.get(i.code) ?? 0) + 1)
    const entries = []
    const groups = new Map()
    const alone = new Map()
    for (const i of own) {
      const table = PREFLIGHT_TABLES[i.code]
      if (!table || repeats.get(i.code) < GROUP_MIN) {
        const first = alone.get(i.code)
        if (first) {
          first.more.push(i)
          continue
        }
        const e = { kind: 'item', level, item: i, more: [] }
        alone.set(i.code, e)
        entries.push(e)
        continue
      }
      let g = groups.get(i.code)
      if (!g) {
        // o grupo fica no lugar do primeiro item do código
        const note = Boolean(table.note)
        const worst = Boolean(table.worst)
        g = { kind: 'group', level, code: i.code, cols: table.cols, note, worst, items: [] }
        groups.set(i.code, g)
        entries.push(g)
      }
      g.items.push(i)
    }
    for (const g of groups.values()) {
      const key = PREFLIGHT_TABLES[g.code].sort
      if (key) g.items = worstFirst(g.items, key)
    }
    return { level, count: entries.length, entries }
  })
}
