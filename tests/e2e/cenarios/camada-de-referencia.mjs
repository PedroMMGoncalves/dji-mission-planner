import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import proj4 from 'proj4'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { kmzTextos } from '../apoio/ficheiros.mjs'
import { clickMap, noEcra } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, modo, naBarra } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { toLL, toM } from '../fixtures.mjs'

// Camadas de referência (#280): um ficheiro só para ver e prender o cursor. Os vértices
// da zona e da área caem nos dele; o projecto gravado e o KMZ não o levam.
const TM06 =
  '+proj=tmerc +lat_0=39.6682583333333 +lon_0=-8.13310833333333 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs'
const emTM06 = (p) => proj4(proj4.WGS84, TM06, p)

const ficheiro = (nome, geometrias) => {
  const file = join(OUT, nome)
  const features = geometrias.map((geometry) => ({ type: 'Feature', properties: {}, geometry }))
  writeFileSync(file, JSON.stringify({ type: 'FeatureCollection', features }))
  return file
}
const linha = (...ps) => ({ type: 'LineString', coordinates: ps })
const cartao = (page) => page.getByTestId('reference-layers')
const linhas = (page) => page.getByTestId('reference-row')
const carregar = (page, file) => page.getByTestId('reference-file').setInputFiles(file)
/** O rato a (dx, dy) píxeis do ponto em metros; com `clicar`, carrega aí. */
const junto = async (page, [x, y], dx, dy, clicar = false) => {
  const [px, py] = await noEcra(page, x, y)
  await page.mouse.move(px + dx, py + dy)
  if (clicar) await page.mouse.click(px + dx, py + dy)
  await page.waitForTimeout(clicar ? 350 : 80)
}
const marcas = (page) => page.locator('path.snap-mark').count()
const longe = (p, m) => Math.hypot(toM(...p)[0] - m[0], toM(...p)[1] - m[1])
/** Quantos píxeis o desenho das camadas de referência pinta. */
const pintados = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.leaflet-reference-pane canvas')
    if (!(c instanceof HTMLCanvasElement)) return 0
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height)
    let n = 0
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n += 1
    return n
  })

// um caminho com um vértice em [1100, 900], um marco, e um ponto fora da área
const CAMINHO = [900.25, 700.5]
const MARCO = [1500.75, 1300.25]
const FORA = [2790.5, 2030.25]
const PONTA = [333.125, 444.375]
const LOTE = [
  [1700, 400],
  [2200, 420],
  [2150, 600],
  [1720, 580],
]

