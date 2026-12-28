import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { toLL } from '../fixtures.mjs'

// Do primeiro Tab a uma área feita e mexida, sem rato: chegar a «Polígono» pedia 34 Tabs, e
// nada se anunciava ao concluir nem ao mexer com as setas.
scenario('teclado-no-mapa', async () => {
  const { page, errors } = await openMission({ dem: false })
  const foco = () =>
    page.evaluate(() => {
      const e = document.activeElement
      return (e?.getAttribute('aria-label') ?? e?.textContent ?? '').trim()
    })
  // o texto seguinte ao que lá estava (numa máquina lenta demora), já parado
  let antes = ''
  const dito = async () => {
    await page
      .waitForFunction(
        (a) => document.querySelector('[data-testid="map-status"]').textContent !== a,
        antes,
        { timeout: 15000 },
      )
      .catch(() => {})
    await page.waitForTimeout(900)
    antes = (await page.getByTestId('map-status').textContent()) ?? ''
    return antes
  }
  await page.evaluate(() => document.activeElement?.blur?.())
  await page.keyboard.press('Tab')
  const salto = await foco()
  const caixa = await page.getByTestId('skip-to-map').boundingBox()
  await page.screenshot({ path: 'tests/e2e/out/saltar-para-o-mapa.png' })
  await page.keyboard.press('Enter')
  const barra = await foco()
  check(
    'teclado: o primeiro Tab é «Saltar para o mapa», à vista, e leva a «Polígono»',
    salto === 'Saltar para o mapa' && caixa.width > 100 && barra === 'Polígono',
    `${salto} (${Math.round(caixa?.width)} px) → ${barra}`,
  )

  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Por coordenadas…' }).focus()
  await page.keyboard.press('Enter')
  await page.getByTestId('draw-coordinates').getByTestId('coord-system').selectOption('wgs84')
  for (const p of [toLL(0, 0), toLL(400, 0), toLL(400, 300)]) {
    await page.getByTestId('coord-x').fill(String(p[0]))
    await page.getByTestId('coord-y').fill(String(p[1]))
    await page.keyboard.press('Enter')
    await page.waitForTimeout(250)
  }
  await page.keyboard.press('Enter')
  await page.locator('path.area-ring').waitFor({ state: 'attached' })
  const feita = await dito()
  await page.locator('.vertex-handle').nth(1).focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(200)
  const falas = []
  for (let i = 0; i < 2; i += 1) {
    for (let k = 0; k < 3; k += 1) await page.keyboard.press('ArrowUp')
    falas.push(await dito())
  }
  check(
    'teclado: anunciam-se a área concluída e o sítio do vértice, a cada paragem das setas',
    /^Área concluída: 3 vértices, \d+\.\d\d ha\.$/.test(feita) &&
      falas.every((f) => /^Vértice 2 da área: longitude .*°, latitude .*°\.$/.test(f)) &&
      falas[0] !== falas[1],
    [feita, ...falas].join(' | '),
  )
  await page.keyboard.press('Escape')
  await page.locator('.anchor-handle').focus()
  await page.keyboard.press('ArrowRight')
  const movida = await dito()
  await page.locator('.rotate-handle').focus()
  await page.keyboard.press('ArrowRight')
  const rodada = await dito()
  check(
    'teclado: e a área movida e rodada com as setas',
    /^Área movida\. Centro: /.test(movida) && /^Área rodada\. .*\d°\.$/.test(rodada),
    `${movida} | ${rodada}`,
  )
  check('teclado no mapa: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
