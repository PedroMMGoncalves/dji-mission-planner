import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel, undo } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Com a «Operação do dia» fechada, o mapa diz que voos já se fizeram: um visto ao lado do
// rótulo e as linhas esbatidas, os mesmos que o painel do dia conta, também na legenda.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]

scenario('voos-feitos-no-mapa', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: caixa(0, 0, 900, 600),
      areaOrigin: 'draw',
      split: { mode: 'tiles', tileSize: 300 },
      bases: [{ id: 'a', label: 'A', point: toLL(450, 300), radiusM: null }],
    },
  )
  const abre = page.getByTestId('day-open')
  await abre.waitFor({ timeout: 20000 })
  const vistos = () =>
    page
      .locator('.day-done-mark [data-block-id]')
      .evaluateAll((els) => els.map((e) => e.dataset.blockId).sort())
  const veus = () => page.locator('path.day-done-veil').count()
  await page.getByTestId('map-legend-toggle').click()
  const naLegenda = page.getByTestId('map-legend').getByText('Voos feitos')
  check(
    'feitos no mapa: sem voos feitos, nem vistos nem a linha da legenda',
    (await vistos()).length === 0 && (await naLegenda.count()) === 0,
  )

  await abre.click()
  const dia = page.getByTestId('day-panel')
  for (let i = 0; i < 2; i += 1) {
    await dia.getByTestId('day-mark-next').click()
    await page.waitForTimeout(250)
  }
  const comPainel = await vistos()
  await dia.getByRole('button', { name: 'Fechar a operação do dia' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, 'voos-feitos-no-mapa.png') })
  check(
    'feitos no mapa: com o painel fechado, os dois ficam marcados, os mesmos',
    comPainel.length === 2 &&
      (await vistos()).join() === comPainel.join() &&
      (await veus()) === 2 &&
      (await page.locator('.day-focus-label').count()) === 0,
    `${comPainel} · ${await vistos()} · ${await veus()} esbatidos`,
  )
  /** O visto está encostado ao rótulo do seu voo. */
  const juntos = await page.locator('.day-done-mark [data-block-id]').evaluateAll((els) =>
    els.every((e) => {
      const id = /** @type {HTMLElement} */ (e).dataset.blockId
      const a = e.getBoundingClientRect()
      const b = document
        .querySelector(`.block-label [data-block-id="${id}"]`)
        ?.getBoundingClientRect()
      return b && a.left < b.right + 6 && a.right > b.left && a.bottom > b.top - 6
    }),
  )
  check('feitos no mapa: cada visto ao lado do rótulo do seu voo', juntos)
  check('feitos no mapa: a legenda di-lo', (await naLegenda.count()) === 1)

  // uma mudança que os põe por voar tira-os, e o Ctrl+Z e o refazer seguem o registo
  await abrirNoPainel(page, 'voo')
  const altitude = page
    .getByTestId('card-voo')
    .locator('label', { hasText: /Altura acima da descolagem|Altura AGL/ })
    .locator('input')
    .first()
  await altitude.fill('60')
  await altitude.press('Enter')
  await page.getByTestId('flown-marks-confirm').click()
  await page.waitForTimeout(900)
  const mudado = await vistos()
  await undo(page)
  await page.waitForTimeout(600)
  const desfeito = await vistos()
  await page.keyboard.press('Control+y')
  await page.waitForTimeout(900)
  check(
    'feitos no mapa: seguem o registo, também com o Ctrl+Z e o refazer',
    mudado.length === 0 && desfeito.join() === comPainel.join() && (await vistos()).length === 0,
    `${mudado.length}, ${desfeito.length}, ${(await vistos()).length}`,
  )
  check('feitos no mapa: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
