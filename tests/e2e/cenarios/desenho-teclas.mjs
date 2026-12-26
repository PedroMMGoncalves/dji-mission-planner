import { check, scenario } from '../apoio/contas.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { DESENHAR_EIXO, modo } from '../apoio/painel.mjs'

// Desenho: Backspace e Ctrl+Z anulam o último vértice (o Ctrl+Z não desfaz
// edições da área por baixo), o clique noutro vértice não faz nada e o
// clique no primeiro, com 3 ou mais, fecha o polígono. No eixo do corredor
// as mesmas teclas, e o Esc cancela.
scenario('desenho-teclas-primeiro-vertice', async () => {
  const { page, errors } = await openMission({})
  // sem plano a pastilha é neutra e diz o passo seguinte, não «⛔ 1 bloqueios» (M3-U12)
  const pastilha = await page.getByTestId('preflight-pill').innerText()
  check(
    'sem área: a pastilha do preflight é neutra e aponta para o cartão 2',
    /defina a área \(cartão 2\)|define the area \(card 2\)/.test(pastilha) &&
      !/bloqueio|blocker|⛔/.test(pastilha),
    pastilha,
  )
  // o menu da seta do botão de exportar, com o teclado: sem área o KML da
  // área está inactivo (aria-disabled) mas recebe o foco, para se ouvir a
  // dica; o Enter não o escolhe; o Tab fecha o menu e segue em frente
  await page
    .locator('header')
    .getByRole('button', { name: /Outras exportações|Other exports/ })
    .focus()
  await page.keyboard.press('ArrowDown')
  const itemFoco = await page.evaluate(() => {
    const el = document.activeElement
    return `${el?.getAttribute('role')} ${el?.getAttribute('aria-disabled')} ${!!el?.title}`
  })
  await page.keyboard.press('Enter')
  const aberto = await page.locator('#export-menu').count()
  await page.keyboard.press('Tab')
  const fechado = await page.locator('#export-menu').count()
  const seguinte = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
  check(
    'menu de exportar: o item inactivo recebe o foco e não escolhe; o Tab fecha e segue',
    itemFoco === 'menuitem true true' &&
      aberto === 1 &&
      fechado === 0 &&
      seguinte === 'open-settings',
    `${itemFoco}, aberto: ${aberto}, fechado: ${fechado}, foco: ${seguinte}`,
  )
  const draft = page.locator('path.draft-vertex')
  const closer = page.locator('path.draft-close')
  const handles = page.locator('.vertex-handle')
  await page.getByRole('button', { name: /^Polígono$|^Polygon$/ }).click()
  const pts = [
    [60, -120],
    [260, -120],
    [260, 80],
    [60, 80],
  ]
  for (const [dx, dy] of pts) await clickMapCentro(page, dx, dy)
  check(
    'desenho: 4 vértices e o primeiro a fechar',
    (await draft.count()) === 4 && (await closer.count()) === 1,
  )
  await page.keyboard.press('Backspace')
  const afterBack = await draft.count()
  await page.keyboard.press('Control+z')
  const afterUndo = await draft.count()
  check(
    'desenho: Backspace e Ctrl+Z anulam um vértice cada',
    afterBack === 3 && afterUndo === 2 && (await closer.count()) === 0,
    `${afterBack} e ${afterUndo}`,
  )
  for (const [dx, dy] of pts.slice(2)) await clickMapCentro(page, dx, dy)
  await draft.nth(1).click()
  await page.waitForTimeout(250)
  check('desenho: o clique noutro vértice não o remove', (await draft.count()) === 4)
  await closer.click()
  await page.waitForTimeout(400)
  check(
    'desenho: o clique no primeiro vértice fecha o polígono',
    (await draft.count()) === 0 && (await handles.count()) === 4,
    `${await handles.count()} vértices editáveis`,
  )
  // depois de fechar, o Ctrl+Z volta a desfazer as edições da área
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(300)
  check('desenho: Ctrl+Z depois de fechar desfaz a área', (await handles.count()) === 0)

  await modo(page, /^Corredor$|^Corridor$/)
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  for (const [dx, dy] of pts.slice(0, 3)) await clickMapCentro(page, dx, dy)
  await page.keyboard.press('Backspace')
  const axBack = await draft.count()
  await page.keyboard.press('Control+z')
  const axUndo = await draft.count()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(250)
  check(
    'corredor: Backspace e Ctrl+Z anulam pontos do eixo, Esc cancela',
    axBack === 2 &&
      axUndo === 1 &&
      (await draft.count()) === 0 &&
      (await page.getByRole('button', { name: DESENHAR_EIXO }).count()) === 1,
    `${axBack} e ${axUndo}`,
  )
  check('desenho: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
