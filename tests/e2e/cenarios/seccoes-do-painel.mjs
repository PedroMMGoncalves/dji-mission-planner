import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { marcarBase, marcarPontos } from '../apoio/painel.mjs'
import { projectFile } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

/* ---- as secções do painel da área ------------------------------------- */
// Uma aberta de cada vez: abrir uma fecha a outra, e carregar na aberta
// fecha-a (pode ficar nenhuma). Sem escolha do operador, «Área e relevo» e,
// quando a área chega, «Parâmetros de voo», a menos que o operador já tenha
// aberto uma. A escolha dele fica lembrada neste aparelho; a secção que passa
// a ter o que mostrar abre-se sozinha (e fecha a outra), sem mudar essa
// escolha. O resumo de uma linha é a descrição do botão da secção.
const seccoesAbertas = (page) =>
  page
    .getByTestId('area-panel')
    .locator('section[data-testid^="card-"]')
    .evaluateAll((els) =>
      els
        .filter(
          (e) => e.querySelector(':scope > h3 > button')?.getAttribute('aria-expanded') === 'true',
        )
        .map((e) => e.dataset.testid.slice(5)),
    )
const botaoSeccao = (page, card) => page.getByTestId(`card-${card}`).locator(':scope > h3 > button')
const resumoSeccao = (page, card) =>
  botaoSeccao(page, card).evaluate((b) =>
    (b.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim(),
  )
/** Recarrega a página e espera pelo painel da área. */
async function recarregar(page) {
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('area-panel').waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(800)
}

scenario('seccoes-do-painel', async () => {
  const a = await openMission({})
  await a.page.getByTestId('area-panel').waitFor({ state: 'visible', timeout: 20000 })
  const semArea = await seccoesAbertas(a.page)
  const resumos0 = {
    missao: await resumoSeccao(a.page, 'missao'),
    area: await resumoSeccao(a.page, 'area'),
    divisao: await resumoSeccao(a.page, 'divisao'),
    resumo: await resumoSeccao(a.page, 'resumo'),
  }
  check(
    'secções: sem área, só «Área e relevo» aberta',
    JSON.stringify(semArea) === '["area"]',
    JSON.stringify(semArea),
  )
  check(
    'secções: o essencial numa linha, na descrição do botão (a da área também aberta)',
    /RTK (ligado|desligado)$/.test(resumos0.missao) &&
      resumos0.area === 'Sem área: desenhe-a no mapa ou importe-a' &&
      resumos0.divisao === 'Nenhuma · um só voo' &&
      resumos0.resumo === 'Sem plano',
    JSON.stringify(resumos0),
  )
  // aberta pelo operador antes de a área chegar, a da missão fica: a área
  // que chega não abre a dos parâmetros de voo por cima da escolha dele
  await botaoSeccao(a.page, 'missao').click()
  const daMissao = await seccoesAbertas(a.page)
  await a.page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]').setInputFiles(fx.rect)
  await a.page.locator('path.area-ring').first().waitFor({ timeout: 20000 })
  await a.page.waitForTimeout(800)
  const daMissaoComArea = await seccoesAbertas(a.page)
  check(
    'secções: abrir a da missão fecha a da área, e a área que chega deixa a que o operador abriu',
    JSON.stringify(daMissao) === '["missao"]' && JSON.stringify(daMissaoComArea) === '["missao"]',
    `${JSON.stringify(daMissao)} -> ${JSON.stringify(daMissaoComArea)}`,
  )
  await a.page.close()

  const { page, errors } = await openMission({ area: fx.rect })
  await page.waitForTimeout(800)
  const comArea = await seccoesAbertas(page)
  const resumos = {
    area: await resumoSeccao(page, 'area'),
    voo: await resumoSeccao(page, 'voo'),
    resumo: await resumoSeccao(page, 'resumo'),
  }
  check(
    'secções: quando a área chega abre-se «Parâmetros de voo», e a da área fecha-se',
    JSON.stringify(comArea) === '["voo"]',
    JSON.stringify(comArea),
  )
  check(
    'secções: o resumo da área diz os hectares e o relevo; o do plano, os voos',
    /^\d+\.\d{2} ha · /.test(resumos.area) &&
      /^1 voo · /.test(resumos.resumo) &&
      // aberta, a secção dos parâmetros de voo mostra o resumo por baixo do título
      / m (AGL|acima da descolagem)/.test(resumos.voo),
    JSON.stringify(resumos),
  )
  // o operador: abrir uma fecha a outra, carregar na aberta fecha-a (fica
  // nenhuma), e também «nenhuma» fica lembrada neste aparelho
  await botaoSeccao(page, 'area').click()
  const umaDeCadaVez = [await seccoesAbertas(page)]
  await botaoSeccao(page, 'divisao').click()
  umaDeCadaVez.push(await seccoesAbertas(page))
  await botaoSeccao(page, 'divisao').click()
  umaDeCadaVez.push(await seccoesAbertas(page))
  await recarregar(page)
  umaDeCadaVez.push(await seccoesAbertas(page))
  check(
    'secções: uma aberta de cada vez, a aberta fecha-se no título, e «nenhuma» fica lembrada',
    JSON.stringify(umaDeCadaVez) === '[["area"],["divisao"],[],[]]',
    JSON.stringify(umaDeCadaVez),
  )
  await botaoSeccao(page, 'divisao').click()
  const escolha = await seccoesAbertas(page)
  await recarregar(page)
  const depois = await seccoesAbertas(page)
  check(
    'secções: a escolha do operador fica lembrada depois de recarregar',
    JSON.stringify(escolha) === '["divisao"]' && JSON.stringify(depois) === '["divisao"]',
    `${JSON.stringify(escolha)} -> ${JSON.stringify(depois)}`,
  )

  // o que passa a ter o que mostrar abre a sua secção sozinho, fechada, e
  // fecha a outra; `mostra` é o que tem a mostrar, à vista
  const abreSozinha = async (oQue, seccao, nome, faz, mostra) => {
    const antes = await seccoesAbertas(page)
    await faz()
    await page
      .locator(`[data-testid="card-${seccao}"] > h3 > button[aria-expanded="true"]`)
      .waitFor({ timeout: 10000 })
      .catch(() => {})
    const agora = await seccoesAbertas(page)
    check(
      `secções: ${oQue} abre «${nome}», fechada, e fecha a outra`,
      !antes.includes(seccao) &&
        JSON.stringify(agora) === JSON.stringify([seccao]) &&
        (await mostra.isVisible()),
      `${JSON.stringify(antes)} -> ${JSON.stringify(agora)}`,
    )
  }
  // marcar uma base e os pontos de inspecção na barra do mapa: o botão do
  // cartão, com o mesmo nome, e o aviso de que se estão a marcar pontos
  await abreSozinha(
    'marcar uma base no mapa',
    'bases',
    'Bases e segurança',
    () => marcarBase(page, 'mapa').click(),
    marcarBase(page),
  )
  await marcarBase(page, 'mapa').click()
  await abreSozinha(
    'marcar pontos de inspecção no mapa',
    'extras',
    'Extras',
    () => marcarPontos(page, 'mapa').click(),
    page.getByTestId('card-extras').getByText(/^A marcar pontos de inspecção:/),
  )
  await marcarPontos(page, 'mapa').click()
  // um ficheiro de área que não abre (só com o eixo de uma estrada): o erro,
  // junto de «Importar área»
  const eixo = join(OUT, 'seccoes-eixo.kml')
  writeFileSync(
    eixo,
    `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>EN 2</name>
<LineString><coordinates>${toLL(200, 150).join(',')},0 ${toLL(2700, 1950).join(',')},0</coordinates></LineString>
</Placemark></Document></kml>`,
  )
  const areaInput = page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
  await abreSozinha(
    'um ficheiro de área que não abre',
    'area',
    'Área e relevo',
    () => areaInput.setInputFiles(eixo),
    page.getByTestId('import-error'),
  )
  // um projecto que não abre: o erro, junto de «Abrir projecto»
  const mau = join(OUT, 'seccoes-projecto-mau.json')
  writeFileSync(mau, JSON.stringify({ version: 2, ring: 'x' }))
  await abreSozinha(
    'um projecto que não abre',
    'missao',
    'Missão',
    () => projectFile(page).setInputFiles(mau),
    page.getByTestId('project-error'),
  )
  // um ficheiro em coordenadas projectadas sem sistema: a pergunta do CRS
  await abreSozinha(
    'a pergunta do sistema de coordenadas',
    'area',
    'Área e relevo',
    () => areaInput.setInputFiles(fx.projected),
    page.locator('#crs-select'),
  )
  await page
    .getByTestId('card-area')
    .getByRole('button', { name: /^(Cancelar|Cancel)$/ })
    .click()
  // nenhuma destas mudou a escolha do operador: recarregada, a da divisão
  await recarregar(page)
  const lembrada = await seccoesAbertas(page)
  check(
    'secções: as que se abrem sozinhas não mudam a escolha lembrada do operador',
    JSON.stringify(lembrada) === '["divisao"]',
    JSON.stringify(lembrada),
  )
  const erros = [...a.errors, ...errors]
  check('secções: sem erros de página', erros.length === 0, erros.join(' | '))
  await page.close()
  return { page }
})
