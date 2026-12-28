import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { modo, naBarra, openDrawer, revelar } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Uma tecla é da camada aberta mais acima: com uma janela, a checklist ou uma gaveta
// aberta, nem o desenho nem o Ctrl+Z mexem no mapa que está por trás.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
const cabecalho = (nome) => (page) =>
  page.locator('header').getByRole('button', { name: nome }).first().click()

const ajuda = async (page) => {
  await cabecalho(/^(Ajuda|Help)$/)(page)
  // o foco sai da pesquisa
  await page.locator('[aria-modal="true"] nav button').nth(3).click()
}
const CAMADAS = {
  configuração: (page) => page.getByTestId('open-settings').click(),
  ajuda,
  checklist: cabecalho(/Checklist de campo/),
  'gaveta do cartão 2': (page) => openDrawer(page, 'area'),
  preflight: (page) => page.getByTestId('preflight-pill').click(),
  'menu do projecto': (page) => page.locator('#project-button').click(),
  'repor tudo': async (page) => {
    await page.locator('#project-button').click()
    await page.getByTestId('header-reset').click()
  },
  relatório: cabecalho(/^Relatório$/),
  'vista 3D': cabecalho(/Vista 3D/),
}
const daBarra = (nome) => (page) => naBarra(page).getByRole('button', { name: nome }).click()
const daLinha = async (page) => {
  const botao = page.getByRole('button', { name: /^Desenhar/, includeHidden: true })
  await revelar(page, botao)
  await botao.first().click()
}
const DESENHOS = [
  { nome: 'polígono', comeca: daBarra(/^Polígono/), n: 3, camadas: Object.keys(CAMADAS) },
  { nome: 'rectângulo por um lado', comeca: daBarra(/^Rectângulo/), n: 1 },
  { nome: 'zona', comeca: daBarra(/^Desenhar zona/), n: 3 },
  {
    nome: 'eixo do corredor',
    separador: /^Corredor$/,
    comeca: daLinha,
    n: 3,
    camadas: ['configuração', 'ajuda', 'checklist', 'menu do projecto'],
  },
  {
    nome: 'pé da face',
    separador: /^Face$/,
    comeca: daLinha,
    n: 1,
    camadas: ['configuração', 'ajuda', 'checklist', 'menu do projecto'],
  },
]
const PRINCIPAIS = ['configuração', 'ajuda', 'checklist', 'gaveta do cartão 2']
const TECLAS = ['Backspace', 'Delete', 'Control+z', 'Escape']

/** Fecha o que uma camada tenha deixado aberto (a checklist não fecha com o Esc). */
const fecha = async (page) => {
  for (let i = 0; i < 3; i += 1) {
    const volta = page
      .locator('.chk-root')
      .getByRole('button', { name: /Voltar ao planeador/ })
      .first()
    if (await volta.count()) await volta.click()
    if (!(await page.locator('[aria-modal="true"], [data-testid^="drawer-"]:visible').count()))
      return
    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
  }
}
const vertices = (page) => page.locator('path.draft-vertex').count()

scenario('teclas-por-camada', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: caixa(0, 0, 700, 500), areaOrigin: 'draw' },
  )
  await exportReady(page)
  const comeca = async ({ comeca: inicio, n }) => {
    await inicio(page)
    for (let i = 0; i < n; i += 1) await clickMapCentro(page, -150 + 80 * i, i === 1 ? -120 : 40)
    await page.waitForTimeout(150)
  }
  for (const d of DESENHOS) {
    if (d.separador) await modo(page, d.separador)
    const mexidas = []
    await comeca(d)
    const quantos = await vertices(page)
    for (const nome of d.camadas ?? PRINCIPAIS) {
      await CAMADAS[nome](page)
      await page.waitForTimeout(200)
      for (const tecla of TECLAS) {
        await page.keyboard.press(tecla)
        await page.waitForTimeout(80)
        // a checklist tira o mapa do ecrã: conta-se ao voltar
        if (await page.locator('.chk-root').count()) continue
        const agora = await vertices(page)
        if (agora === quantos) continue
        mexidas.push(`${nome} + ${tecla}: ${quantos} → ${agora}`)
        break
      }
      await fecha(page)
      await page.waitForTimeout(200)
      if ((await vertices(page)) === quantos) continue
      if (nome === 'checklist') mexidas.push(`checklist: ${quantos} → ${await vertices(page)}`)
      // de novo, para a camada seguinte
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await comeca(d)
    }
    check(
      `teclas por camada, ${d.nome}: por trás de uma janela o desenho fica como estava`,
      quantos === d.n && mexidas.length === 0,
      `${quantos} vértices; ${mexidas.join(' | ')}`,
    )
    // sem nada por cima, as teclas são do desenho
    await page.evaluate(() => document.activeElement?.blur?.())
    await page.keyboard.press('Backspace')
    await page.waitForTimeout(150)
    const menos = await vertices(page)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
    check(
      `teclas por camada, ${d.nome}: sem nada por cima, Backspace tira um vértice e Esc cancela`,
      menos === d.n - 1 && (await vertices(page)) === 0,
      `${menos}`,
    )
  }

  // sem desenho: o Ctrl+Z por trás de uma janela desfazia a última edição da área
  await modo(page, /^Área$/)
  const alca = page.locator('.vertex-handle').first()
  await alca.click()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(1000)
  const editada = JSON.stringify((await savedProject(page)).ring)
  const desfeitas = []
  for (const nome of ['configuração', 'ajuda', 'checklist', 'relatório', 'vista 3D']) {
    await CAMADAS[nome](page)
    await page.waitForTimeout(200)
    await page.keyboard.press('Control+z')
    await fecha(page)
    await page.waitForTimeout(1000)
    if (JSON.stringify((await savedProject(page)).ring) !== editada) {
      desfeitas.push(nome)
      await page.keyboard.press('Control+y')
      await page.waitForTimeout(800)
    }
  }
  check(
    'teclas por camada: o Ctrl+Z por trás de uma janela não desfaz a área',
    desfeitas.length === 0,
    desfeitas.join(' | '),
  )
  await page.evaluate(() => document.activeElement?.blur?.())
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(1000)
  check(
    'teclas por camada: fechadas as janelas, o Ctrl+Z desfaz',
    JSON.stringify((await savedProject(page)).ring) !== editada,
  )
  check('teclas por camada: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
