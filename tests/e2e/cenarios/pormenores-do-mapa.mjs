import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMapCentro } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, naBarra } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Pormenores do que se vê no mapa ao desenhar: o texto que o Shift seleccionava, os rótulos
// e as dicas que se tapavam, e o que ficava em português na interface em inglês.

const cruza = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

scenario('mapa-pormenores', async () => {
  const { page, errors } = await openMission({ dem: false, viewport: { width: 1366, height: 768 } })
  // uma camada de referência traz o botão da legenda, com o guia ainda aberto
  await abrirNoPainel(page, 'area')
  const linha = { type: 'LineString', coordinates: [toLL(0, 0), toLL(300, 100)] }
  await page.getByTestId('reference-file').setInputFiles({
    name: 'caminhos.geojson',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(linha)),
  })
  await page.getByTestId('map-legend-toggle').waitFor()
  const [guia, legenda] = [
    await page.getByTestId('first-steps').boundingBox(),
    await page.getByTestId('map-legend-toggle').boundingBox(),
  ]
  check(
    'a legenda não tapa os primeiros passos',
    !cruza(guia, legenda),
    `guia até ${guia.y + guia.height}, legenda desde ${legenda.y}`,
  )

  // o Shift prende a 45°: a selecção de texto não pode ir atrás do clique
  await page.getByRole('heading', { name: 'Área', exact: true }).first().click()
  await naBarra(page)
    .getByRole('button', { name: /^Rectângulo/ })
    .click()
  await clickMapCentro(page, -60, 60)
  await page.keyboard.down('Shift')
  await clickMapCentro(page, 60, -60)
  await page.keyboard.up('Shift')
  const seleccao = await page.evaluate(() => getSelection().toString())
  check('Shift+clique ao desenhar não selecciona texto', seleccao === '', seleccao.slice(0, 80))

  // a profundidade, com o rato fora do mapa, ao lado do comprimento da linha de base
  await page.getByTestId('draw-distance').fill('20')
  const sobrepostos = []
  for (const outro of [false, true]) {
    if (outro) await page.getByRole('button', { name: 'Outro lado' }).click()
    await page.mouse.move(200, 300)
    await page.waitForTimeout(150)
    const tag = await page.locator('.draft-tag').boundingBox()
    for (const l of await page.locator('.draft-side-label span').all())
      if (cruza(tag, await l.boundingBox())) sobrepostos.push(`${outro}: ${await l.innerText()}`)
    await page.screenshot({ path: `tests/e2e/out/profundidade-${outro}.png` })
  }
  check(
    'os rótulos da linha de base e da profundidade não se tapam',
    sobrepostos.length === 0,
    sobrepostos.join(' | '),
  )
  check('pormenores do mapa: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('mapa-em-ingles', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: [toLL(0, 0), toLL(600, 0), toLL(600, 400), toLL(0, 400)], areaOrigin: 'draw' },
  )
  const credito = () => page.locator('.leaflet-control-attribution').innerText()
  const antes = await credito()
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.waitForTimeout(400)
  const depois = await credito()
  check(
    'a atribuição do mapa muda com a língua, sem ficar a de antes',
    /Imagens © Esri, Etiquetas © Esri/.test(antes) &&
      /Imagery © Esri, Labels © Esri/.test(depois) &&
      !/Imagens|Etiquetas/.test(depois),
    `${antes} → ${depois}`,
  )
  await page.locator('.vertex-handle').first().click()
  const sistemas = await page.getByTestId('vertex-box').locator('option').allInnerTexts()
  check(
    'os sistemas de coordenadas em inglês',
    sistemas.join() === 'PT-TM06 / ETRS89,WGS84 (degrees)',
    sistemas.join(' | '),
  )
  // a dica da pega lê-se inteira, em linhas, sem sair do mapa
  await page.locator('.anchor-handle').hover()
  await page.waitForTimeout(300)
  const dica = await page.locator('.leaflet-tooltip.handle-tip').boundingBox()
  check('a dica da pega de mover cabe', dica.width <= 240 && dica.height > 30, JSON.stringify(dica))
  await page.screenshot({ path: 'tests/e2e/out/dica-da-pega.png' })
  check('mapa em inglês: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
