import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { configure } from '../apoio/painel.mjs'

// Com o zoom do browser a 200 % a janela tem 683 px; um telemóvel, 390. A página não
// transborda, e exportar e desenhar ficam ao alcance do dedo.
scenario('ecra-estreito', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true, split: 'Bateria' })
  await exportReady(page)
  for (const [w, h] of [
    [720, 500],
    [683, 384],
    [390, 844],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(600)
    if (w === 390) await page.getByRole('button', { name: 'Recolher o painel' }).click()
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    check(`${w} px: a página não transborda`, sobra <= 0, `${sobra} px`)
    // o ponto do meio do botão é dele, e dentro do ecrã
    const alcance = (loc) =>
      loc.evaluate((e) => {
        const b = e.getBoundingClientRect()
        const em = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)
        return b.left >= 0 && b.right <= innerWidth && e.contains(em)
      })
    check(`${w} px: exportar está à vista`, await alcance(page.getByTestId('export-main')))
    const barra = page.locator('.map-tools button')
    const n = await barra.count()
    const bons = await Promise.all([...Array(n).keys()].map((i) => alcance(barra.nth(i))))
    check(
      `${w} px: toda a barra de desenho está à vista`,
      n > 5 && bons.every(Boolean),
      bons.join(' '),
    )
  }
  // a língua da página segue a escolhida (o leitor de ecrã lê-a por ela)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  check(
    'a página diz a língua escolhida',
    (await page.evaluate(() => document.documentElement.lang)) === 'en',
  )
  check('ecrã estreito: sem erros', errors.length === 0, errors.join(' | '))
})
