import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { clickMap, dragMarker } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, marcarBase, undo } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { rectRing, toLL } from '../fixtures.mjs'

// Voos marcados feitos e um toque na pega da área (#279): a aplicação pergunta antes,
// com quantos se perdem; «Cancelar» deixa tudo como estava, pega incluída.

const quadrado = (x, y, l) => [toLL(x, y), toLL(x + l, y), toLL(x + l, y + l), toLL(x, y + l)]
const comDuasZonas = () => {
  const file = join(OUT, 'pvf-duas-zonas.geojson')
  const aneis = [
    rectRing.slice(0, -1),
    quadrado(1300, 700, 100),
    quadrado(2300, 300, 100),
    quadrado(520, 1800, 100),
  ]
  const coordinates = aneis.map((r) => [...r, r[0]])
  writeFileSync(
    file,
    JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } }),
  )
  return file
}
const gravado = async (page) => {
  await page.waitForTimeout(700)
  const { ring, holes } = await savedProject(page)
  return JSON.stringify([ring, holes])
}

scenario('perder-voos-feitos', async () => {
  const { page, errors } = await openMission({ area: comDuasZonas(), dem: false })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { split: 'Quadrícula' })
  // uma base só, posta à mão: propor bases para 70 voos demora numa máquina lenta
  await abrirNoPainel(page, 'bases')
  await marcarBase(page).click()
  await clickMap(page, 1000, 1500)
  await page.keyboard.press('Escape')
  await zonesReady(page)
  await page.getByTestId('day-open').click()
  const painel = page.getByTestId('day-panel')
  await painel.waitFor({ timeout: 5000 })
  const feitos = () => painel.locator('[data-testid="day-row"][data-done="true"]').count()
  for (let i = 0; i < 2; i += 1) {
    await painel.getByTestId('day-mark-next').click()
    await page.waitForTimeout(250)
  }
  // e o voo que tem a zona 3, no canto noroeste
  await painel
    .locator('[data-testid="day-row"][data-flight="A-14"]')
    .getByRole('button')
    .first()
    .click()
  await page.waitForTimeout(250)
  const pega = page.locator('.anchor-handle')
  const janela = page.getByTestId('flown-marks-dialog')
  const antes = await gravado(page)
  const sitio = await pega.boundingBox()
  check('feitos: três voos marcados', (await feitos()) === 3, String(await feitos()))

  await dragMarker(page, pega, 90, -40)
  const texto = await janela.innerText()
  const foco = await page.evaluate(() => document.activeElement.textContent)
  await page.screenshot({ path: join(OUT, 'perder-voos-feitos.png') })
  check(
    'arrastar a pega: pergunta com os números, e o foco em «Cancelar»',
    /Há 3 voos marcados como feitos; esta alteração põe 3 por voar\. Continuar\?/.test(texto) &&
      foco === 'Cancelar',
    `${texto.replace(/\s+/g, ' ')} · ${foco}`,
  )
  // o Ctrl+Z e as teclas do mapa não passam para baixo da janela
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Escape')
  await janela.waitFor({ state: 'detached', timeout: 3000 })
  await page.waitForTimeout(300)
  const volta = await pega.boundingBox()
  check(
    'Esc: a área, as marcas e a pega ficam como estavam',
    (await gravado(page)) === antes &&
      (await feitos()) === 3 &&
      Math.hypot(volta.x - sitio.x, volta.y - sitio.y) < 1,
    `pega a ${Math.hypot(volta.x - sitio.x, volta.y - sitio.y).toFixed(1)} px`,
  )

  // as setas, com o foco na pega: uma pergunta na primeira, e o foco volta à pega
  await pega.focus()
  await page.keyboard.press('Shift+ArrowUp')
  await janela.getByTestId('flown-marks-confirm').click()
  await page.waitForTimeout(400)
  const naPega = await page.evaluate(() =>
    Boolean(document.activeElement?.closest('.anchor-handle')),
  )
  await page.keyboard.press('Shift+ArrowUp')
  await page.waitForTimeout(400)
  check(
    'setas: «Continuar» vale para as seguintes, com o foco outra vez na pega',
    naPega && (await janela.count()) === 0 && (await gravado(page)) !== antes,
    `foco na pega: ${naPega}`,
  )
  await undo(page)
  check(
    'setas: um Ctrl+Z repõe a área e as marcas',
    (await gravado(page)) === antes && (await feitos()) === 3,
    String(await feitos()),
  )

  // a zona 3 está num voo feito, a 1 longe deles
  await dragMarker(page, page.locator('.zone-vertex-handle.zone-of-3').nth(0), -10, 20)
  const deUm = await janela.innerText()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  check(
    'uma zona num voo feito: só esse se perde',
    /Há 3 voos .* põe 1 por voar/.test(deUm) && (await gravado(page)) === antes,
    deUm.replace(/\s+/g, ' '),
  )
  await dragMarker(page, page.locator('.zone-vertex-handle.zone-of-1').nth(1), 25, 25)
  check(
    'uma zona fora dos voos feitos muda sem perguntar',
    (await janela.count()) === 0 && (await feitos()) === 3 && (await gravado(page)) !== antes,
  )

  await dragMarker(page, pega, 90, -40)
  await janela.getByRole('button', { name: 'Continuar' }).click()
  await page.waitForTimeout(1200)
  check('«Continuar»: as marcas saem', (await feitos()) === 0, String(await feitos()))
  await dragMarker(page, pega, -40, 0)
  check('sem voos feitos já não pergunta', (await janela.count()) === 0)
  check('perder voos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
