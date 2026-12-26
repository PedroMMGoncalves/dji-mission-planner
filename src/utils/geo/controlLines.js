// Linhas de controlo e fiadas de amarração: os troços, as colunas a mais e o corte por voo.
import { M_PER_DEG_LAT, metersPerDegLon } from '../units.js'
import { SAME_POINT_M, shortDistM } from './distance.js'

/** Limites do processamento dos dados magnéticos para os cruzamentos (#91):
 * linhas com menos de 100 m úteis são recusadas, um troço de controlo tem de
 * ter 100 m, e o valor num cruzamento vem das leituras 10 m para cada lado. */
export const CONTROL_MIN_M = 100
export const CONTROL_END_MARGIN_M = 10

/** Dois cruzamentos da mesma linha só dão a deriva se estiverem a esta
 * distância um do outro, ou mais (#99, #106). */
export const CONTROL_SEP_M = 30

/** Dois troços de controlo na mesma coluna (a menos de 1 m) que se sobrepõem,
 * ou cujas pontas ficam a esta distância ou menos, voam-se num só (#198). */
export const CONTROL_JOIN_M = 10
export const CONTROL_SAME_COLUMN_M = 1

/**
 * Junta os troços de controlo da mesma coluna que se tocam ou sobrepõem
 * (#198): as pontas coincidentes eram waypoints repetidos, que bloqueiam a
 * exportação, e a parte comum voava-se duas vezes. Dois troços afastados
 * ficam como estão, e nenhuma junção atravessa uma zona a não sobrevoar.
 * O troço junto fica na coluna da sua parte mais comprida.
 * @param {any[]} items `{x, lo, hi}`: cada troço voado, de `lo` a `hi` na coluna `x`
 * @param {{xTol: number, gap: number, eps: number,
 *   barrier?: ((x: number, lo: number, hi: number) => boolean)|null}} o
 *   `barrier`: a coluna x não se pode voar entre lo e hi; `eps`: a folga nas
 *   pontas, que podem acabar mesmo no limite da zona
 * @returns {Array<{x: number, lo: number, hi: number, parts: any[]}>}
 */
export function joinControls(items, { xTol, gap, eps, barrier = null }) {
  /** @type {Array<{x: number, lo: number, hi: number, len: number, parts: any[]}>} */
  const out = []
  for (const it of [...items].sort((a, b) => a.lo - b.lo)) {
    const len = it.hi - it.lo
    const to = out.find((g) => {
      if (Math.abs(g.x - it.x) >= xTol || it.lo > g.hi + gap) return false
      const x = len > g.len ? it.x : g.x
      return !barrier?.(x, g.lo + eps, Math.max(g.hi, it.hi) - eps)
    })
    if (!to) {
      out.push({ x: it.x, lo: it.lo, hi: it.hi, len, parts: [it] })
      continue
    }
    if (len > to.len) {
      to.x = it.x
      to.len = len
    }
    to.hi = Math.max(to.hi, it.hi)
    to.parts.push(it)
  }
  return out
}

/**
 * Um troço de controlo que começa onde a linha anterior acaba (#198), com esse
 * extremo 1 m mais dentro; se já tem o mínimo à justa, 1 m mais fora.
 * @param {number[]|undefined} p o fim da linha anterior
 * @param {number[][]} seg pela ordem de voo
 * @param {number} overshootM
 * @param {number} [minM] o comprimento útil mínimo; 0 numa fiada de amarração,
 *   que assim nunca passa do contorno
 */
export function startAwayFrom(p, seg, overshootM, minM = CONTROL_MIN_M) {
  if (!p || shortDistM(p, seg[0]) >= SAME_POINT_M) return seg
  const len = shortDistM(seg[0], seg[1])
  const inwards = !(minM > 0) || len - 2 * overshootM >= minM + 1
  const by = inwards ? Math.min(1, len / 2) / len : -1 / len
  const [[x0, y0], [x1, y1]] = seg
  return [[x0 + (x1 - x0) * by, y0 + (y1 - y0) * by], seg[1]]
}

