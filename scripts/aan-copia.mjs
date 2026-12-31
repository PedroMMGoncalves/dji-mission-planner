/**
 * Copia as interdições temporárias da página da AAN para o formato que a aplicação lê
 * (src/mission/airspace/aan.js). Corre no GitHub de hora a hora (.github/workflows/aan.yml),
 * e o resultado fica no ramo `dados-aan`.
 *
 *   node scripts/aan-copia.mjs <saída.json> [página já descarregada]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { AAN_RESTRICTIONS } from '../src/data/autoridades.js'
import { readAanPage } from '../src/mission/airspace/aan.js'

const [out, file] = process.argv.slice(2)
if (!out) throw new Error('falta o ficheiro de saída')

async function download() {
  const res = await fetch(AAN_RESTRICTIONS, { signal: AbortSignal.timeout(60000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return new Uint8Array(await res.arrayBuffer())
}

const bytes = file ? readFileSync(file) : await download()
const html = new TextDecoder('iso-8859-15').decode(bytes)
const copy = readAanPage(html, new Date().toISOString())
writeFileSync(out, JSON.stringify(copy))
console.log(`${copy.zones.length} interdições, ${copy.at}`)
for (const name of copy.unread) console.log(`::warning::por ler: ${name}`)
