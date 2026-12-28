import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// O chão já voado fica no mapa depois de uma mudança que refaz os voos: sem ele, quem
// continua o trabalho revoa o que já tem ou deixa um buraco.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]

scenario('chao-ja-voado', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false, viewport: { width: 1366, height: 768 } },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      ring: caixa(0, 0, 1200, 800),
      areaOrigin: 'draw',
      params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
      split: { mode: 'tiles', tileSize: 400 },
      bases: [{ id: 'a', label: 'A', point: toLL(600, 400), radiusM: null }],
    },
  )
  const dia = page.getByTestId('day-panel')
  await page.getByTestId('day-open').click()
  await dia.waitFor({ timeout: 5000 })
  const feitos = []
  for (let i = 0; i < 2; i += 1) {
    feitos.push(await dia.getByTestId('day-next').getAttribute('data-flight'))
    await dia.getByTestId('day-mark-next').click()
    await page.waitForTimeout(300)
  }
  check(
    'chão voado: com o plano com que se voou, os feitos são os do plano, sem segunda marca',
    (await page.locator('.flown-label').count()) === 0,
  )
  await dia
    .getByRole('button', { name: /^Fechar/ })
    .first()
    .click()
  await abrirNoPainel(page, 'voo')
  const altura = page
    .getByTestId('card-voo')
    .locator('label', { hasText: /Altura acima da descolagem|Altura AGL/ })
    .locator('input')
    .first()
  await altura.fill('60')
  await altura.press('Enter')
  const janela = page.getByTestId('flown-marks-dialog')
  await janela.waitFor({ timeout: 5000 })
  const lista = (await janela.getByTestId('flown-marks-list').innerText()).replace(/\s+/g, ' ')
  await page.screenshot({ path: join(OUT, 'chao-ja-voado-pergunta.png') })
  check(
    'chão voado: a pergunta diz que voos se perdem',
    feitos.every((f) => lista.includes(f)),
    `${feitos.join()} · ${lista}`,
  )
  await janela.getByTestId('flown-marks-confirm').click()
  await janela.waitFor({ state: 'detached', timeout: 5000 })
  await page.locator('.flown-label').first().waitFor({ timeout: 8000 })
  const marcas = (await page.locator('.flown-label').allInnerTexts()).join(' | ')
  check(
    'chão voado: depois de continuar, o mapa mostra o que se voou, com o nome do voo',
    feitos.every((f) => marcas.includes(f)),
    marcas,
  )

  await page.getByTestId('map-legend-toggle').click()
  const camada = page.getByTestId('map-legend-flown')
  await camada.uncheck()
  const sem = await page.locator('.flown-label').count()
  await camada.check()
  const com = await page.locator('.flown-label').count()
  check(
    'chão voado: a legenda esconde-o e volta a mostrá-lo',
    sem === 0 && com === 2,
    `${sem}, ${com}`,
  )
  await page.getByTestId('map-legend-toggle').click()

  // o primeiro voo do plano novo é o mesmo quadrado, a outra altura
  await page.getByTestId('day-open').click()
  await dia.waitFor({ timeout: 5000 })
  const aviso = await dia.getByTestId('day-next-flown').innerText()
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(OUT, 'chao-ja-voado.png') })
  check(
    'chão voado: o painel do dia diz que o voo seguinte fica em cima dele',
    aviso.includes(feitos[0]),
    aviso,
  )

  // 1366 × 768, com o aviso dos registos: o voo seguinte e a lista chegam-se, e a missão
  // inteira fica à vista ao lado do painel
  const medidas = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect()
    const rola = r('[data-testid=day-scroll]')
    const next = r('[data-testid=day-next]')
    const mapa = r('.leaflet-container')
    const area = r('path.area-ring')
    return {
      next: next.top >= rola.top && next.bottom <= rola.bottom,
      area:
        area.left >= mapa.left &&
        area.right <= mapa.right &&
        area.top >= mapa.top &&
        area.bottom <= mapa.bottom,
    }
  })
  await dia.getByTestId('day-row').last().scrollIntoViewIfNeeded()
  const ultima = await dia.getByTestId('day-row').last().boundingBox()
  const rola = await dia.getByTestId('day-scroll').boundingBox()
  check(
    'painel do dia a 1366 × 768: o voo seguinte inteiro, e a última linha chega-se a rolar',
    medidas.next && ultima.y >= rola.y && ultima.y + ultima.height <= rola.y + rola.height + 1,
    JSON.stringify({ medidas, ultima, rola }),
  )
  check('painel do dia a 1366 × 768: a área inteira fica no mapa que sobra', medidas.area)
  check('chão voado: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
