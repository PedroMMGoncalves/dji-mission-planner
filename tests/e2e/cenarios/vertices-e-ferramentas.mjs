import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { mapProjector } from '../apoio/mapa.mjs'
import { MARCAR_BASE, naBarra } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Com outra ferramenta na mão, o botão direito num vértice removia-o. E a pega de mover a
// área, no centro dela, tapava um vértice de uma zona que lá estivesse: não se apanhava.

const AREA = [toLL(0, 0), toLL(900, 0), toLL(900, 700), toLL(0, 700)]
const centro = async (loc) => {
  const b = await loc.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}

scenario('vertices-e-ferramentas', async () => {
  // um canto da zona no centro da área, onde fica a pega
  const zona = [toLL(300, 200), toLL(450, 200), toLL(450, 350), toLL(300, 350)]
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: AREA, holes: [zona], areaOrigin: 'draw' },
  )
  await page.locator('.zone-vertex-handle').first().waitFor()
  await page.waitForTimeout(500)

  const vertices = async () => (await savedProject(page)).ring.length
  const direito = async (loc) => {
    await page.mouse.click(...(await centro(loc)), { button: 'right' })
    await page.waitForTimeout(500)
  }
  const canto = page.locator('.vertex-handle').nth(1)
  for (const [nome, ferramenta] of [
    ['marcar base', MARCAR_BASE],
    ['régua', /^(Régua|Medir)/],
  ]) {
    await naBarra(page).getByRole('button', { name: ferramenta }).first().click()
    await direito(canto)
    const n = await vertices()
    check(`com «${nome}» na mão, o botão direito num vértice não o remove`, n === 4, `${n}`)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(250)
  }

  const proj = await mapProjector(
    page,
    { locator: page.locator('.vertex-handle').nth(0), lonlat: AREA[0] },
    { locator: page.locator('.vertex-handle').nth(2), lonlat: AREA[2] },
  )
  const [x, y] = proj(zona[2])
  const porCima = await page.evaluate(
    ([u, v]) => document.elementFromPoint(u, v)?.closest('.leaflet-marker-icon')?.className ?? '',
    [x, y],
  )
  await page.screenshot({ path: 'tests/e2e/out/vertices-e-ferramentas.png' })
  check(
    'a pega de mover não tapa um vértice de zona no centro da área',
    /zone-vertex-handle/.test(porCima),
    porCima,
  )
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 40, y - 40, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(900)
  const p = await savedProject(page)
  check(
    'e o arrasto muda a zona, e não a área',
    JSON.stringify(p.ring) === JSON.stringify(AREA) &&
      JSON.stringify(p.holes[0]) !== JSON.stringify(zona),
  )

  // sem ferramenta, o botão direito continua a remover
  await direito(canto)
  check('sem ferramenta na mão, o botão direito remove o vértice', (await vertices()) === 3)
  check('vértices e ferramentas: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
