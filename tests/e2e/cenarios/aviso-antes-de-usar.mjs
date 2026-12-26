import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'

scenario('aviso-antes-de-usar', async () => {
  const { page, errors } = await openMission({ disclaimer: false })
  const dlg = page.getByTestId('disclaimer')
  await dlg.waitFor({ state: 'visible', timeout: 20000 })
  check(
    'aviso: aparece na primeira abertura, com o texto e a matriz',
    /Aviso antes de usar/.test(await dlg.innerText()) &&
      /piloto remoto é o único responsável/.test(await dlg.innerText()) &&
      /seguro de responsabilidade civil quando exigido/.test(await dlg.innerText()) &&
      (await dlg.getByRole('link', { name: /matriz de compatibilidade/ }).count()) === 1,
  )
  // o texto integral em cinco pontos numerados, a declaração ao lado do botão
  check(
    'aviso: cinco pontos numerados e a declaração junto do botão',
    (await dlg.locator('ol > li').count()) === 5 &&
      /Ao continuar, declara que compreende/.test(await dlg.innerText()) &&
      (await dlg.getByRole('button', { name: 'pt', exact: true }).getAttribute('aria-pressed')) ===
        'true',
  )
  // só fecha no botão: nem Escape nem um clique fora
  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await page.waitForTimeout(300)
  check('aviso: Escape e clique fora não o fecham', await dlg.isVisible())
  await dlg.getByRole('button', { name: 'en', exact: true }).click()
  check(
    'aviso: muda de língua no próprio aviso',
    /Before you use this app/.test(await dlg.innerText()) &&
      /remote pilot is solely responsible/.test(await dlg.innerText()) &&
      (await dlg.getByRole('button', { name: 'en', exact: true }).getAttribute('aria-pressed')) ===
        'true',
  )
  await dlg.getByRole('button', { name: 'I understand' }).click()
  check('aviso: o botão fecha-o', !(await dlg.isVisible()))
  check(
    'aviso: a aceitação fica guardada com a versão do texto',
    (await page.evaluate(() => localStorage.getItem('dji-mission-planner:disclaimer'))) === '2',
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTitle(/Instruções e informação|Instructions and app information/).waitFor()
  await page.waitForTimeout(500)
  check('aviso: aceite, não volta a aparecer neste aparelho', (await dlg.count()) === 0)
  // reaberto da ajuda, para reler; aí fecha com Escape. Na ajuda, o aviso é
  // um tópico do grupo «Acerca» do índice
  await page.getByTitle(/Instruções e informação|Instructions and app information/).click()
  const indice = page.getByRole('navigation', { name: /Tópicos da ajuda|Help topics/ })
  await indice.getByRole('button', { name: /^(Acerca|About)$/ }).click()
  await indice
    .getByRole('button', { name: /^(Aviso antes de usar|Before you use this app)$/ })
    .click()
  await page.getByRole('button', { name: /Ler o aviso completo|Read the full disclaimer/ }).click()
  await dlg.waitFor({ state: 'visible', timeout: 5000 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check('aviso: reaberto da ajuda e fechado com Escape', (await dlg.count()) === 0)
  check('aviso: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
