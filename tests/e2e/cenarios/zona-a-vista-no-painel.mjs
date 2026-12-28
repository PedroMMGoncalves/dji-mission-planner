import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel, naBarra } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'

// «Desenhar zona» na barra do mapa, com o painel rolado até ao fundo: a forma e a medida
// da zona vêm à vista, sem o foco sair do botão.

scenario('zona-a-vista-no-painel', async () => {
  for (const [width, height] of [
    [1024, 768],
    [1500, 900],
  ]) {
    const { page, errors } = await comProjecto(
      { area: fx.rect, dem: false, viewport: { width, height } },
      { split: { mode: 'none' } },
    )
    const onde = `${width} × ${height}`
    // o cartão da área já aberto, e o painel rolado até ao fundo
    await abrirNoPainel(page, 'area')
    await page.getByTestId('card-resumo').evaluate((el) => {
      el.scrollIntoView({ block: 'end' })
    })
    const desenho = page.getByTestId('zone-drawing')
    /** A caixa toda dentro do ecrã, e nada por cima do meio dela. */
    const aVista = () =>
      desenho.evaluate((el) => {
        const b = el.getBoundingClientRect()
        const meio = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
        return b.top >= 0 && b.bottom <= innerHeight && b.width > 0 && el.contains(meio)
      })
    const botao = naBarra(page).getByRole('button', { name: /^Desenhar zona/ })
    await botao.click()
    await desenho.waitFor({ state: 'attached' })
    await page.waitForTimeout(900)
    await page.screenshot({ path: join(OUT, `zona-a-vista-${width}.png`) })
    check(`${onde}: as opções da zona vêm à vista`, await aVista())
    check(
      `${onde}: o foco fica no botão do mapa`,
      await botao.evaluate((el) => el === document.activeElement),
    )
    check(`${onde}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
  }
})
