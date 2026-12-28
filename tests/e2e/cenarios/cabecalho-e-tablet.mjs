import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { CARTOES, CROSS, gavetasAbertas, label, modo, openDrawer } from '../apoio/painel.mjs'

// A 1440 × 900 o cabeçalho cabe numa linha, sem área e com uma área
// planeada: abaixo de 1800 px as vistas ficam só com o ícone (o nome fica
// para o leitor de ecrã); a partir de 1800 px voltam a ter o nome
scenario('cabecalho-1440-uma-linha', async () => {
  const { page, errors } = await openMission({ viewport: { width: 1440, height: 900 } })
  const altura = async () => Math.round((await page.locator('header').boundingBox())?.height ?? 0)
  const vista = page.locator('header').getByRole('button', { name: 'Vista 3D', exact: true })
  const largura = async () => Math.round((await vista.boundingBox())?.width ?? 0)
  const semArea = await altura()
  const icone = await largura()
  const areaInput = page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
  await areaInput.setInputFiles(fx.rect)
  await page.waitForTimeout(1200)
  const comArea = await altura()
  // mais estreito, o nome do projecto encolhe, e continua a ser uma linha
  const estreitos = []
  for (const width of [1200, 1280, 1366]) {
    await page.setViewportSize({ width, height: 768 })
    await page.waitForTimeout(300)
    estreitos.push(await altura())
  }
  await page.screenshot({ path: 'tests/e2e/out/cabecalho-1366.png' })
  check(
    'cabeçalho: numa só linha também a 1200, 1280 e 1366 px',
    estreitos.every((h) => h <= 64),
    `${estreitos} px`,
  )
  await page.setViewportSize({ width: 1800, height: 900 })
  await page.waitForTimeout(300)
  const a1800 = await altura()
  const nome = await largura()
  check(
    'cabeçalho: numa só linha a 1440 px (vistas só com o ícone) e a 1800 px (com o nome)',
    semArea <= 64 && comArea <= 64 && icone <= 40 && a1800 <= 64 && nome > 60,
    `1440: ${semArea}/${comArea} px, vista ${icone} px; 1800: ${a1800} px, vista ${nome} px`,
  )
  check('cabeçalho: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('tablet-cartoes-gaveta', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    viewport: { width: 834, height: 1112 },
  })
  const w = 834
  // o cabeçalho fica numa linha, com a configuração, a ajuda e a língua (e,
  // ao alto, as vistas) no menu «⋮», em vez de os empurrar para fora do ecrã
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
  check('tablet: a página não transborda para o lado', scrollW <= w, `${scrollW} px`)
  const alturaCab = Math.round((await page.locator('header').boundingBox())?.height ?? 0)
  await page.getByTestId('header-more').click()
  const gear = await page.getByTestId('open-settings').boundingBox()
  const vistasNoMenu = await page
    .locator('#more-menu')
    .getByRole('menuitem', { name: /Checklist de campo|Field checklist/ })
    .count()
  const tracos = await page.locator('#more-menu').getByRole('separator').count()
  check(
    'tablet: a configuração fica dentro do ecrã (no menu «⋮», com as vistas) e o cabeçalho numa linha',
    gear != null &&
      gear.x >= 0 &&
      gear.x + gear.width <= w &&
      vistasNoMenu === 1 &&
      tracos === 2 &&
      alturaCab <= 64,
    `${JSON.stringify(gear)} · cabeçalho ${alturaCab} px`,
  )
  await page.keyboard.press('Escape')
  const vistos = []
  for (const c of CARTOES) {
    const card = page.getByTestId(`card-${c}`)
    await card.scrollIntoViewIfNeeded()
    const b = await card.boundingBox()
    if ((await card.isVisible()) && b && b.x >= 0 && b.x + b.width <= w) vistos.push(c)
  }
  check(
    'tablet 834×1112: os sete cartões à vista dentro do ecrã',
    vistos.length === CARTOES.length,
    vistos.join(','),
  )
  await page.getByTestId('card-voo').scrollIntoViewIfNeeded()
  await openDrawer(page, 'voo')
  const g = await page.getByTestId('drawer-voo').boundingBox()
  const mapa = await page.locator('.leaflet-container').boundingBox()
  const painel = await page.getByTestId('card-voo').boundingBox()
  check(
    'tablet: a gaveta abre por cima do mapa, ao lado do painel, dentro do ecrã',
    g.x >= painel.x + painel.width - 1 &&
      g.x < mapa.x + mapa.width &&
      g.x + g.width > mapa.x &&
      g.x + g.width <= w &&
      (await label(page, CROSS).isVisible()),
    `gaveta ${Math.round(g.x)}–${Math.round(g.x + g.width)} px, mapa desde ${Math.round(mapa.x)}`,
  )
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check('tablet: Escape fecha a gaveta', (await gavetasAbertas(page)) === 0)
  check('tablet: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// O tablet ao baixo (1024 × 768), como no desenho: o cabeçalho numa linha,
// com botões de 44 px, e a configuração, a ajuda e a língua no menu «⋮»; o
// painel de parâmetros é uma folha que se recolhe, no botão dele e no
// «Painel» da barra dos modos (o mapa fica com a largura), e volta ao
// escolher um modo; as métricas num botão.
scenario('tablet-1024-cabecalho-e-folha', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    viewport: { width: 1024, height: 768 },
  })
  await page.getByTestId('stats-toggle').waitFor({ timeout: 20000 })
  const cab = await page.locator('header').boundingBox()
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth)
  // os controlos do cabeçalho com 44 px de altura (o toque)
  const baixos = await page
    .locator('header')
    .getByRole('button')
    .evaluateAll((els) =>
      els
        .filter((e) => e.getClientRects().length > 0)
        .map((e) => [
          e.getAttribute('aria-label') || e.textContent.trim(),
          e.getBoundingClientRect().height,
        ])
        .filter(([, h]) => h < 43.5)
        .map(([n, h]) => `${n.slice(0, 20)}:${Math.round(h)}`),
    )
  check(
    'tablet 1024: o cabeçalho numa linha, sem transbordar, com os botões de 44 px',
    cab.height <= 64 && scrollW <= 1024 && baixos.length === 0,
    `${Math.round(cab.height)} px, ${scrollW} px · ${baixos.join(' ')}`,
  )
  check(
    'tablet 1024: as métricas começam num botão',
    (await page.getByTestId('stats-toggle').getAttribute('aria-expanded')) === 'false',
  )
  // o menu «⋮»: configuração, ajuda e as duas línguas, a actual marcada
  const mais = page.getByTestId('header-more')
  await mais.click()
  const menu = page.locator('#more-menu')
  const itens = (await menu.locator('[role^="menuitem"]').allInnerTexts()).map((s) => s.trim())
  const pt = menu.getByRole('menuitemradio', { name: 'Português' })
  check(
    'tablet 1024: o menu «⋮» tem a configuração, a ajuda e a língua (a actual marcada)',
    itens.join('|') === 'Configuração|Ajuda|Português|English' &&
      (await pt.getAttribute('aria-checked')) === 'true' &&
      (await page.getByTestId('open-settings').count()) === 1,
    itens.join('|'),
  )
  const alturasMenu = await menu
    .locator('[role^="menuitem"]')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
  check(
    'tablet 1024: os itens do menu «⋮» têm 44 px (o toque), com um traço antes das línguas',
    alturasMenu.every((h) => h >= 44) && (await menu.getByRole('separator').count()) === 1,
    alturasMenu.join(','),
  )
  await menu.getByRole('menuitemradio', { name: 'English' }).click()
  const emIngles = await headerExport(page).innerText()
  await mais.click()
  const en = await menu.getByRole('menuitemradio', { name: 'English' }).getAttribute('aria-checked')
  await menu.getByRole('menuitemradio', { name: 'Português' }).click()
  check(
    'tablet 1024: a língua muda no menu e o menu marca-a',
    /Export to Pilot 2/.test(emIngles) &&
      en === 'true' &&
      /Exportar para o Pilot 2/.test(await headerExport(page).innerText()),
    emIngles,
  )
  await mais.click()
  await page.getByTestId('open-settings').click()
  const config = page.getByRole('dialog', { name: /Configuração/ })
  const abriu = await config.isVisible()
  await page.keyboard.press('Escape')
  check('tablet 1024: «Configuração» no menu abre a configuração', abriu)
  // a folha do painel
  const painel = page.getByTestId('panel-toggle')
  const missao = page.getByTestId('card-missao')
  const largura = async () =>
    Math.round((await page.locator('.leaflet-container').boundingBox())?.width ?? 0)
  const aberto = await largura()
  check(
    'tablet 1024: o painel à vista, com o «Painel» da barra aceso',
    (await painel.getAttribute('aria-expanded')) === 'true' && (await missao.isVisible()),
  )
  await painel.click()
  await page.waitForTimeout(400)
  const recolhido = await largura()
  check(
    'tablet 1024: o «Painel» da barra recolhe a folha e o mapa fica com a largura',
    (await painel.getAttribute('aria-expanded')) === 'false' &&
      !(await missao.isVisible()) &&
      recolhido >= aberto + 300,
    `mapa ${aberto} → ${recolhido} px`,
  )
  await painel.click()
  await page.waitForTimeout(300)
  const recolher = page.getByRole('button', { name: 'Recolher o painel' })
  const voltou = (await missao.isVisible()) && (await recolher.isVisible())
  await recolher.click()
  await page.waitForTimeout(300)
  check(
    'tablet 1024: o botão da folha recolhe-a e o foco passa ao «Painel» da barra',
    voltou &&
      !(await missao.isVisible()) &&
      (await painel.evaluate((e) => e === document.activeElement)),
  )
  await modo(page, /^Área$|^Area$/)
  await page.waitForTimeout(300)
  check(
    'tablet 1024: escolher um modo mostra o painel dele',
    (await missao.isVisible()) && (await painel.getAttribute('aria-expanded')) === 'true',
  )
  check('tablet 1024: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
