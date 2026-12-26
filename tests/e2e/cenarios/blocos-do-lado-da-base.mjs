import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import JSZip from 'jszip'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { download, headerExport } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Sentido dos blocos (#184): os KMZ que a aplicação exporta começam e acabam do
// lado da base; mudá-la de lado vira-os.
scenario('blocos-do-lado-da-base', async () => {
  const geojson = join(OUT, 'sentido-area.geojson')
  const cantos = [toLL(0, 0), toLL(1800, 0), toLL(1800, 1200), toLL(0, 1200)]
  writeFileSync(geojson, JSON.stringify({ type: 'Polygon', coordinates: [[...cantos, cantos[0]]] }))
  const medias = []
  for (const [lado, x] of [
    ['oeste', -150],
    ['leste', 1950],
  ]) {
    const { page, errors } = await comProjecto(
      { area: geojson, dem: false },
      {
        drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
        battery: { usefulMin: 30 },
        split: { mode: 'battery', mosaic: 3 },
        params: { altitude: 100, speed: 10, angle: 90 },
        bases: [{ id: 's-a', label: 'A', point: toLL(x, 600), radiusM: 100 }],
      },
    )
    await exportReady(page)
    const [, f] = await download(page, headerExport(page), join(OUT, `sentido-${lado}.zip`))
    const zip = await JSZip.loadAsync(readFileSync(f))
    const xs = []
    for (const n of Object.keys(zip.files).filter((k) => k.endsWith('.kmz'))) {
      const z = await JSZip.loadAsync(await zip.file(n).async('nodebuffer'))
      const xml = await z.file('wpmz/waylines.wpml').async('string')
      const lon = [...xml.matchAll(/<coordinates>\s*([-\d.]+),/g)].map((m) => +m[1])
      xs.push((lon[0] + lon.at(-1)) / 2)
    }
    medias.push(xs.reduce((p, q) => p + q, 0) / xs.length)
    check(`sentido, base a ${lado}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
  }
  check(
    'sentido: com a base a leste, os voos começam e acabam mais a leste',
    medias[1] - medias[0] > (toLL(100, 0)[0] - toLL(0, 0)[0]) * 1,
    medias.map((m) => m.toFixed(5)).join(' → '),
  )
  return { page: null }
})
