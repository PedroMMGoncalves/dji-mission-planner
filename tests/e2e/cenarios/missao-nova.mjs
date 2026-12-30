import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, label, TF } from '../apoio/painel.mjs'
import { gravarProjecto, savedProject } from '../apoio/projecto.mjs'
import { readRoutes } from '../kmz.mjs'

/* ---- uma missão nova segue o terreno, com a margem e o prolongamento no cartão 3 ---- */
scenario('missao-nova-segue-o-terreno', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  const missao = page.getByTestId('card-missao')
  await missao
    .locator('select')
    .filter({ has: page.locator('option[value="M400"]') })
    .first()
    .selectOption('M400')
  await missao.getByTestId('area-payload').selectOption('L3')
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  check('missão nova: «Seguir o terreno» vem ligado', await label(voo, TF).isChecked())

  const margens = voo.getByTestId('line-margins')
  const prolongamento = margens.getByTestId('overshoot')
  check(
    'cartão 3: a margem e o prolongamento estão à vista, sem abrir a gaveta',
    (await margens.getByRole('button', { name: '10%', exact: true }).isVisible()) &&
      (await prolongamento.isVisible()) &&
      (await prolongamento.inputValue()) === '30',
    await prolongamento.inputValue(),
  )
  await margens.getByRole('button', { name: '10%', exact: true }).click()
  await prolongamento.fill('40')
  await prolongamento.press('Tab')
  await margens.getByTestId('buffer-metres').waitFor()
  await margens.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'missao-nova-cartao3.png') })
  const p = await savedProject(page)
  check(
    'cartão 3: a margem e o prolongamento ficam no projecto',
    p.params.bufferPct === 10 && p.params.overshoot === 40 && p.terrainFollow.enabled === true,
    `${p.params.bufferPct} % e ${p.params.overshoot} m`,
  )
  await exportReady(page)
  const [rota] = await readRoutes(await exportKmz(page, join(OUT, 'missao-nova.kmz')))
  const alturas = new Set(
    [...rota.wpml.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) => Math.round(m[1])),
  )
  check('missão nova: o KMZ leva as alturas do relevo', alturas.size > 3, `${alturas.size} alturas`)

  for (const w of [400, 360]) {
    await page.setViewportSize({ width: w, height: 820 })
    if (!(await margens.isVisible())) await page.locator('#panel-toggle').click()
    await margens.scrollIntoViewIfNeeded()
    const caixa = await voo.evaluate((c) => {
      const coluna = c.closest('[role="region"]')
      return [coluna.scrollWidth, coluna.clientWidth]
    })
    check(`a ${w} px a margem e o prolongamento cabem`, caixa[0] <= caixa[1], caixa.join())
    await page.screenshot({ path: join(OUT, `missao-nova-${w}.png`) })
  }

  // um projecto gravado sem o seguimento abre como estava
  delete p.terrainFollow
  await page.goto('about:blank').catch(() => {})
  await page.goBack({ waitUntil: 'domcontentloaded' })
  await gravarProjecto(page, p)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached' })
  check(
    'um projecto antigo, que não o diz, abre com ele desligado',
    (await savedProject(page)).terrainFollow?.enabled !== true,
  )
  check('missão nova: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
