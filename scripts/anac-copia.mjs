/**
 * Copia as zonas geográficas da ANAC para o formato que a aplicação lê
 * (src/mission/airspace/anac.js). Corre no GitHub de tempos a tempos
 * (.github/workflows/anac.yml), e o resultado fica no ramo `dados`.
 *
 *   node scripts/anac-copia.mjs <saída.json> [ficheiro ED-318 já descarregado]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { compactCopy } from '../src/mission/airspace/anac.js'

const SOURCE = 'https://dnt.anac.pt/index.php?action=download-json'
const [out, file] = process.argv.slice(2)
if (!out) throw new Error('falta o ficheiro de saída')

async function download() {
  for (let turn = 1; ; turn++) {
    try {
      const res = await fetch(SOURCE, { signal: AbortSignal.timeout(90000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (err) {
      if (turn === 3) throw err
      await new Promise((r) => setTimeout(r, 20000))
    }
  }
}

const raw = file ? readFileSync(file, 'utf8') : await download()
const copy = compactCopy(JSON.parse(raw.replace(/^\uFEFF/, '')), new Date().toISOString())
const text = JSON.stringify(copy)
writeFileSync(out, text)
console.log(`${copy.zones.length} zonas, ${Math.round(text.length / 1024)} KB, ${copy.at}`)
