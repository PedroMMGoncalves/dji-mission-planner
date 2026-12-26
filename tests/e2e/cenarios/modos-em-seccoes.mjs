import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport, panelExportButton } from '../apoio/exportar.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Os painéis dos outros modos em secções, como o da área: uma aberta de
// cada vez, fechadas com o resumo numa linha; o botão de exportar do resumo
// é o do cabeçalho (o mesmo nome, a mesma dica e o mesmo estado); «Ver»
// abre a lista do preflight; «O que vai no KMZ» abre e fecha; e o aviso do
// afastamento não verificado leva ao separador Área, onde se importa o MDS.
scenario('modos-em-seccoes', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      missionMode: 'face',
      faceConfig: {
        baseline: [toLL(800, 800), toLL(880, 800), toLL(880, 860)],
        heightM: 20,
        standoffM: 15,
        side: 'left',
      },
    },
  )
  const painel = page.getByRole('region', {
    name: /Parâmetros da missão de face|Face mission parameters/,
  })
  const abertas = () =>
    painel
      .locator('section[data-testid^="card-"]')
      .evaluateAll((els) =>
        els
          .filter(
            (e) =>
              e.querySelector(':scope > h3 > button')?.getAttribute('aria-expanded') === 'true',
          )
          .map((e) => e.dataset.testid.slice(5)),
      )
  const antes = await abertas()
  const resumoPe = (await page.getByTestId('card-fachada-1').innerText()).replace(/\s+/g, ' ')
  check(
    'secções: com o pé da face desenhado abre a dos parâmetros, e a fechada diz o resumo',
    antes.join() === 'fachada-2' && /Linha no mapa|Line on the map/.test(resumoPe),
    `${antes.join()} · ${resumoPe.slice(0, 80)}`,
  )
  await abrirNoPainel(page, 'fachada-4')
  check('secções: abrir o resumo fecha a outra', (await abertas()).join() === 'fachada-4')
  const doPainel = panelExportButton(page, 'fachada-4')
  const doCabecalho = headerExport(page)
  check(
    'secções: o botão de exportar do resumo é o do cabeçalho (nome, dica e estado)',
    (await doPainel.innerText()).trim() === (await doCabecalho.innerText()).trim() &&
      (await doPainel.getAttribute('title')) === (await doCabecalho.getAttribute('title')) &&
      (await doPainel.isDisabled()) === (await doCabecalho.isDisabled()),
    `${(await doPainel.innerText()).trim()} · ${await doPainel.getAttribute('title')}`,
  )
  const kmz = page.getByTestId('mode-kmz-contents')
  const abrirKmz = kmz.getByRole('button', { name: /O que vai no KMZ|What goes into the KMZ/ })
  await abrirKmz.click()
  check(
    'secções: «O que vai no KMZ» abre e diz o que a exportação escreve',
    (await abrirKmz.getAttribute('aria-expanded')) === 'true' &&
      /Um waypoint por posição de foto|One waypoint per photo position/.test(await kmz.innerText()),
  )
  await page
    .getByTestId('mode-preflight')
    .getByRole('button', { name: /Ver a lista do preflight|See the preflight list/ })
    .click()
  await page.getByTestId('preflight-list').waitFor({ timeout: 5000 })
  check(
    'secções: «Ver» abre a lista do preflight',
    (await page.getByTestId('preflight-list').count()) === 1,
  )
  await page.keyboard.press('Escape')
  await abrirNoPainel(page, 'fachada-2')
  await page
    .getByRole('button', { name: /Importar um GeoTIFF em Área e relevo|Import a GeoTIFF in Area/ })
    .click()
  await page.waitForTimeout(400)
  check(
    'secções: o aviso do afastamento leva ao separador Área, com «Área e relevo» aberta',
    (await page
      .getByRole('button', { name: /^Área$|^Area$/, exact: true })
      .getAttribute('aria-current')) === 'true' &&
      (await page
        .getByTestId('card-area')
        .locator(':scope > h3 > button')
        .getAttribute('aria-expanded')) === 'true',
  )
  check('secções: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
