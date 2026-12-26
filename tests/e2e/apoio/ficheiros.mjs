/** Leitura dos ficheiros exportados: KMZ, KML, ZIP e PDF. */
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { toM } from '../fixtures.mjs'

export const PASS_MODE = 'toPointAndPassWithContinuityCurvature'
export const STOP_MODE = 'toPointAndStopWithDiscontinuityCurvature'
export const turnModes = (wpml) =>
  [...wpml.matchAll(/<wpml:waypointTurnMode>([^<]+)</g)].map((m) => m[1])

export const plano = { toM, ground: () => 0 }

// os dois ficheiros do KMZ (readRoutes só devolve o waylines)
export async function kmzTextos(file) {
  const z = await JSZip.loadAsync(readFileSync(file))
  return {
    template: await z.file('wpmz/template.kml').async('string'),
    waylines: await z.file('wpmz/waylines.wpml').async('string'),
  }
}

export const kmlRing = (file) => {
  const m = readFileSync(file, 'utf8').match(/<coordinates>([^<]*)<\/coordinates>/)
  return m[1]
    .trim()
    .split(/\s+/)
    .map((c) => c.split(',').map(Number))
}
export const centro = (r) => [
  r.reduce((s, p) => s + p[0], 0) / r.length,
  r.reduce((s, p) => s + p[1], 0) / r.length,
]

/** Nomes dos KMZ dentro de um ZIP, pela ordem em que lá estão. */
export const zipOrder = async (file) =>
  Object.keys((await JSZip.loadAsync(readFileSync(file))).files).filter((n) => n.endsWith('.kmz'))
/** Os ficheiros de um ZIP de KML, o nome e o texto, pela ordem em que lá estão. */
export async function zipTexts(file) {
  const zip = await JSZip.loadAsync(readFileSync(file))
  const out = []
  for (const [name, entry] of Object.entries(zip.files))
    if (!entry.dir) out.push(`${name}\n${await entry.async('string')}`)
  return out.join('\n')
}

/** Páginas de um PDF (os objectos /Type /Page). */
export const paginasPdf = (buf) =>
  (buf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length
