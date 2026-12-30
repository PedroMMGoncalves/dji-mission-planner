import { join } from 'node:path'
import { AGL_M, OUT } from '../apoio/ambiente.mjs'
import { check, clearanceOk, executavel, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport, panelExport, panelExportButton, voosDoRotulo } from '../apoio/exportar.mjs'
import { plano } from '../apoio/ficheiros.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { bodyText, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, DESENHAR_EIXO, modo, semSeguirTerreno } from '../apoio/painel.mjs'
import { ground, toM } from '../fixtures.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

scenario('corredor-desenhado', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Corredor$|^Corridor$/)
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  await clickMap(page, 330, 905)
  await clickMap(page, 1450, 1275)
  await clickMap(page, 2565, 905)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  // meia-largura de 300 m: várias passagens em vez da passagem única por omissão
  await page
    .locator('label', { hasText: /Meia-largura|Half-width/ })
    .locator('input')
    .fill('300')
  await page.waitForTimeout(800)
  const txt = await bodyText(page)
  check('corredor: painel mostra as passagens', /passagens|passes/.test(txt))
  await abrirNoPainel(page, 'corredor-5')
  const routes = await readRoutes(
    await panelExport(page, panelExportButton(page, 'corredor-5'), join(OUT, 'corredor.kmz')),
  )
  const r = analyseRoute(routes[0].wpml, plano)
  executavel(r)
  check(
    'corredor: rota com várias passagens, gimbal nadir e disparo por distância',
    r.n >= 6 &&
      r.groups.length >= 1 &&
      /gimbalPitchRotateAngle>-90</.test(routes[0].wpml) &&
      /multipleDistance/.test(routes[0].wpml),
    `${r.n} waypoints, ${r.groups.length} grupos`,
  )
  check('corredor: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Corredor com altura própria e partido em voos pela bateria: o painel
// lista os voos, o mapa mostra cada um com o seu rótulo, e a exportação dá
// um KMZ por voo, todos à altura do corredor (a da área fica nos 100 m).
scenario('corredor-voos-parametros-proprios', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await modo(page, /^Corredor$|^Corridor$/)
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  await clickMap(page, 330, 905)
  await clickMap(page, 1450, 1275)
  await clickMap(page, 2565, 905)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  const meia = page.locator('label', { hasText: /Meia-largura|Half-width/ }).locator('input')
  await meia.fill('300')
  await meia.press('Tab')
  await abrirNoPainel(page, 'corredor-2')
  await page.getByTestId('corridor-own-params').check()
  const altura = page
    .getByTestId('card-corredor-2')
    .locator('label', { hasText: /Altura acima da descolagem|Height above take-off/ })
    .locator('input')
  await altura.fill('60')
  await altura.press('Tab')
  await page.waitForTimeout(800)
  await abrirNoPainel(page, 'corredor-5')
  const exportar = panelExportButton(page, 'corredor-5')
  const alturas = (wpml) =>
    [...wpml.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) => Number(m[1]))
  const [um] = await readRoutes(await panelExport(page, exportar, join(OUT, 'corredor-60.kmz')))
  const h1 = alturas(um.wpml)
  check(
    'corredor: com altura própria, o KMZ voa a 60 m',
    h1.length > 0 && h1.every((h) => h === 60),
    `${Math.min(...h1)}–${Math.max(...h1)} m`,
  )
  // a divisão em voos e a tabela dos voos estão na secção «Voos e bases»
  await abrirNoPainel(page, 'corredor-voos')
  await page
    .getByTestId('corridor-split')
    .getByRole('button', { name: /^Por bateria$|^By battery$/ })
    .click()
  await page.waitForTimeout(1200)
  const voos = page.getByTestId('corridor-flights').locator('tbody tr')
  const n = await voos.count()
  check(
    'corredor: partido pela bateria, o painel lista os voos',
    n >= 2,
    (
      await page
        .getByTestId('corridor-flights')
        .innerText()
        .catch(() => '')
    ).slice(0, 160),
  )
  check(
    'corredor: cada voo com o seu rótulo no mapa',
    (await page.locator('.corridor-flight-label').count()) === n,
    `${await page.locator('.corridor-flight-label').count()} rótulos, ${n} voos`,
  )
  // as estatísticas contam os voos da divisão (contavam a rota junta como um
  // voo, a vermelho contra o tempo útil); o mais longo diz o rótulo do voo
  // e o tempo contra o útil («Voo mais longo · C-3», «27:23 de 30:00»)
  const nVoos = (await page.getByTestId('stats-flights').locator('[data-tone]').innerText()).trim()
  const maisLongo = page.getByTestId('stats-longest')
  const tempoLongo = maisLongo.locator('[data-tone]')
  check(
    'corredor: as estatísticas contam os voos, e o mais longo cabe no tempo útil',
    new RegExp(`^${n}\\b`).test(nVoos) &&
      (await tempoLongo.getAttribute('data-tone')) !== 'over' &&
      /Voo mais longo · C-\d+/.test(await maisLongo.innerText()) &&
      /^\d+:\d\d de \d+:\d\d$/.test((await tempoLongo.innerText()).trim()),
    `${nVoos} · ${(await maisLongo.innerText()).replace(/\s+/g, ' ')}`,
  )
  // partido em voos sai um ZIP, e os botões do painel e do cabeçalho dizem-no
  await abrirNoPainel(page, 'corredor-5')
  check(
    'corredor em voos: os botões do painel e do cabeçalho dizem quantos voos saem',
    voosDoRotulo(await exportar.innerText()) === n &&
      voosDoRotulo(await headerExport(page).innerText()) === n,
    `${(await exportar.innerText()).trim()} · ${(await headerExport(page).innerText()).trim()}`,
  )
  const rotas = await readRoutes(await panelExport(page, exportar, join(OUT, 'corredor-voos.zip')))
  const medidas = rotas.map((x) => analyseRoute(x.wpml, plano))
  for (const m of medidas) executavel(m)
  check(
    'corredor: um KMZ por voo, todos a 60 m',
    rotas.length === n && rotas.every((x) => alturas(x.wpml).every((h) => h === 60)),
    `${rotas.length} KMZ, ${n} voos`,
  )
  check('corredor em voos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('corredor-segue-terreno', async () => {
  // o MDT sintetico importado pela area serve tambem o corredor desenhado
  // dentro dela: um so relevo para os dois
  const { page, errors } = await openMission({ area: fx.rect, dem: true })
  await semSeguirTerreno(page)
  await modo(page, /^Corredor$|^Corridor$/)
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  await clickMap(page, 330, 905)
  await clickMap(page, 1450, 1275)
  await clickMap(page, 2565, 905)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  await page
    .locator('label', { hasText: /Meia-largura|Half-width/ })
    .locator('input')
    .fill('200')
  await page.waitForTimeout(800)
  // sem seguimento de terreno o corredor plano entra nas colinas: o preflight
  // bloqueia, e tanto o botão do painel como o do cabeçalho ficam desactivados
  await abrirNoPainel(page, 'corredor-5')
  const exportPainel = panelExportButton(page, 'corredor-5')
  const exportCabecalho = headerExport(page)
  check(
    'corredor: rota plana dentro do relevo fica bloqueada no painel e no cabeçalho',
    (await exportPainel.isDisabled()) &&
      (await exportCabecalho.isDisabled()) &&
      /Exportação bloqueada\. Consulte|Export blocked\. See/.test(await bodyText(page)),
  )
  // o seguimento de terreno está na secção «Relevo»
  await abrirNoPainel(page, 'corredor-3')
  const tf = page
    .locator('label', { hasText: /cada passagem sobre o seu solo|each pass over its own ground/ })
    .locator('input')
  check('corredor: seguimento de terreno disponível com o MDT da área', !(await tf.isDisabled()))
  await tf.check()
  await page.waitForTimeout(800)
  // o botão do cabeçalho exporta a missão do separador aberto: o corredor
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    exportCabecalho.click(),
  ])
  await dl.saveAs(join(OUT, 'corredor-tf.kmz'))
  const routes = await readRoutes(join(OUT, 'corredor-tf.kmz'))
  const r = analyseRoute(routes[0].wpml, { toM, ground, aglNominalM: AGL_M })
  executavel(r)
  const hs = [...routes[0].wpml.matchAll(/<wpml:executeHeight>([-\d.]+)</g)].map((m) =>
    Number(m[1]),
  )
  check(
    'corredor: com relevo as alturas variam',
    new Set(hs).size > 3,
    `${hs.length} pontos, alturas ${Math.min(...hs)}–${Math.max(...hs)} m`,
  )
  check(
    'corredor: folga ao solo mantida ao longo de toda a rota',
    clearanceOk(r),
    `${r.minClearance.toFixed(1)} m (AGL ${r.agl}) ${r.minAt}`,
  )
  check(
    'corredor: nome do ficheiro com -tf',
    /_corridor-tf_n\d+\.kmz$/.test(dl.suggestedFilename()),
    dl.suggestedFilename(),
  )
  check('corredor com relevo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
