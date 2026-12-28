import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import JSZip from 'jszip'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { exportKmz, headerExport } from '../apoio/exportar.mjs'
import { kmzTextos } from '../apoio/ficheiros.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, modo } from '../apoio/painel.mjs'
import { rectRing, toLL } from '../fixtures.mjs'

// Desfazer uma importação repõe tudo o que ela mudou (#153): a marca «não
// sobrevoar» ao importar outra área, e a altura ao importar um KMZ. A circular
// não contorna as zonas: cruzá-las bloqueia a exportação (#154).
scenario('desfazer-importacao', async () => {
  const zona = [toLL(1200, 800), toLL(1600, 800), toLL(1600, 1200), toLL(1200, 1200)]
  const area = join(OUT, 'area-desfazer.geojson')
  const outra = join(OUT, 'area-outra.geojson')
  const escreve = (file, coordinates) =>
    writeFileSync(
      file,
      JSON.stringify({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates },
      }),
    )
  escreve(area, [rectRing, [...zona, zona[0]]])
  const canto = [toLL(300, 300), toLL(700, 300), toLL(700, 600), toLL(300, 600)]
  escreve(outra, [[...canto, canto[0]]])
  const { page, errors } = await openMission({ area })
  const importar = page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
  const alturaAntes = async () => {
    await exportReady(page)
    const { waylines } = await kmzTextos(await exportKmz(page, join(OUT, 'desfazer.kmz')))
    return waylines.match(/<wpml:executeHeight>([^<]*)/)[1]
  }
  await configure(page, { tf: true })
  const codigos = async () => {
    if ((await page.getByTestId('preflight-list').count()) === 0)
      await page.getByTestId('preflight-pill').click()
    const cs = await page
      .getByTestId('preflight-list')
      .locator('[data-code]')
      .evaluateAll((es) => es.map((e) => e.dataset.code))
    await page.keyboard.press('Escape')
    return cs
  }
  const desfazer = async () => {
    await page.evaluate(() => document.activeElement?.blur())
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(1500)
  }
  await abrirNoPainel(page, 'area')
  await page
    .getByTestId('zone-kind-1')
    .getByRole('button', { name: /Não sobrevoar|No overflight/ })
    .click()
  await page.waitForTimeout(1200)
  const h0 = await alturaAntes()
  await importar.setInputFiles(outra)
  await page.waitForTimeout(1500)
  check('desfazer: a área importada não traz zonas', !(await codigos()).includes('nofly-zones'))
  await desfazer()
  let cs = await codigos()
  check(
    'desfazer: Ctrl+Z depois de importar repõe a marca «não sobrevoar»',
    cs.includes('nofly-zones') && !cs.some((c) => /^nofly-crossed/.test(c)),
    cs.join(','),
  )
  // um KMZ de outra missão, a outra altura
  await page.evaluate(() => document.activeElement?.blur())
  const outroKmz = join(OUT, 'desfazer-outra.kmz')
  const zip = await JSZip.loadAsync(readFileSync(join(OUT, 'desfazer.kmz')))
  for (const f of ['wpmz/template.kml', 'wpmz/waylines.wpml']) {
    const xml = await zip.file(f).async('string')
    zip.file(f, xml.replace(/(<wpml:(?:executeHeight|height|globalHeight)>)[^<]*/g, '$133'))
  }
  writeFileSync(outroKmz, await zip.generateAsync({ type: 'nodebuffer' }))
  await importar.setInputFiles(outroKmz)
  await page.waitForTimeout(1500)
  await desfazer()
  cs = await codigos()
  check('desfazer: e depois de importar um KMZ também', cs.includes('nofly-zones'), cs.join(','))
  const h1 = await alturaAntes()
  check('desfazer: a altura da missão volta à de antes do KMZ', h1 === h0, `${h0} → ${h1}`)
  // a circular passa por cima da zona (numa área pequena: na grande os
  // círculos eram demais)
  const meio = [toLL(450, 400), toLL(550, 400), toLL(550, 500), toLL(450, 500)]
  escreve(outra, [
    [...canto, canto[0]],
    [...meio, meio[0]],
  ])
  await importar.setInputFiles(outra)
  await page.waitForTimeout(1200)
  await abrirNoPainel(page, 'area')
  // o número da zona da área de antes não se volta a dar
  await page
    .getByTestId('zone-kind-2')
    .getByRole('button', { name: /Não sobrevoar|No overflight/ })
    .click()
  await modo(page, /^Circular$|^Circular$/)
  await page.waitForTimeout(2500)
  cs = await codigos()
  check(
    'zonas: a circular que cruza uma zona fica bloqueada',
    cs.includes('nofly-crossed-mode') && (await headerExport(page).isDisabled()),
    cs.filter((c) => /nofly/.test(c)).join(','),
  )
  check('desfazer: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