scenario('camada-de-referencia', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true })
  await exportReady(page)
  await abrirNoPainel(page, 'area')
  const antes = await savedProject(page)
  const file = ficheiro('cadastro-lote.geojson', [
    linha(toLL(...PONTA), toLL(...CAMINHO), toLL(1900, 700)),
    { type: 'Polygon', coordinates: [[0, 1, 2, 3, 0].map((i) => toLL(...LOTE[i]))] },
    { type: 'Point', coordinates: toLL(...MARCO) },
    { type: 'Point', coordinates: toLL(...FORA) },
  ])
  await carregar(page, file)
  await linhas(page).waitFor()
  const texto = await cartao(page).innerText()
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'camada-de-referencia.png') })
  check(
    'referência: o cartão diz o ficheiro, as linhas e os pontos, e que não se grava',
    /cadastro-lote\.geojson/.test(texto) &&
      /Linhas e contornos: 2 · pontos: 2/.test(texto) &&
      /Não se grava no projecto/.test(texto),
    texto.replace(/\s+/g, ' '),
  )
  check('referência: desenha-se no mapa', (await pintados(page)) > 200)

  // uma zona com dois vértices presos à camada: o do caminho e o marco
  await naBarra(page)
    .getByRole('button', { name: /^Desenhar zona$/ })
    .click()
  await junto(page, CAMINHO, 7, -6)
  const preso = await page.locator('path.snap-vertex').count()
  await page.keyboard.down('Alt')
  const comAlt = await marcas(page)
  await page.keyboard.up('Alt')
  // a meio do caminho, no lado
  await junto(page, [1400, 700.25], 0, -7)
  const noLado = await page.locator('path.snap-side').count()
  await junto(page, CAMINHO, 7, -6, true)
  await junto(page, MARCO, -6, 7, true)
  await clickMap(page, 900, 1400)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
  const p1 = await savedProject(page)
  const zona = p1.holes?.[0] ?? []
  check(
    'referência: o cursor prende-se aos vértices e lados dela, e o Alt solta-o',
    preso === 1 && comAlt === 0 && noLado === 1,
    `${preso}, ${comAlt}, ${noLado}`,
  )
  check(
    'referência: dois vértices da zona ficam no caminho e no marco',
    zona.length === 3 && longe(zona[0], CAMINHO) < 0.01 && longe(zona[1], MARCO) < 0.01,
    JSON.stringify(zona.map((p) => toM(...p).map((v) => Number(v.toFixed(2))))),
  )

  // um vértice da área, arrastado, também
  const canto = await page.locator('.vertex-handle').nth(2).boundingBox()
  const [fx0, fy0] = await noEcra(page, ...FORA)
  await page.mouse.move(canto.x + canto.width / 2, canto.y + canto.height / 2)
  await page.mouse.down()
  await page.mouse.move(fx0 - 30, fy0 + 25, { steps: 5 })
  await page.mouse.move(fx0 + 6, fy0 + 6, { steps: 5 })
  await page.mouse.up()
  await page.waitForTimeout(400)
  const p2 = await savedProject(page)
  check(
    'referência: um vértice da área, arrastado, prende-se a um ponto dela',
    longe(p2.ring[2], FORA) < 0.01,
    `${longe(p2.ring[2], FORA).toFixed(2)} m`,
  )

  // não entra no projecto, nem em nada do que o browser guarda, nem no KMZ
  const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  const ponta = toLL(...PONTA)[0].toFixed(5)
  check(
    'referência: não entra no projecto nem em nada do que o browser guarda',
    Object.keys(p2).sort().join() === Object.keys(antes).sort().join() &&
      ![JSON.stringify(p2), guardado].some((s) => s.includes('cadastro') || s.includes(ponta)),
  )
  await exportReady(page)
  const { template, waylines } = await kmzTextos(
    await exportKmz(page, join(OUT, 'camada-de-referencia.kmz')),
  )
  check(
    'referência: não entra no KMZ',
    ![template, waylines].some((s) => s.includes('cadastro') || s.includes(ponta)) &&
      waylines.includes('<wpml:index>'),
  )

  // esconder, na legenda: sai do mapa e deixa de prender
  const legenda = page.getByTestId('map-legend')
  await legenda.getByTestId('map-legend-toggle').click()
  const interruptor = legenda.getByRole('switch', { name: 'cadastro-lote.geojson' })
  const ligado = await interruptor.getAttribute('aria-checked')
  await page.screenshot({ path: join(OUT, 'camada-de-referencia-legenda.png') })
  await interruptor.click()
  await legenda.getByTestId('map-legend-toggle').click()
  await page.waitForTimeout(300)
  const escondida = await pintados(page)
  const noCartao = await linhas(page).getByRole('switch').isChecked()
  await naBarra(page)
    .getByRole('button', { name: /^Régua/ })
    .click()
  await junto(page, [1400, 700.25], 0, -4)
  const semCamada = await marcas(page)
  await linhas(page).getByRole('switch').click()
  await junto(page, [1400, 700.25], 0, -5)
  const comCamada = await marcas(page)
  check(
    'referência: escondida na legenda, sai do mapa e não prende; à vista, a régua prende-se',
    ligado === 'true' && escondida === 0 && !noCartao && semCamada === 0 && comCamada === 1,
    JSON.stringify([ligado, escondida, noCartao, semCamada, comCamada]),
  )
  await page.keyboard.press('Escape')

  // tirar
  await linhas(page).getByRole('button', { name: 'Tirar a camada cadastro-lote.geojson' }).click()
  await page.waitForTimeout(200)
  const p3 = await savedProject(page)
  check(
    'referência: tirada, sai do cartão e do mapa, e a área fica como estava',
    (await linhas(page).count()) === 0 &&
      (await pintados(page)) === 0 &&
      JSON.stringify([p3.ring, p3.holes]) === JSON.stringify([p2.ring, p2.holes]),
  )
  check(
    'referência: o foco passa ao botão de carregar',
    await page.evaluate(() => /Carregar camada/.test(document.activeElement?.textContent ?? '')),
  )
  check('referência: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('camada-de-referencia-sem-area', async () => {
  const { page, errors } = await openMission({})
  await abrirNoPainel(page, 'area')
  const ps = LOTE.map((p) => emTM06(toLL(...p)))
  await carregar(page, ficheiro('lotes-tm06.geojson', [linha(...ps)]))
  const pergunta = page.getByTestId('reference-pending')
  await pergunta.waitFor()
  await pergunta.getByRole('button', { name: 'Converter' }).click()
  await linhas(page).waitFor()
  await page.waitForTimeout(800)
  check(
    'referência sem área: pergunta o sistema, converte e enquadra a camada',
    (await pintados(page)) > 200 && (await savedProject(page))?.ring == null,
  )
  // ir à checklist e voltar: o mapa monta-se de novo, com ela
  await page.getByRole('button', { name: /Checklist de campo/ }).click()
  await page.getByRole('button', { name: /Voltar ao planeador/ }).click()
  await page.waitForTimeout(600)
  check(
    'referência: ao voltar da checklist continua no mapa',
    (await linhas(page).count()) === 1 && (await pintados(page)) > 0,
  )
  // o limite de todas juntas
  const muitos = Array.from({ length: 50001 }, (_, i) => toLL(i / 10, 0))
  await carregar(page, ficheiro('enorme.geojson', [linha(...muitos)]))
  const erro = page.getByTestId('reference-error')
  await erro.waitFor()
  check(
    'referência: acima do limite diz quantos tem e quantos cabem, e fica a que estava',
    /50001/.test(await erro.innerText()) &&
      /50000/.test(await erro.innerText()) &&
      (await linhas(page).count()) === 1,
    await erro.innerText(),
  )
  // noutro modo continua à vista; «Repor tudo» tira-a e «Desfazer» devolve-a
  await modo(page, /^Corredor$/)
  await page.waitForTimeout(500)
  const noCorredor = await pintados(page)
  await modo(page, /^Área$/)
  await page.locator('#project-button').click()
  await page.getByTestId('header-reset').click()
  await page.getByTestId('reset-confirm').click()
  await page.waitForTimeout(500)
  const reposto = await pintados(page)
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(500)
  const devolvida = await pintados(page)
  check(
    'referência: à vista nos outros modos; «Repor tudo» tira-a e o Ctrl+Z devolve-a',
    noCorredor > 200 && reposto === 0 && devolvida > 200,
    `${noCorredor}, ${reposto}, ${devolvida}`,
  )
  check('referência sem área: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
