import { readFileSync } from 'node:fs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, modo, naBarra, revelar, undo } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Um desenho por acabar é só da sessão: o que se grava, o que se guarda em ficheiro e o que
// volta ao recarregar é o que lá estava antes de o começar.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
const LINHA = [toLL(100, 100), toLL(600, 400)]
const PROJECTO = {
  ring: caixa(0, 0, 700, 500),
  holes: [caixa(100, 100, 200, 200)],
  areaOrigin: 'draw',
  split: { noFlyZones: [0] },
}
const desenho = (p) =>
  JSON.stringify([
    [p.ring, p.holes, p.areaOrigin, p.anchor, p.split.noFlyZones, p.split.outsideZones],
    [p.corridorConfig?.centreline ?? null, p.faceConfig?.baseline ?? null],
  ])
const gravado = async (page) => {
  await page.waitForTimeout(1000)
  return desenho(await savedProject(page))
}
const naFerramenta = (nome) => (page) => naBarra(page).getByRole('button', { name: nome }).click()
/** O botão do cartão da linha, que com ela já desenhada vem fechado. */
const desenharLinha = async (page) => {
  const botao = page.getByRole('button', { name: /^Desenhar/, includeHidden: true })
  await revelar(page, botao)
  await botao.first().click()
}

const DESENHOS = [
  { nome: 'polígono', comeca: naFerramenta(/^Polígono/), vertices: 1 },
  { nome: 'rectângulo por um lado', comeca: naFerramenta(/^Rectângulo/), vertices: 1 },
  { nome: 'quadrado', comeca: naFerramenta(/^Quadrado/), vertices: 0 },
  { nome: 'zona', comeca: naFerramenta(/^Desenhar zona/), vertices: 2 },
  {
    nome: 'eixo do corredor',
    separador: /^Corredor$/,
    comeca: desenharLinha,
    vertices: 1,
  },
  { nome: 'pé da face', separador: /^Face$/, comeca: desenharLinha, vertices: 1 },
]

scenario('desenho-por-acabar-gravado', async () => {
  const { page, errors } = await comProjecto({ area: fx.rect, dem: false }, PROJECTO)
  await exportReady(page)
  // também as duas linhas já desenhadas, para se ver que ficam
  const p = await savedProject(page)
  p.corridorConfig.centreline = LINHA
  p.faceConfig.baseline = LINHA
  await page.evaluate(
    (texto) => localStorage.setItem('dji-mission-planner:project:v1', texto),
    JSON.stringify(p),
  )
  const abre = async () => {
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.locator('path.area-ring').first().waitFor({ state: 'attached', timeout: 20000 })
    await page.waitForTimeout(500)
  }
  await abre()
  const antes = await gravado(page)
  const perdidos = []
  for (const { nome, separador, comeca, vertices } of DESENHOS) {
    if (separador) await modo(page, separador)
    await comeca(page)
    for (let i = 0; i < vertices; i += 1) await clickMapCentro(page, -160 + 90 * i, 150)
    if ((await gravado(page)) !== antes) perdidos.push(`${nome}: a meio`)
    await abre()
    if ((await gravado(page)) !== antes) perdidos.push(`${nome}: recarregado`)
  }
  check(
    'desenho por acabar: o projecto gravado não muda, e recarregar não perde nada',
    perdidos.length === 0 && antes.includes('['),
    perdidos.join(' | '),
  )
  await modo(page, /^Área$/)

  // «Guardar projecto» a meio
  const guardados = []
  for (const { nome, comeca, vertices } of DESENHOS.slice(0, 3)) {
    await comeca(page)
    for (let i = 0; i < vertices; i += 1) await clickMapCentro(page, -160 + 90 * i, 150)
    await abrirNoPainel(page, 'missao')
    // o projecto é o mesmo: dentro de um segundo era um duplo toque (EXPORT_PAUSE_MS)
    await page.waitForTimeout(1100)
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.getByRole('button', { name: /Guardar projecto/ }).click(),
    ])
    if (desenho(JSON.parse(readFileSync(await dl.path(), 'utf8'))) !== antes) guardados.push(nome)
    await exportReady(page)
    await page.keyboard.press('Escape')
  }
  check(
    'desenho por acabar: «Guardar projecto» leva a área de antes, e a missão ainda se exporta',
    guardados.length === 0,
    guardados.join(' | '),
  )

  // no mapa: a área de antes esbatida e sem pegas, com o desenho por cima
  await naFerramenta(/^Polígono/)(page)
  await clickMapCentro(page, -160, 150)
  const atras = await page.locator('.leaflet-area-back-pane path.area-ring').count()
  const pegas = await page.locator('.vertex-handle, .zone-vertex-handle, .area-handle').count()
  const aviso = await page.getByTestId('keeps-area').count()
  check(
    'desenho por acabar: a área de antes vê-se em segundo plano, sem pegas, e o cartão di-lo',
    atras === 1 && pegas === 0 && aviso === 1,
    `atrás ${atras}, pegas ${pegas}, aviso ${aviso}`,
  )
  // acabado, é a nova; um só Ctrl+Z traz a de antes
  await clickMapCentro(page, -40, 150)
  await clickMapCentro(page, -100, 60)
  await page.locator('path.draft-close').click()
  const nova = await gravado(page)
  await undo(page)
  check(
    'desenho acabado: a área é a nova, sem as zonas da outra, e um Ctrl+Z traz a de antes',
    JSON.parse(nova)[0][0].length === 3 &&
      JSON.parse(nova)[0][1].length === 0 &&
      (await gravado(page)) === antes,
    nova.slice(0, 120),
  )
  check('desenho por acabar: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
