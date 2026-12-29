import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import { BASE_A, comProjecto, savedProject } from '../apoio/projecto.mjs'

// Uma divisão em células sem nenhuma para voar bloqueia a exportação e diz
// porquê (#194); antes exportava a área inteira num só voo.
scenario('divisao-sem-celulas', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      split: { mode: 'tiles', tileSize: 1000, tileOrientationAuto: true, mosaic: 3 },
      bases: [BASE_A],
      // as 18 células em que esta área se divide
      disabledTiles: Array.from({ length: 18 }, (_, i) => i),
    },
  )
  const pastilha = page.getByTestId('preflight-pill')
  const item = (code) => page.getByTestId('preflight-list').locator(`[data-code="${code}"]`)
  await page.waitForTimeout(2000)
  await pastilha.click()
  await item('cells-all-off').waitFor({ timeout: 20000 })
  check(
    'sem células: todas desligadas é um bloqueio, com o KMZ e o relatório desactivados',
    !(await headerExport(page).isEnabled()) &&
      !(await page
        .locator('header')
        .getByRole('button', { name: /^Relatório$/ })
        .isEnabled()),
    await item('cells-all-off').innerText(),
  )
  await page.screenshot({ path: join(OUT, 'divisao-sem-celulas.png') })
  await item('cells-all-off').getByTestId('preflight-action').click()
  await exportReady(page)
  check(
    'sem células: o botão reactiva-as todas e a exportação volta',
    (await item('cells-all-off').count()) === 0 &&
      (await savedProject(page)) !== null &&
      // quadrados de 1000 m não cabem nos 500 m de alcance visual do M3E: o
      // lado baixa e saem 18 células, todas activas
      (await page.getByTestId('block-row').count()) === 18,
    `${await page.getByTestId('block-row').count()} voos`,
  )
  await page.keyboard.press('Escape')

  // células a mais: o lado escrito à mão, curto demais para a área
  await abrirNoPainel(page, 'divisao')
  const lado = page.locator('label', { hasText: 'Lado personalizado' }).locator('input')
  await lado.fill('50')
  await lado.press('Tab')
  await page.waitForTimeout(2000)
  await pastilha.click()
  await item('cells-too-many').waitFor({ timeout: 20000 })
  check(
    'sem células: células a mais também bloqueia, com a contagem e o cartão a abrir',
    !(await headerExport(page).isEnabled()) &&
      /\d{3,}; o máximo é 800/.test(await item('cells-too-many').innerText()) &&
      /Divisão em voos/.test(
        await item('cells-too-many').getByTestId('preflight-action').innerText(),
      ),
    await item('cells-too-many').innerText(),
  )
  check('sem células: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
