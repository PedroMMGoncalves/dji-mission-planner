import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { caixaM, noEcra } from '../apoio/mapa.mjs'
import { naBarra } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// A mensagem de uma zona acabada de desenhar só informa: sai sozinha, salvo com o rato por
// cima. Uma recusa fica até se fechar. A caixa é sempre a mesma, para o leitor de ecrã.

const AREA = [toLL(0, 0), toLL(700, 0), toLL(700, 500), toLL(0, 500)]

scenario('nota-da-zona-sai', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: AREA, areaOrigin: 'draw', split: { mode: 'none' } },
  )
  const nota = page.getByTestId('zone-note')
  const texto = async () => (await nota.innerText()).trim()
  const desenhar = async (pontos) => {
    await naBarra(page)
      .getByRole('button', { name: /^Desenhar zona/ })
      .click()
    for (const [x, y] of pontos) {
      const [px, py] = await noEcra(page, x, y, caixaM(AREA))
      await page.mouse.click(px, py)
      await page.waitForTimeout(200)
    }
    await page.keyboard.press('Enter')
    await page.waitForTimeout(300)
  }
  check('nota: a região viva existe antes de ter texto', (await nota.count()) === 1)
  await desenhar([
    [200, 200],
    [300, 200],
    [250, 300],
  ])
  const dita = await texto()
  // com o rato por cima fica, para lá do tempo dela
  await nota.locator('p').first().hover()
  await page.waitForTimeout(6000 + 50 * dita.length + 1500)
  const comRato = await texto()
  await page.mouse.move(700, 850)
  const espera = Date.now()
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="zone-note"]')?.textContent,
    null,
    { timeout: 25000 },
  )
  const s = (Date.now() - espera) / 1000
  check(
    'nota: a que informa sai sozinha, mas não com o rato por cima',
    /^Z1/.test(dita) && comRato === dita && s > 5 && s < 20,
    `${dita.length} letras, ${s.toFixed(1)} s`,
  )
  check(
    'nota: a região viva continua lá, vazia',
    (await nota.getAttribute('role')) === 'status' && (await texto()) === '',
  )
  // por cima da outra: recusada, e fica
  await desenhar([
    [210, 210],
    [290, 210],
    [250, 280],
  ])
  const recusa = await texto()
  await page.mouse.move(700, 850)
  await page.waitForTimeout(6000 + 50 * recusa.length + 1500)
  check('nota: a de uma recusa fica', recusa !== '' && (await texto()) === recusa, recusa)
  await nota.getByRole('button', { name: 'Fechar o aviso' }).click()
  check('nota: e fecha-se no botão', (await texto()) === '')
  check('nota: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