/** Quanto o troço útil de um troço de controlo passa para lá da primeira e da
 * última linha que cruza (m): os 10 m do processamento e mais 1. À justa, a
 * passagem de graus a metros tirava-lhes centímetros, e a linha do bordo ficava
 * com menos de dois cruzamentos (#199). */
export const CONTROL_PAD_M = CONTROL_END_MARGIN_M + 1

/**
 * Troços de controlo adicionais (#91). As fiadas de controlo, centradas na
 * área, não chegam às linhas curtas dos cantos de uma área que não é
 * rectangular; o nivelamento quer dois cruzamentos por linha. Para cada
 * troço de linha com menos de dois (ou com dois a menos de `minSep` um do
 * outro, #106), do mais curto para o mais comprido, acrescenta-se uma coluna
 * a um quarto e outra a três quartos do troço (só a mais afastada da fiada
 * que já o cruza, se houver uma; noutra posição, se aí a coluna só cruzar
 * esse troço). Cada coluna
 * cobre as linhas vizinhas contíguas na mesma condição e continua uma linha
 * para cada lado, para cruzar uma linha que já tem dois cruzamentos: é o
 * que liga o canto ao resto da rede. Os limites são os do processamento:
 * um cruzamento a menos de `endMargin` do extremo útil não conta (o valor
 * no cruzamento vem das leituras de um lado e do outro), troços de linha
 * mais curtos do que `minLen` ficam de fora, e uma coluna que cruze uma só
 * linha não é acrescentada (não seria reconhecida como linha de controlo).
 * Tudo no referencial rodado (linhas horizontais), em graus.
 * @param {Array<[number, number[][]]>} rows [y, [[xa, xb], ...]] por linha
 * @param {Array<number|{x: number, ya: number, yb: number}>} xsTie fiadas de
 *   controlo que já existem: o x (a coluna inteira) ou o troço entre ya e yb
 * @param {{minLen: number, endMargin?: number, minSep?: number,
 *   barrier?: ((x: number, y0: number, y1: number) => boolean)|null, tail?: number,
 *   grid?: {x0: number, step: number}|null}} o em graus de x;
 *   `grid`: a malha das fiadas regulares; as colunas novas ficam nela, a meio
 *   ou a um quarto de dois intervalos, sempre que isso dê os cruzamentos (#180);
 *   `barrier`: a coluna x não se pode voar entre y0 e y1 (uma zona a não
 *   sobrevoar mais estreita do que o espaçamento, #143); `tail`, em graus de y,
 *   o que a coluna voa para lá das linhas dos extremos
 * @returns {Array<{x: number, ya: number, yb: number}>}
 */
