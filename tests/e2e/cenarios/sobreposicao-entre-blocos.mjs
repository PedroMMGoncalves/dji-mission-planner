import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { closeDrawer, configure, openDrawer } from '../apoio/painel.mjs'

// Perfil de elevação: a folga mínima em destaque, com os limites das cores
// escritos, e os valores do resumo iguais aos do cálculo do perfil
// (buildProfile) sobre a rota exportada e o relevo analítico dos fixtures —
// o E2E nunca abria o perfil. A escala do relevo da vista 3D cobre o terreno
// do perfil. A 30 m sem seguir terreno, a folga passa a negativa e o cartão a
// vermelho, como o bloqueio do preflight.
// A sobreposição entre blocos: onde dois blocos voam a mesma linha (a margem,
// o prolongamento), uma só linha às riscas nas cores deles (o mapa conta os
// troços em data-overlap-stretches, e as riscas são os únicos polígonos
// fechados no canvas das faixas) e a legenda das faixas di-lo; com as faixas
// dentro dos quadrados, nada às riscas.
scenario('sobreposicao-entre-blocos', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    // conta os polígonos fechados que o mapa pinta no canvas (as riscas)
    initScript: () => {
      const closePath = CanvasRenderingContext2D.prototype.closePath
      window.__riscas = 0
      CanvasRenderingContext2D.prototype.closePath = function () {
        window.__riscas += 1
        return closePath.call(this)
      }
    },
  })
  await configure(page, { split: 'Bateria' })
  await exportReady(page)
  const legenda = page.getByTestId('map-legend')
  await legenda.getByTestId('map-legend-toggle').click()
  const troços = async () =>
    Number(await page.locator('[data-overlap-stretches]').getAttribute('data-overlap-stretches'))
  const riscas = () => page.evaluate(() => window.__riscas)
  const blocos = await page.getByTestId('block-row').count()
  check(
    'sobreposição: as faixas dentro dos quadrados (sem margem nem prolongamento), nada às riscas',
    blocos >= 2 &&
      (await troços()) === 0 &&
      (await riscas()) === 0 &&
      !/às riscas/.test(await legenda.innerText()),
    `${blocos} blocos, ${await troços()} troços, ${await riscas()} riscas`,
  )
  await openDrawer(page, 'voo')
  const over = page
    .locator('label', { hasText: /Prolongamento por linha|Per-line overshoot/ })
    .locator('input')
  await over.fill('30')
  await over.press('Tab')
  await closeDrawer(page)
  await page.waitForTimeout(1500)
  check(
    'sobreposição: com o prolongamento, os troços que dois blocos voam às riscas, e a legenda di-lo',
    (await troços()) > 0 &&
      (await riscas()) > 0 &&
      /às riscas onde dois blocos voam a mesma linha/.test(await legenda.innerText()),
    `${await troços()} troços, ${await riscas()} riscas`,
  )
  check('sobreposição: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
