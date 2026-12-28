import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Um contorno que se cruza é um erro do plano, dito uma só vez no cartão 2 e no
// preflight, com o botão que leva ao cartão (#240); ao desenhar outra vez sai do cartão.
scenario('area-invalida', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    { ring: [toLL(0, 0), toLL(900, 700), toLL(900, 0), toLL(0, 700)] },
  )
  const dito = /Contorno inválido|Invalid outline/
  await page.getByTestId('preflight-pill').click()
  const item = page.getByTestId('preflight-list').locator('[data-code="plan-error"]')
  await item.waitFor({ timeout: 20000 })
  check(
    'área inválida: o preflight bloqueia com o mesmo texto',
    dito.test(await item.innerText()) && !(await headerExport(page).isEnabled()),
    await item.innerText(),
  )
  await item.getByTestId('preflight-action').click()
  await page.keyboard.press('Escape')
  const cartao = page.getByTestId('card-area')
  await cartao.getByText(dito).waitFor({ timeout: 20000 })
  check(
    'área inválida: o cartão 2, a que o botão leva, diz o mesmo uma vez',
    (await cartao.getByText(dito).count()) === 1,
  )
  await page.screenshot({ path: join(OUT, 'area-invalida.png') })
  await page.getByRole('button', { name: /^Polígono$|^Polygon$/ }).click()
  await page.waitForTimeout(500)
  // a área de antes fica no projecto até concluir, e o resumo continua a dizer o que a bloqueia
  check(
    'área inválida: a desenhar outra vez o cartão 2 já não o diz',
    (await cartao.getByText(dito).count()) === 0,
  )
  check('área inválida: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