export function extraControlColumns(
  rows,
  xsTie,
  { minLen, endMargin = 0, minSep = 0, barrier = null, tail = 0, grid = null },
) {
  const segs = []
  rows.forEach(([y, list], row) => {
    for (const [xa, xb] of list) segs.push({ row, y, xa, xb, hits: [] })
  })
  const inside = (s, x) => x >= s.xa + endMargin && x <= s.xb - endMargin
  // uma fiada que já existe: um x (a coluna inteira) ou { x, ya, yb } (só
  // as linhas entre ya e yb, #102: um troço que não chega a ser linha de
  // controlo não conta)
  const cols = xsTie.map((c) => (typeof c === 'number' ? { x: c, ya: -Infinity, yb: Infinity } : c))
  for (const s of segs)
    for (const c of cols)
      if (inside(s, c.x) && s.y >= c.ya - 1e-12 && s.y <= c.yb + 1e-12) s.hits.push(c.x)
  // #106: dois cruzamentos, afastados minSep ou mais
  const ok = (s) => s.hits.length >= 2 && Math.max(...s.hits) - Math.min(...s.hits) >= minSep
  const spread = (s, x) =>
    s.hits.length === 0 || Math.max(...s.hits.map((h) => Math.abs(x - h))) >= minSep
  const out = []
  const todo = segs.filter((s) => s.xb - s.xa >= minLen).sort((p, q) => p.xb - p.xa - (q.xb - q.xa))
  const at = (row, x) => segs.find((t) => t.row === row && inside(t, x))
  // as linhas que uma coluna em x cobre: a própria, as vizinhas contíguas
  // que também precisam, e mais uma de cada lado
  const runFor = (s, x) => {
    const run = [s]
    for (const step of [1, -1]) {
      let r = s.row + step
      let from = s
      const next = () => {
        const t = at(r, x)
        return t && !barrier?.(x, Math.min(from.y, t.y), Math.max(from.y, t.y)) ? t : null
      }
      let t = next()
      while (t && !ok(t)) {
        run.push(t)
        from = t
        r += step
        t = next()
      }
      if (t) run.push(t)
    }
    return run
  }
  for (const s of todo) {
    for (let pass = 0; pass < 2 && !ok(s); pass++) {
      const L = s.xb - s.xa
      const dist = (x) => (s.hits.length ? Math.min(...s.hits.map((h) => Math.abs(x - h))) : 0)
      // a um quarto e a três quartos (a mais afastada da fiada que já cruza
      // a linha primeiro); se a coluna aí só cruzar esta linha, as vizinhas
      // estão desalinhadas e tentam-se outras posições (#106)
      const quarters = [1 / 4, 3 / 4].map((k) => s.xa + L * k).sort((p, q) => dist(q) - dist(p))
      const others = [1 / 2, 1 / 8, 7 / 8, 3 / 8, 5 / 8].map((k) => s.xa + L * k)
      // na malha: a posição mais próxima de cada quarto, se não se afastar
      // dele mais de um quarto da linha nem ficar a menos disso da fiada que
      // já a cruza
      // (a meio de dois intervalos; numa linha curta, a um quarto deles)
      const onGrid = (grid?.step > 0 ? [grid.step / 2, grid.step / 4] : []).flatMap((g) =>
        quarters
          .map((q) => ({ q, x: grid.x0 + Math.round((q - grid.x0) / g) * g }))
          .filter(({ q, x }) => Math.abs(x - q) <= L / 4)
          .map(({ x }) => x)
          .filter((x) => s.hits.length === 0 || dist(x) >= L / 4),
      )
      let done = false
      for (const x of [...onGrid, ...quarters, ...others]) {
        if (!inside(s, x) || !spread(s, x)) continue
        const run = runFor(s, x)
        // uma coluna que cruze uma só linha não é linha de controlo
        if (run.length < 2) continue
        const ys = run.map((t) => t.y)
        // nem onde a coluna passa para lá da primeira e da última linha
        if (barrier?.(x, Math.min(...ys) - tail, Math.max(...ys) + tail)) continue
        for (const t of run) t.hits.push(x)
        out.push({ x, ya: Math.min(...ys), yb: Math.max(...ys) })
        done = true
        break
      }
      if (!done) break
    }
  }
  return out
}

/**
 * O troço de uma linha de controlo que cruza as linhas de um voo: do
 * primeiro ao último cruzamento, mais o prolongamento em cada extremo, sem
 * sair da linha de controlo do plano. Contas em metros, num plano local.
 * Só contam os cruzamentos no troço útil das linhas (sem o prolongamento,
 * #102). Com menos de dois não há troço (null).
 * `marginM`: quanto o troço útil passa para lá do primeiro e do último
 * cruzamento (a janela de leituras que o processamento ajusta em cada
 * cruzamento); `minUsefulM`: comprimento útil mínimo, a que o troço é
 * alongado, sobre as linhas vizinhas, e abaixo do qual não há troço.
 * @param {number[][]} tie linha de controlo [[lon, lat], [lon, lat]]
 * @param {number[][][]} lines linhas do voo
 * @param {number} overshootM
 * @param {number} [marginM]
 * @param {number} [minUsefulM]
 * @returns {number[][]|null}
 */
