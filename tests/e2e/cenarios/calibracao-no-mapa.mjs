import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport } from '../apoio/exportar.mjs'
import { zipOrder } from '../apoio/ficheiros.mjs'
import { clickMap, noEcra, RECT_M } from '../apoio/mapa.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, abrirNotas } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

const ONDE = [RECT_M.x0 + 900, RECT_M.y0 + 700]
const projecto = (bases) => ({
  drone: { aircraftId: 'M400', payloadId: 'R3' },
  params: { altitude: 50, manualSpacing: 50, angle: 0, magCalibration: true },
  // em células, onde a figura é um voo à parte: em «Bateria», os quadrados de um projecto
  // anterior com voos feitos (os de agora são os blocos de bateria-ligada.mjs)
  split: { mode: 'battery', keptCells: true },
  bases,
  terrainFollow: { enabled: true, tolerance: 5 },
})
const BASES = [
  [500, 500],
  [1500, 500],
  [500, 1500],
  [2300, 1400],
].map((p, i) => ({ id: `b${i}`, label: 'ABCD'[i], point: toLL(...p), radiusM: null }))

/** Põe o ponto de calibração pela acção do preflight e um clique no mapa. */
async function marcarNoMapa(page) {
  await page.getByTestId('preflight-pill').click()
  const lista = page.getByTestId('preflight-list')
  await lista.waitFor({ state: 'visible', timeout: 5000 })
  await abrirNotas(page)
  await lista.locator('[data-code="mag-cal-unplaced"]').getByTestId('preflight-action').click()
  await clickMap(page, ...ONDE)
}
const nomeDaFigura = (page) => page.locator('.calibration-label span')
const linhasDoMapa = (page) => page.locator('.block-label span').allInnerTexts()

// O operador marca o ponto numa divisão em células, com várias bases: a figura aparece por cima do
// plano, com cor e nome próprios, e vai no ZIP num voo só seu.
scenario('calibracao-no-mapa', async () => {
  const { page, errors } = await comProjecto({ area: fx.rect, dem: false }, projecto(BASES))
  await exportReady(page)
  check('calibração no mapa: sem ponto, sem figura', (await nomeDaFigura(page).count()) === 0)
  const antes = await linhasDoMapa(page)
  await marcarNoMapa(page)
  const nome = nomeDaFigura(page)
  await nome.waitFor({ timeout: 10000 })
  await page.waitForFunction(() =>
    /· [A-D]-1$/.test(document.querySelector('.calibration-label')?.textContent ?? ''),
  )
  const texto = await nome.innerText()
  const depois = await linhasDoMapa(page)
  check(
    'calibração no mapa: o nome diz o voo, que é o primeiro da base, e os outros ficam todos',
    /^Calibração · [A-D]-1$/.test(texto) &&
      depois.length === antes.length &&
      !depois.includes(texto.split(' · ')[1]),
    `${texto}; ${antes.length} → ${depois.length} rótulos`,
  )
  // a figura fica onde se clicou, e nada do mapa a tapa
  const sitio = await page
    .locator('path.calibration-figure, .calibration-mark')
    .first()
    .boundingBox()
  const alvo = await noEcra(page, ...ONDE)
  const centro = [sitio.x + sitio.width / 2, sitio.y + sitio.height / 2]
  check(
    'calibração no mapa: a figura está à volta do ponto clicado',
    Math.hypot(centro[0] - alvo[0], centro[1] - alvo[1]) < 6,
    `${centro.map(Math.round)} / ${alvo.map(Math.round)}`,
  )
  const z = await page.evaluate(() => {
    const of = (q) => Number(getComputedStyle(document.querySelector(q)).zIndex)
    return ['calibration', 'marker', 'overlay'].map((p) => of(`.leaflet-${p}-pane`))
  })
  check('calibração no mapa: por cima dos rótulos e das linhas', z[0] > z[1] && z[1] > z[2], `${z}`)
  await page.screenshot({ path: join(OUT, 'calibracao-no-mapa.png') })

  // a legenda tem-na, e esconde-a
  const legenda = page.getByTestId('map-legend')
  await legenda.getByTestId('map-legend-toggle').click()
  const linha = legenda.getByTestId('map-legend-calibration')
  await page.screenshot({ path: join(OUT, 'calibracao-legenda.png') })
  await linha.uncheck()
  const escondida = (await nome.count()) === 0
  await linha.check()
  check(
    'calibração no mapa: a legenda esconde-a e volta a mostrá-la',
    escondida && (await nome.count()) === 1,
  )

  const zip = join(OUT, 'calibracao-no-mapa.zip')
  await download(page, headerExport(page), zip)
  const nomes = (await zipOrder(zip)).filter((n) => n.endsWith('.kmz'))
  const voo = texto.split(' · ')[1]
  check(
    'calibração no mapa: o ZIP leva o voo dela, na pasta da base',
    nomes.length === antes.length + 1 &&
      nomes.filter((n) => n.endsWith('-cal.kmz')).length === 1 &&
      new RegExp(`^base-${voo[0]}/.*_${voo[0]}-0*1-cal\\.kmz$`).test(
        nomes.find((n) => n.endsWith('-cal.kmz')),
      ),
    `${nomes.length} KMZ: ${nomes.find((n) => n.endsWith('-cal.kmz'))}`,
  )

  // a vista 3D também a tem
  await page.getByRole('button', { name: /Vista 3D|3D View/ }).click()
  const l3d = page.getByTestId('map3d-legend')
  await l3d.waitFor({ timeout: 20000 })
  const linha3d = l3d.getByTestId('map3d-legend-calibration')
  await linha3d.waitFor({ timeout: 10000 })
  await page.waitForTimeout(2500)
  const cena = () => page.locator('canvas').last().screenshot()
  const com = await cena()
  await page.screenshot({ path: join(OUT, 'calibracao-3d.png') })
  await linha3d.click()
  await page.waitForTimeout(500)
  check('calibração no mapa: a vista 3D tem-na, e esconde-a', !com.equals(await cena()))
  check('calibração no mapa: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

// Sem bases, a figura não entra nas células: vê-se na mesma, e tanto o mapa como o cartão
// dizem que está fora da missão.
scenario('calibracao-fora-da-missao', async () => {
  const { page, errors } = await comProjecto({ area: fx.rect, dem: false }, projecto([]))
  await exportReady(page)
  await marcarNoMapa(page)
  const nome = nomeDaFigura(page)
  await nome.waitFor({ timeout: 10000 })
  const texto = await nome.innerText()
  check(
    'calibração fora da missão: o mapa mostra-a e di-lo',
    texto === 'Calibração · fora da missão',
    texto,
  )
  await abrirNoPainel(page, 'voo')
  await page.getByTestId('mag-cal-out-export').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'calibracao-fora-da-missao.png') })
  check(
    'calibração fora da missão: o cartão exporta-a à parte',
    await page.getByTestId('mag-cal-out-export').isEnabled(),
  )
  await page.getByTestId('preflight-pill').click()
  const accoes = await page
    .getByTestId('preflight-list')
    .locator('[data-code="mag-cal-cells"]')
    .getByTestId('preflight-action')
    .allInnerTexts()
  check(
    'calibração fora da missão: o preflight propõe marcar a base ou «Dividir de novo», por estar já em «Bateria»',
    accoes.join(' | ') === 'Marcar a base no mapa | Dividir de novo',
    accoes.join(' | '),
  )
  check('calibração fora da missão: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
