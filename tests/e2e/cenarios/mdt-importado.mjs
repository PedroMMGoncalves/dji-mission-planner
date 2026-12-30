import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { afastar, clickMap } from '../apoio/mapa.mjs'
import { bodyText, exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, DESENHAR_EIXO, modo, semSeguirTerreno } from '../apoio/painel.mjs'

scenario('mdt-importado-acompanha-a-geometria', async () => {
  // MDT importado recortado para a área; um corredor desenhado depois sai do
  // recorte mas não do ficheiro: o relevo volta a sair do MESMO ficheiro, e
  // não do global nem de um bloqueio
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await semSeguirTerreno(page)
  await exportReady(page)
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.demBig)
  await page.waitForFunction(
    () => /MDT local grande\.tif|local DTM grande\.tif/.test(document.body.innerText),
    null,
    { timeout: 20000 },
  )
  await modo(page, /^Corredor$|^Corridor$/)
  // um eixo de ~7 km, de 2,3 km a oeste da área a 2,3 km a leste: dois
  // «Afastar» para as duas pontas ficarem à vista, ao lado do cartão das
  // métricas
  await afastar(page)
  await afastar(page)
  await page.getByRole('button', { name: DESENHAR_EIXO }).click()
  await clickMap(page, -2130, 1050)
  await clickMap(page, 5035, 975)
  await page.getByRole('button', { name: /^Concluir$|^Finish$/ }).click()
  // o relevo do fixture sobe centenas de metros à volta: com relevo sobre a
  // rota, o preflight vê a colisão; sem ele, diria que não há relevo
  await page.waitForTimeout(3000)
  await page.getByTestId('preflight-pill').click()
  const txt = await page.getByTestId('preflight-list').innerText()
  check(
    'mdt: corredor fora do recorte inicial tem relevo (o ficheiro recortado de novo)',
    !/Não há dados de relevo|não cobre toda a rota|There is no terrain data|does not cover the whole route/.test(
      txt,
    ) && /colide com o terreno|collides with the terrain/.test(txt),
    txt.slice(0, 200),
  )
  await modo(page, /^Área$|^Area$/)
  // a fonte do relevo diz-se na secção «Área e relevo»
  await abrirNoPainel(page, 'area')
  // de volta à área, o ficheiro volta a recortar-se e a secção abre-se: espera pelo que se
  // vê, como a verificação (o textContent traz também o que está escondido)
  await page
    .waitForFunction(
      () => /MDT local grande\.tif|local DTM grande\.tif/.test(document.body.innerText),
      null,
      { timeout: 20000 },
    )
    .catch(() => {})
  check(
    'mdt: a fonte continua a ser o ficheiro importado, não o relevo global',
    /MDT local grande\.tif|local DTM grande\.tif/.test(await bodyText(page)),
  )
  check('mdt: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
