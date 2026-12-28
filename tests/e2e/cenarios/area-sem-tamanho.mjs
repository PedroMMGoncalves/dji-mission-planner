import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { naBarra } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Três vértices em linha têm 0,00 ha e passavam por uma área («pode exportar»). O desenho
// recusa-se e fica, para se acertar; num projecto que a traga, o preflight bloqueia.
scenario('area-sem-tamanho', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    { ring: [toLL(0, 0), toLL(300, 0), toLL(600, 0)], areaOrigin: 'draw' },
  )
  const dito = /não tem tamanho para se levantar.*25 m²/
  await page.getByTestId('preflight-pill').click()
  const item = page.getByTestId('preflight-list').locator('[data-code="plan-error"]')
  await item.waitFor({ timeout: 20000 })
  check(
    'área sem tamanho: o preflight bloqueia, com o mínimo',
    dito.test(await item.innerText()) && !(await headerExport(page).isEnabled()),
    await item.innerText(),
  )
  await page.keyboard.press('Escape')

  await naBarra(page)
    .getByRole('button', { name: /^Polígono/ })
    .click()
  for (const dx of [-150, 0, 150]) await clickMapCentro(page, dx, 120)
  await page.locator('path.draft-close').click()
  await page.waitForTimeout(900)
  const nota = await page.getByTestId('zone-note').innerText()
  const vertices = await page.locator('path.draft-vertex').count()
  await clickMapCentro(page, 0, -80)
  const semNota = (await page.getByTestId('zone-note').innerText()) === ''
  await page.keyboard.press('Enter')
  await page.waitForTimeout(900)
  const { ring } = await savedProject(page)
  check(
    'área sem tamanho: ao desenhar recusa-se, o desenho fica, e com mais um vértice conclui-se',
    /25 m² e 1 m/.test(nota) && vertices === 3 && semNota && ring.length === 4,
    `${nota} | ${vertices} vértices | ${ring.length}`,
  )
  check('área sem tamanho: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
