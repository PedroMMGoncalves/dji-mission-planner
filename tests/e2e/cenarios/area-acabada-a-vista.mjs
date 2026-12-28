import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { caixaAnel } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { naBarra } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// O que se escreve em coordenadas vê-se: cada vértice, e a área no fim, sem ficar por baixo
// da barra das medidas nem das métricas. Uma área que já se vê toda não mexe no mapa.

const ECRAS = [
  [1000, 600],
  [1024, 768],
  [1366, 768],
  [1500, 900],
]
const ANEL = [toLL(0, 0), toLL(400, 0), toLL(400, -500), toLL(0, -500)]

/** O que está por cima do centro de `loc`; vazio se é o mapa. */
const porCima = (loc) =>
  loc.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (h?.closest('.leaflet-container') && !h.closest('.leaflet-control')) return ''
    return h?.closest('[data-testid]')?.dataset.testid ?? 'fora do mapa'
  })

for (const [width, height] of ECRAS)
  scenario(`area-acabada-a-vista-${width}`, async () => {
    const { page, errors } = await openMission({ dem: false, viewport: { width, height } })
    await naBarra(page)
      .getByRole('button', { name: /^Polígono/ })
      .click()
    await page.getByRole('button', { name: 'Por coordenadas…' }).click()
    const campos = page.getByTestId('draw-coordinates')
    await campos.getByTestId('coord-system').selectOption('wgs84')
    const tapados = []
    for (const [i, [lon, lat]] of ANEL.entries()) {
      await campos.getByTestId('coord-x').fill(String(lon))
      await campos.getByTestId('coord-y').fill(String(lat))
      await campos.getByTestId('coord-y').press('Enter')
      await page.locator('path.draft-vertex').nth(i).waitFor({ state: 'attached' })
      await page.waitForTimeout(300)
      const cima = await porCima(page.locator('path.draft-vertex').nth(i))
      if (cima) tapados.push(`${i + 1} ← ${cima}`)
    }
    const barra = await page.getByTestId('draw-measures').boundingBox()
    await page.screenshot({ path: `tests/e2e/out/por-coordenadas-${width}.png` })
    check(
      `${width} × ${height}: cada vértice escrito vê-se, e a barra não passa de um quarto da altura`,
      tapados.length === 0 && barra.height < height / 4,
      `${tapados.join(' | ')} barra ${barra.height}`,
    )
    await page.keyboard.press('Enter')
    await page.locator('path.area-ring').waitFor({ state: 'attached' })
    await page.waitForTimeout(1000)
    const cantos = []
    for (const v of await page.locator('.vertex-handle').all()) cantos.push(await porCima(v))
    await page.screenshot({ path: `tests/e2e/out/area-acabada-${width}.png` })
    check(
      `${width} × ${height}: a área acabada vê-se toda, ao lado dos cartões`,
      cantos.length === 4 && cantos.every((c) => c === ''),
      cantos.join(' | '),
    )
    check(`${width} × ${height}: sem erros`, errors.length === 0, errors.join(' | '))
    await page.close()
    return { page }
  })

scenario('area-ja-a-vista-nao-mexe', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: ANEL, areaOrigin: 'draw' },
  )
  await page.locator('path.area-ring').waitFor({ state: 'attached' })
  await page.waitForTimeout(500)
  const a = await caixaAnel(page)
  const clicar = async (u, v) => {
    await page.mouse.click(a.x + u * a.w, a.y + v * a.h)
    await page.waitForTimeout(300)
  }
  await naBarra(page)
    .getByRole('button', { name: /^Polígono/ })
    .click()
  const pontos = [
    [0.2, 0.2],
    [0.8, 0.2],
    [0.5, 0.6],
  ]
  for (const [u, v] of pontos) await clicar(u, v)
  const esperado = pontos.map(([u, v]) => [a.x + u * a.w, a.y + v * a.h])
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1200)
  const agora = []
  for (const v of await page.locator('.vertex-handle').all()) {
    const b = await v.boundingBox()
    agora.push([b.x + b.width / 2, b.y + b.height / 2])
  }
  check(
    'uma área que já se vê toda não mexe no mapa',
    agora.length === 3 &&
      agora.every(([x, y], i) => Math.hypot(x - esperado[i][0], y - esperado[i][1]) < 2),
    JSON.stringify([esperado, agora]),
  )
  check('área à vista: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
