import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as turf from '@turf/turf'
import JSZip from 'jszip'
import { OUT } from '../apoio/ambiente.mjs'
import { zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, abrirNotas, configure } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Divisão por linhas da câmara (#173, #178): cada KMZ, com a deslocação que o
// painel conta, cabe no tempo útil; as linhas repartem-se; e o tempo de cada
// voo é o do relevo quando se segue o terreno.
scenario('linhas-por-bateria', async () => {
  // a 8 m/s com 24 min, os voos em planta ficam tão cheios que o relevo já
  // não cabe neles
  const UTIL = 24
  const V = 8
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      battery: { usefulMin: UTIL },
      split: { mode: 'lines' },
      params: { altitude: 80, speed: V, angle: 90, crosshatch: true },
      terrainFollow: { enabled: false, tolerance: 1 },
    },
  )
  // o MDT não fica no projecto gravado: volta a importar-se
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.dem)
  await page.waitForFunction(
    () =>
      /MDT local dem\.tif|local DTM dem\.tif/.test(document.body.textContent) &&
      !document.querySelector('[data-testid="preflight-pill"]')?.textContent.includes('…'),
    null,
    { timeout: 20000 },
  )
  const voos = async () => {
    await abrirNoPainel(page, 'divisao')
    await page.getByTestId('block-row').first().waitFor({ state: 'attached', timeout: 20000 })
    const antes = []
    // espera que a lista estabilize (o plano refaz-se depois da pausa na escrita)
    for (let i = 0; i < 40; i++) {
      const t = JSON.stringify(await page.getByTestId('block-row').allInnerTexts())
      antes.push(t)
      if (antes.length > 4 && antes.slice(-4).every((x) => x === t)) break
      await page.waitForTimeout(250)
    }
    return page
      .getByTestId('block-row')
      .evaluateAll((l) => l.map((e) => Number(/(\d+) min/.exec(e.textContent)?.[1])))
  }
  const planta = await voos()
  const dica = await page.getByTestId('split-lines').innerText()
  check(
    'linhas: o cartão diz que a deslocação conta e que as linhas se repartem',
    /deslocação incluída/.test(dica) && /repartidas/.test(dica),
    dica,
  )
  check(
    'linhas: sem bases, os voos cabem e ficam parecidos',
    planta.length > 2 &&
      Math.max(...planta) <= UTIL &&
      Math.min(...planta) >= 0.5 * Math.max(...planta),
    planta.join(' '),
  )
  await page.getByTestId('split-lines').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'linhas-planta.png') })
  // a seguir o terreno: o tempo do KMZ, com a deslocação, cabe
  await configure(page, { tf: true })
  const relevo = await voos()
  check(
    'linhas: com o relevo os voos cheios já não cabem, e o corte refaz-se',
    relevo.length > planta.length && Math.max(...relevo) <= UTIL,
    `${planta.length} → ${relevo.length} voos: ${relevo.join(' ')}`,
  )
  await exportReady(page)
  await page.getByTestId('preflight-pill').click()
  await abrirNotas(page)
  const codigos = await page
    .getByTestId('preflight-list')
    .locator('[data-code]')
    .evaluateAll((l) => l.map((e) => e.dataset.code))
  check(
    'linhas: o preflight não avisa da bateria e diz que deslocação contou',
    !codigos.some((c) => /^battery/.test(c)) &&
      codigos.some((c) => /^no-base-(beside|relief)$/.test(c)),
    codigos.join(' '),
  )
  await page.screenshot({ path: join(OUT, 'linhas-relevo.png') })
  const conferirZip = async (nome, minutos, transito) => {
    const [, f] = await download(page, headerExport(page), join(OUT, nome))
    const zip = await JSZip.loadAsync(readFileSync(f))
    const kmz = Object.keys(zip.files)
      .filter((n) => n.endsWith('.kmz'))
      .sort()
    const total = []
    for (const n of kmz) {
      const z = await JSZip.loadAsync(await zip.file(n).async('nodebuffer'))
      const xml = await z.file('wpmz/waylines.wpml').async('string')
      const pts = [...xml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) => [
        +m[1],
        +m[2],
      ])
      const s = Number(/<wpml:duration>([\d.]+)/.exec(xml)[1])
      total.push((s + transito(pts[0], pts.at(-1)) / V) / 60)
    }
    const s = (l) => [...l].sort((a, b) => a - b)
    check(
      `linhas: ${nome}: a duração de cada KMZ com a deslocação cabe e é a que o painel mostra`,
      total.length === minutos.length &&
        Math.max(...total) <= UTIL + 0.01 &&
        s(total).every((m, i) => Math.abs(m - s(minutos)[i]) <= 0.55),
      `${total.map((m) => m.toFixed(1)).join(' ')} | ${minutos.join(' ')}`,
    )
  }
  const d = (a, b) => turf.distance(a, b, { units: 'meters' })
  await conferirZip('linhas-sem-base.zip', relevo, (a, b) => d(a, b) + 200)
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'linhas-relevo-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  // com uma base num canto, o corte conta a deslocação dela
  await page.evaluate(
    (point) => {
      const k = 'dji-mission-planner:project:v1'
      const p = JSON.parse(localStorage.getItem(k))
      p.bases = [{ id: 'l-a', label: 'A', point, radiusM: 50 }]
      localStorage.setItem(k, JSON.stringify(p))
    },
    toLL(100, 100),
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.dem)
  await zonesReady(page)
  const canto = await voos()
  check(
    'linhas: com a base num canto saem mais voos, e nenhum passa do tempo útil',
    canto.length > relevo.length && Math.max(...canto) <= UTIL,
    `${relevo.length} → ${canto.length} voos: ${canto.join(' ')}`,
  )
  await page.getByTestId('preflight-pill').click()
  const comBase = await page
    .getByTestId('preflight-list')
    .locator('[data-code]')
    .evaluateAll((l) => l.map((e) => e.dataset.code))
  check(
    'linhas: com a base, o preflight não avisa da bateria',
    comBase.length > 0 && !comBase.some((c) => /^battery/.test(c)),
    [...new Set(comBase)].join(' '),
  )
  await page.screenshot({ path: join(OUT, 'linhas-base-canto.png') })
  check('linhas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
