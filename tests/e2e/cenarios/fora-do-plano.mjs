import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { caixaM, noEcra } from '../apoio/mapa.mjs'
import { abrirNoPainel, naBarra, undo } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Uma faixa «Não sobrevoar» que parte a área em duas: só o pedaço maior tem linhas, e o
// outro diz-se logo — às riscas no mapa, no cartão das zonas e na mensagem ao desenhar.

const AREA = [toLL(0, 0), toLL(1200, 0), toLL(1200, 800), toLL(0, 800)]

scenario('fora-do-plano', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: AREA, areaOrigin: 'draw', split: { mode: 'none' } },
  )
  const pedaco = page.locator('path.area-lost')
  const rotulo = page.locator('.area-lost-label')
  await abrirNoPainel(page, 'area')
  check('fora do plano: sem zonas não há nada às riscas', (await pedaco.count()) === 0)

  // uma faixa de sul a norte, a um terço da área, acabada fora dela
  await naBarra(page)
    .getByRole('button', { name: /^Desenhar zona/ })
    .click()
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Faixa', exact: true }).click()
  for (const [x, y] of [
    [400, -60],
    [400, 860],
  ]) {
    const [px, py] = await noEcra(page, x, y, caixaM(AREA))
    await page.mouse.click(px, py)
    await page.waitForTimeout(200)
  }
  await page.getByTestId('zone-drawing').getByRole('button', { name: 'Concluir' }).click()
  await pedaco.waitFor({ timeout: 8000 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'fora-do-plano.png') })
  const texto = (await rotulo.innerText()).trim()
  const ha = Number(/^fora do plano · ([\d.]+) ha$/.exec(texto)?.[1])
  // 400 × 800 m são 32 ha, menos a zona e a distância a ela
  check('fora do plano: o pedaço menor às riscas, com a área dele', ha > 25 && ha < 32, texto)
  const [a, b] = await Promise.all([
    pedaco.boundingBox(),
    page.locator('path.area-ring').first().boundingBox(),
  ])
  check(
    'fora do plano: é o do lado oeste',
    a.x < b.x + 4 && a.width > b.width * 0.25 && a.width < b.width / 3,
    `${Math.round(a.width)} de ${Math.round(b.width)} px`,
  )
  check(
    'fora do plano: pintado com o padrão',
    await pedaco.evaluate(
      (el) =>
        el.getAttribute('fill') === 'url(#fora-do-plano)' &&
        Boolean(document.getElementById('fora-do-plano')),
    ),
  )
  const frase = `${ha.toFixed(2)} ha da área ficam fora do plano`
  const mensagem = await page.getByTestId('zone-note').innerText()
  const cartao = await page.getByTestId('zones-lost').innerText()
  check(
    'fora do plano: a mensagem e o cartão das zonas dizem-no',
    mensagem.includes(frase) && cartao.includes(frase),
    `${mensagem} | ${cartao}`,
  )
  await undo(page)
  await page.waitForTimeout(600)
  check(
    'fora do plano: desfeita a zona, sai tudo',
    (await pedaco.count()) === 0 &&
      (await rotulo.count()) === 0 &&
      (await page.getByTestId('zones-lost').count()) === 0,
  )
  check('fora do plano: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
