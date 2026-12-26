import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { coresDoSimbolo } from '../apoio/painel.mjs'

// Legenda do mapa e da vista 3D: só as camadas com conteúdo, e cada
// interruptor esconde e volta a mostrar a sua camada (a área em SVG, as
// fotos no canvas).
scenario('legenda-camadas', async () => {
  // relevo global plano: com o MDT de colinas, a grelha sem seguir terreno bloqueia
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await exportReady(page)
  const legenda = page.getByTestId('map-legend')
  await legenda.getByTestId('map-legend-toggle').click()
  const caixas = await legenda
    .getByRole('switch')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
  check(
    'legenda: a área, as faixas e as fotos, e não as camadas vazias',
    ['polygon', 'lines', 'photos'].every((k) => caixas.includes(`map-legend-${k}`)) &&
      !caixas.includes('map-legend-orbit') &&
      !caixas.includes('map-legend-gcps'),
    caixas.join(','),
  )
  const caminhos = () => page.locator('.leaflet-overlay-pane svg path').count()
  const antes = await caminhos()
  await legenda.getByTestId('map-legend-polygon').uncheck()
  const sem = await caminhos()
  await legenda.getByTestId('map-legend-polygon').check()
  const depois = await caminhos()
  check(
    'legenda: o interruptor da área esconde e volta a mostrar o polígono',
    sem < antes && depois === antes,
    `${antes} → ${sem} → ${depois} caminhos`,
  )
  // as fotos e as faixas são desenhadas no canvas: a imagem muda com a caixa
  const imagem = async () => {
    await page.waitForTimeout(400)
    return page
      .locator('.leaflet-overlay-pane canvas')
      .first()
      .evaluate((c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let h = 0
        for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 3]) >>> 0
        return h
      })
  }
  const comFotos = await imagem()
  await legenda.getByTestId('map-legend-photos').uncheck()
  const semFotos = await imagem()
  await legenda.getByTestId('map-legend-photos').check()
  const deNovo = await imagem()
  check(
    'legenda: o interruptor das fotos esconde e volta a mostrar as fotos',
    comFotos !== semFotos && deNovo !== semFotos,
  )
  // vista 3D: a sua legenda, com as fotos e a rota
  await page.getByRole('button', { name: /Vista 3D|3D View/ }).click()
  const l3d = page.getByTestId('map3d-legend')
  await l3d.waitFor({ timeout: 20000 })
  // num ecrã largo a legenda da vista 3D já abre aberta; recolhida, abre-se
  const abrir3d = l3d.getByTestId('map3d-legend-toggle')
  if ((await abrir3d.getAttribute('aria-expanded')) !== 'true') await abrir3d.click()
  const caixas3d = await l3d
    .getByRole('switch')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
  const fotos3d = l3d.getByTestId('map3d-legend-photos')
  await fotos3d.uncheck()
  const desligada = !(await fotos3d.isChecked())
  await fotos3d.check()
  check(
    'legenda 3D: relevo, rota e fotos, e o interruptor das fotos liga e desliga',
    ['terrain', 'route', 'photos'].every((k) => caixas3d.includes(`map3d-legend-${k}`)) &&
      desligada &&
      (await fotos3d.isChecked()),
    caixas3d.join(','),
  )
  // nas cores da cena: sem bases, a rota em ciano com o realce âmbar e os
  // waypoints em ciano; o relevo global plano diz a cota, e o exagero
  // vertical escolhido no cabeçalho aparece no relevo
  const rota3d = await coresDoSimbolo(l3d.getByTestId('map3d-legend-route'))
  const pontos3d = await coresDoSimbolo(l3d.getByTestId('map3d-legend-waypoints'))
  const relevo3d = () => l3d.getByTestId('map3d-legend-terrain').locator('..').innerText()
  const antes3d = await relevo3d()
  await page
    .getByRole('group', { name: /Exagero vertical|Vertical exaggeration/ })
    .getByRole('button', { name: '2×' })
    .click()
  const depois3d = await relevo3d()
  check(
    'legenda 3D: a rota e os waypoints nas cores da cena, o relevo plano e o exagero',
    rota3d.join() === '#fbbf24,#22d3ee' &&
      pontos3d.join() === '#22d3ee' &&
      /Relevo plano, à cota de 0 m/.test(antes3d) &&
      /Exagero vertical 1×/.test(antes3d) &&
      /Exagero vertical 2×/.test(depois3d) &&
      (await page.getByTestId('map3d-summary').innerText()) === 'Área · 1 voo',
    `rota ${rota3d} · waypoints ${pontos3d} · ${antes3d.replace(/\s+/g, ' ')} → ${depois3d.replace(/\s+/g, ' ')}`,
  )
  // o botão do cabeçalho da legenda recolhe-a numa pastilha e volta a
  // abri-la, com o foco sempre no botão
  const focoNoBotao = () =>
    page.evaluate(
      () => document.activeElement?.getAttribute('data-testid') === 'map3d-legend-toggle',
    )
  await abrir3d.click()
  const recolhida =
    (await abrir3d.getAttribute('aria-expanded')) === 'false' &&
    !(await fotos3d.isVisible()) &&
    (await focoNoBotao())
  await abrir3d.click()
  check(
    'legenda 3D: o botão recolhe a legenda e volta a abri-la, com o foco nele',
    recolhida &&
      (await abrir3d.getAttribute('aria-expanded')) === 'true' &&
      (await fotos3d.isVisible()) &&
      (await focoNoBotao()),
  )
  check('legenda: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
