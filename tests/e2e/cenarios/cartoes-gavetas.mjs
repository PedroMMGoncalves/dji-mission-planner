import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  CARTOES,
  closeDrawer,
  configure,
  gavetasAbertas,
  label,
  openDrawer,
  revelar,
} from '../apoio/painel.mjs'

/* ---- cartões e gavetas: comportamento ---------------------------------- */
const focoDentro = (page, testid) =>
  page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`)
    return Boolean(el && el.contains(document.activeElement))
  }, testid)
const focoEm = (page, testid) =>
  page.evaluate((id) => document.activeElement?.getAttribute('data-testid') === id, testid)

scenario('cartoes-gavetas', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  // sete secções numeradas, pela ordem do trabalho (o número é o do botão
  // que abre e fecha a secção)
  const ordem = await page
    .locator('[data-testid^="card-"]:not([data-testid^="card-more-"])')
    .evaluateAll((els) =>
      els.map((e) => [
        e.dataset.testid.slice(5),
        e.querySelector(':scope > h3 button > span')?.textContent,
      ]),
    )
  check(
    'cartões: sete, numerados 1 a 7 pela ordem do trabalho',
    JSON.stringify(ordem) === JSON.stringify(CARTOES.map((c, i) => [c, String(i + 1)])),
    JSON.stringify(ordem),
  )
  check('gavetas: nenhuma aberta ao abrir a aplicação', (await gavetasAbertas(page)) === 0)
  // os botões que abrem as gavetas: botões a sério, com aria-expanded e
  // aria-controls e 44 px; cada um diz o que a gaveta tem (a da área, a dos
  // parâmetros de voo e, nos Extras, uma por parte). As gavetas pequenas
  // (bases, resumo) passaram para dentro da secção; a da missão só existe
  // com um sensor personalizado e a da divisão com células (abaixo).
  const mais = page.locator('[data-testid^="card-more-"]')
  const botoes = await mais.evaluateAll((els) =>
    els.map((e) => ({
      tag: e.tagName,
      controls: e.getAttribute('aria-controls'),
      expanded: e.getAttribute('aria-expanded'),
      txt: e.textContent,
    })),
  )
  // a altura de cada um à vista, com a secção dele aberta (uma de cada vez)
  for (const [i, b] of botoes.entries()) {
    await revelar(page, mais.nth(i))
    b.h = (await mais.nth(i).boundingBox())?.height ?? 0
  }
  const nomes = [
    ['drawer-area', /^Datum vertical e mais opções$/],
    ['drawer-voo', /^Passagens, câmara e disparouma passagem · câmara a −90°$/],
    ['drawer-extras', /^Pontos de apoio \(GCP\)/],
    ['drawer-extras', /^Pontos de inspecção/],
  ]
  check(
    'gavetas: os botões que as abrem (área, voo, GCP, inspecção), com aria-expanded, aria-controls e 44 px',
    botoes.length === nomes.length &&
      botoes.every(
        (b, i) =>
          b.tag === 'BUTTON' &&
          b.controls === nomes[i][0] &&
          b.expanded === 'false' &&
          b.h >= 44 &&
          nomes[i][1].test(b.txt.trim()),
      ),
    JSON.stringify(botoes.map((b) => [b.controls, b.expanded, Math.round(b.h), b.txt])),
  )

  // abre com o botão (na secção dele): a gaveta aparece ao lado do painel, o
  // foco entra nela
  const btn = page.getByTestId('card-more-voo')
  await abrirNoPainel(page, 'voo')
  await btn.click()
  const gaveta = page.getByTestId('drawer-voo')
  await gaveta.waitFor({ state: 'visible', timeout: 5000 })
  const painel = await page.getByTestId('card-voo').boundingBox()
  const caixa = await gaveta.boundingBox()
  const mapa = await page.locator('.leaflet-container').boundingBox()
  check(
    'gaveta: abre com o botão, ao lado do painel e por cima do mapa',
    (await btn.getAttribute('aria-expanded')) === 'true' &&
      caixa.x >= painel.x + painel.width - 1 &&
      caixa.x < mapa.x + mapa.width &&
      caixa.x + caixa.width > mapa.x,
    `gaveta x ${Math.round(caixa.x)}, painel até ${Math.round(painel.x + painel.width)}`,
  )
  check('gaveta: o foco entra nela', await focoDentro(page, 'drawer-voo'))
  // uma de cada vez
  await abrirNoPainel(page, 'area')
  await page.getByTestId('card-more-area').click()
  await page.getByTestId('drawer-area').waitFor({ state: 'visible', timeout: 5000 })
  check(
    'gavetas: só uma aberta de cada vez',
    (await gavetasAbertas(page)) === 1 &&
      !(await gaveta.isVisible()) &&
      (await btn.getAttribute('aria-expanded')) === 'false',
  )
  // ✕ fecha e o foco volta ao botão
  await page
    .getByTestId('drawer-area')
    .getByRole('button', { name: /^(Fechar|Close)/ })
    .click()
  check(
    'gaveta: o ✕ fecha, e o foco volta a «Mais opções»',
    (await gavetasAbertas(page)) === 0 && (await focoEm(page, 'card-more-area')),
  )
  // Escape fecha
  await abrirNoPainel(page, 'extras')
  await page.getByTestId('card-more-extras').click()
  await page.getByTestId('drawer-extras').waitFor({ state: 'visible', timeout: 5000 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check(
    'gaveta: Escape fecha, e o foco volta a «Mais opções»',
    (await gavetasAbertas(page)) === 0 && (await focoEm(page, 'card-more-extras')),
  )
  // a gaveta da divisão (as células) só existe com quadrícula ou bateria
  check(
    'gavetas: a divisão sem células não tem gaveta',
    (await page.getByTestId('card-more-divisao').count()) === 0,
  )
  await configure(page, { split: 'Quadrícula' })
  const celulas = page.getByTestId('card-more-divisao')
  await celulas.waitFor({ state: 'visible', timeout: 5000 })
  // o mesmo botão abre e fecha
  await celulas.click()
  await page.getByTestId('drawer-divisao').waitFor({ state: 'visible', timeout: 5000 })
  await celulas.click()
  check(
    'gaveta: o mesmo botão volta a fechá-la',
    (await gavetasAbertas(page)) === 0 &&
      (await celulas.getAttribute('aria-expanded')) === 'false' &&
      /^Células e orientação dos blocos$/.test((await celulas.textContent()).trim()),
  )
  // o que se mudou numa gaveta fica, fechada e reaberta (continua montada)
  await openDrawer(page, 'voo')
  await label(page, /Linha transversal de amarração|Perpendicular tie line/).check()
  await closeDrawer(page)
  await openDrawer(page, 'voo')
  check(
    'gaveta: o que se mudou nela fica depois de fechar e abrir',
    await label(page, /Linha transversal de amarração|Perpendicular tie line/).isChecked(),
  )
  await closeDrawer(page)
  check('gavetas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
