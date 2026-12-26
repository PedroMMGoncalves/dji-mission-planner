import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'

// Janela de sol (#187): o botão diz as horas; no Inverno di-lo quando o sol não
// chega à altura pedida; e com o LiDAR não aparece.
scenario('sol-alto', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await page.getByTestId('sun-open').click()
  const cartao = page.getByTestId('sun-card')
  await page.getByTestId('sun-date').fill('2026-06-21')
  const verao = await cartao.innerText()
  check(
    'sol: em Junho passa dos 30°, com as horas e a maior altura',
    /Sol acima de 30°\s*\d\d:\d\d–\d\d:\d\d/.test(verao) && /7[45]° às \d\d:\d\d/.test(verao),
    verao.replace(/\s+/g, ' '),
  )
  await page.screenshot({ path: join(OUT, 'sol-verao.png') })
  await page.getByTestId('sun-date').fill('2026-12-21')
  const inverno = await cartao.innerText()
  check(
    'sol: em Dezembro não chega a 30°, di-lo e mostra as melhores horas',
    /não chega a 30°/.test(inverno) && /Melhores horas \(acima de 23°\)/.test(inverno),
    inverno.replace(/\s+/g, ' '),
  )
  await page.getByTestId('sun-limit').selectOption('20')
  check(
    'sol: a altura mínima muda a janela',
    /Sol acima de 20°/.test(await cartao.innerText()) &&
      (await page.getByTestId('sun-low').count()) === 0,
  )
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'sol-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  await page.getByTestId('sun-close').click()
  await abrirNoPainel(page, 'missao')
  const missao = page.getByTestId('card-missao')
  await missao
    .locator('select')
    .filter({ has: page.locator('option[value="M400"]') })
    .first()
    .selectOption('M400')
  await missao.getByTestId('area-payload').selectOption('L3')
  await page.waitForTimeout(500)
  check('sol: com o LiDAR não aparece', (await page.getByTestId('sun-open').count()) === 0)
  check('sol: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
