/**
 * A geometria de um ficheiro de projecto, antes de qualquer conta: coordenadas que são graus
 * do mundo, contornos de uma dimensão que se voa e vértices que a aplicação aguenta. Um vértice
 * em 1e300, ou um buraco com 250 000, deixavam o separador do browser parado. Lógica pura.
 */
import { MAX_SPAN_DEG, LINE_VERTICES_LIMIT } from './limits/imports.js'
import { PROJECT_RING_VERTICES, PROJECT_VERTICES } from './limits/projectFile.js'
import { isPoint } from './projectFields.js'

const list = (v) => (Array.isArray(v) ? v : [])

/** @typedef {{key: string, vars: Record<string, any>}} Refusal a chave do texto e o que ele diz */

/**
 * Porque é que a geometria do ficheiro não se abre; null se se abre, ou se nem listas de
 * pontos são (quem lê recusa-as, projectMigration.js).
 * @param {any} p o ficheiro lido
 * @returns {Refusal|null}
 */
export function geometryRefusal(p) {
  const rings = [
    ...list([p?.ring].filter(Boolean)),
    ...list(p?.holes),
    ...list(p?.cells),
    ...list(p?.split?.outsideZones),
  ].filter(Array.isArray)
  // a forma inteira das zonas cortadas; uma que não se lê fica por saber, não recusa o ficheiro
  const cuts = list(p?.split?.cutZones)
    .map((c) => c?.ring)
    .filter(Array.isArray)
  // as linhas dos voos feitos fixos, juntas, como uma linha só
  const flown = list(p?.split?.fixedFlights?.flights)
    .flatMap((f) => [...list(f?.lines), ...list(f?.ties)])
    .flatMap(list)
  if (flown.length > PROJECT_VERTICES)
    return { key: 'project.err.vertices', vars: { n: flown.length, max: PROJECT_VERTICES } }
  const lines = [p?.corridorConfig?.centreline, p?.faceConfig?.baseline].filter(Array.isArray)
  const many = (n, max) => ({ key: 'project.err.vertices', vars: { n, max } })
  // os números primeiro: ler vértice a vértice é o que custa
  const all = [...rings, ...cuts]
  const longest = all.reduce((n, r) => Math.max(n, r.length), 0)
  if (longest > PROJECT_RING_VERTICES) return many(longest, PROJECT_RING_VERTICES)
  const total = all.reduce((n, r) => n + r.length, 0)
  if (total > PROJECT_VERTICES) return many(total, PROJECT_VERTICES)
  const line = lines.reduce((n, l) => Math.max(n, l.length), 0)
  if (line > LINE_VERTICES_LIMIT) return many(line, LINE_VERTICES_LIMIT)
  for (const path of [...rings, ...cuts.filter((r) => r.every(isPoint)), ...lines]) {
    for (const c of path)
      if (Array.isArray(c) && c.length >= 2 && c.every(Number.isFinite) && !isPoint(c))
        return { key: 'project.err.range', vars: { lon: short(c[0]), lat: short(c[1]) } }
    const span = Math.max(
      ...[0, 1].map((k) => {
        const v = path.map((c) => c?.[k]).filter(Number.isFinite)
        return v.length ? Math.max(...v) - Math.min(...v) : 0
      }),
    )
    if (span > MAX_SPAN_DEG)
      return { key: 'project.err.span', vars: { deg: Math.round(span), max: MAX_SPAN_DEG } }
  }
  return null
}

/** Um número curto, também com 300 algarismos. */
const short = (v) => String(Number(v.toPrecision(6)))
