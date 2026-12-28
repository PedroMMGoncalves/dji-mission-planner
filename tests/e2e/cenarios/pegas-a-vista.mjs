import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { afastar, caixaAnel, clickMapCentro, dragMarker } from '../apoio/mapa.mjs'
import { naBarra } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL, toM } from '../fixtures.mjs'

// As pegas da área apanham-se sempre: a de rodar, com os cartões da direita por cima do lado
// norte, e a de mover, com o pino de uma base no mesmo sítio (ao longe caem um no outro, e o
// arrasto levava a base). E um clique num controlo do mapa não é um clique no mapa.

const AREA = [toLL(0, 0), toLL(400, 0), toLL(400, 300), toLL(0, 300)]
/** O que está por cima do centro de uma pega; vazio se é ela. */
const porCima = (page, pega) =>
  page.locator(pega).evaluate((e) => {
    const r = e.getBoundingClientRect()
    return [0, 11, -11]
      .map((d) => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2 + d))
      .filter((h) => !e.contains(h))
      .map((h) => h?.closest('[data-testid]')?.dataset.testid ?? h?.className ?? 'fora')
      .join()
  })

scenario('pega-de-rodar-a-vista', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false, viewport: { width: 1024, height: 768 } },
    { ring: AREA, areaOrigin: 'draw' },
  )
  await page.locator('.rotate-handle').waitFor()
  await page.waitForTimeout(500)
  // o mapa arrastado até o lado norte da área ficar por baixo das pastilhas
  const arrastar = async (dx, dy) => {
    const map = await page.locator('.leaflet-container').boundingBox()
    const [x, y] = [map.x + 60, map.y + map.height - 120]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 10 })
    await page.waitForTimeout(150)
    await page.mouse.up()
    await page.waitForTimeout(700)
  }
  await afastar(page)
  const coluna = await page.getByTestId('stats-toggle').boundingBox()
  const a = await caixaAnel(page)
  const alvo = [coluna.x + coluna.width / 2, coluna.y + coluna.height + 36]
  await arrastar(alvo[0] - (a.x + a.w / 2), alvo[1] - a.y)
  const b = await caixaAnel(page)
  const tapada = await porCima(page, '.rotate-handle')
  await page.screenshot({ path: 'tests/e2e/out/pega-de-rodar.png' })
  check(
    'a pega de rodar passa para outro lado da área quando um cartão a tapa',
    b.y - 32 < coluna.y + coluna.height + 13 && tapada === '',
    `área em ${Math.round(b.y)}, pastilha até ${Math.round(coluna.y + coluna.height)}: ${tapada}`,
  )
  const antes = (await savedProject(page)).ring
  await dragMarker(page, page.locator('.rotate-handle'), 70, -40)
  const depois = (await savedProject(page)).ring
  check('e roda a área', JSON.stringify(antes) !== JSON.stringify(depois))
  check('pega de rodar: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('pega-de-mover-com-base', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: AREA,
      areaOrigin: 'draw',
      bases: [{ id: 'a', label: 'A', point: toLL(230, 150), radiusM: null }],
    },
  )
  await page.locator('.base-pin').waitFor()
  await page.waitForTimeout(500)
  for (let i = 0; i < 4; i += 1) await afastar(page)
  const p0 = await savedProject(page)
  await page.screenshot({ path: 'tests/e2e/out/pega-de-mover-base.png' })
  const tapada = await porCima(page, '.anchor-handle')
  await dragMarker(page, page.locator('.anchor-handle'), 60, 50)
  const p1 = await savedProject(page)
  const [m0, m1] = [toM(...p0.ring[0]), toM(...p1.ring[0])]
  check(
    'ao longe, a pega de mover não fica por baixo da base, e o arrasto move a área e não a base',
    tapada === '' &&
      Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) > 100 &&
      JSON.stringify(p0.bases) === JSON.stringify(p1.bases),
    `${tapada} ${m0} → ${m1}`,
  )

  // a escala, a meio de um desenho
  await naBarra(page)
    .getByRole('button', { name: /^Polígono/ })
    .click()
  await clickMapCentro(page, -100, 100)
  await page.locator('.leaflet-control-scale-line').click()
  await page.locator('.leaflet-control-attribution').click({ position: { x: 60, y: 8 } })
  await page.waitForTimeout(400)
  const vertices = await page.locator('path.draft-vertex').count()
  check('um clique na escala do mapa não põe um vértice', vertices === 1, `${vertices}`)
  check('pega de mover: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