export function clipControlLine(tie, lines, overshootM = 0, marginM = 0, minUsefulM = 0) {
  return controlClip(tie, lines, overshootM, marginM, minUsefulM)?.seg ?? null
}

/**
 * Quantas linhas uma linha de controlo cruza no troço útil delas.
 * @param {number[][]} tie
 * @param {number[][][]} lines
 * @param {number} overshootM
 */
export function controlHits(tie, lines, overshootM = 0) {
  return controlCuts(tie, lines, overshootM)?.ts.length ?? 0
}

/** Posições (m, ao longo da linha de controlo) dos cruzamentos úteis. */
function controlCuts(tie, lines, overshootM) {
  const c = controlCutter(tie, overshootM)
  if (!c) return null
  const ts = []
  for (const seg of lines) {
    const t = c.at(seg)
    if (t != null) ts.push(t)
  }
  return { ...c, ts }
}

/** O referencial de uma linha de controlo, e `at(linha)`: onde a cruza (m), ou null. */
export function controlCutter(tie, overshootM) {
  const [P, Q] = tie
  const kx = metersPerDegLon(P[1])
  const xy = (p) => [(p[0] - P[0]) * kx, (p[1] - P[1]) * M_PER_DEG_LAT]
  const q = xy(Q)
  const L = Math.hypot(q[0], q[1])
  if (!(L > 0)) return null
  const u = [q[0] / L, q[1] / L]
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0]
  const o = Math.max(0, overshootM)
  const at = (seg) => {
    const a = xy(seg[0])
    const b = xy(seg[seg.length - 1])
    const d = [b[0] - a[0], b[1] - a[1]]
    const den = cross(u, d)
    if (Math.abs(den) < 1e-9) return null
    const t = cross(a, d) / den
    const s = cross(a, u) / den
    // o troço útil da linha: sem o prolongamento (2 mm de folga)
    const len = Math.hypot(d[0], d[1])
    const m = len > 2 * o ? o / len : 0
    const eps = len > 0 ? 0.002 / len : 0
    return s >= m - eps && s <= 1 - m + eps && t >= -1 && t <= L + 1 ? t : null
  }
  return { P, kx, u, L, o, at }
}

function controlClip(tie, lines, overshootM, marginM, minUsefulM) {
  return clipFrom(controlCuts(tie, lines, overshootM), marginM, minUsefulM)
}

/** Folga do comprimento mínimo de um troço de controlo (m), a do processamento. */
const CLIP_TOL_M = 0.05

/** O troço a voar, das posições dos cruzamentos (controlCuts). */
export function clipFrom(c, marginM, minUsefulM) {
  if (!c || c.ts.length < 2) return null
  const { P, kx, u, L, o, ts } = c
  const pad = o + Math.max(0, marginM)
  let t0 = Math.max(0, Math.min(...ts) - pad)
  let t1 = Math.min(L, Math.max(...ts) + pad)
  // comprimento útil mínimo: alonga-se para os dois lados, dentro da linha
  const want = Math.max(0, minUsefulM) + 2 * o
  if (t1 - t0 < want) {
    const more = (want - (t1 - t0)) / 2
    t0 -= more
    t1 += more
    if (t0 < 0) {
      t1 = Math.min(L, t1 - t0)
      t0 = 0
    }
    if (t1 > L) {
      t0 = Math.max(0, t0 - (t1 - L))
      t1 = L
    }
    // os troços do plano têm o mínimo à justa, e a conversão entre graus e
    // metros tira-lhes milímetros: com 1e-6 m caíam (#155)
    if (t1 - t0 < want - CLIP_TOL_M) return null
  }
  if (!(t1 - t0 > 1)) return null
  const at = (t) => [P[0] + (u[0] * t) / kx, P[1] + (u[1] * t) / M_PER_DEG_LAT]
  return { seg: [at(t0), at(t1)], n: ts.length }
}
