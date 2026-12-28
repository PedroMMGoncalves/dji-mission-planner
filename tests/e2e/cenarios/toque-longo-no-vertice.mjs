import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// O dedo parado num vértice removia-o ao fim de 0,6 s, sem se ver e também quando a seguir
// se arrastava. Agora escolhe-o, com a caixa dele aberta, onde está «Remover vértice».
scenario('toque-longo-no-vertice', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false, viewport: { width: 1024, height: 768 } },
    {
      ring: [toLL(0, 0), toLL(400, 0), toLL(400, 300), toLL(200, 340), toLL(0, 300)],
      areaOrigin: 'draw',
    },
  )
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.vertex-handle').first().waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(800)
  const toque = (type, p) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: p ? [{ x: p[0], y: p[1], radiusX: 12, radiusY: 12 }] : [],
    })
  const centro = async (i) => {
    const b = await page.locator('.vertex-handle').nth(i).boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }
  const tocar = async (loc) => {
    const b = await loc.boundingBox()
    await toque('touchStart', [b.x + b.width / 2, b.y + b.height / 2])
    await toque('touchEnd')
    await page.waitForTimeout(500)
  }
  const caixa = page.getByTestId('vertex-box')
  const anel = async () => (await savedProject(page)).ring
  const antes = await anel()

  // parado, com o tremor de um dedo
  const p = await centro(1)
  await toque('touchStart', p)
  await page.waitForTimeout(400)
  await toque('touchMove', [p[0] + 3, p[1] + 2])
  await page.waitForTimeout(500)
  await toque('touchEnd')
  await page.waitForTimeout(500)
  const aberta = (await caixa.count()) === 1 ? await caixa.innerText() : ''
  check(
    'toque longo: escolhe o vértice e abre a caixa, sem o remover nem mexer',
    JSON.stringify(await anel()) === JSON.stringify(antes) &&
      /Vértice 2 da área/.test(aberta) &&
      /Remover vértice/.test(aberta),
    `${(await anel()).length} vértices; ${aberta.split('\n')[0]}`,
  )
  if (aberta) await tocar(page.getByRole('button', { name: /^Fechar e largar/ }))

  // parado e depois arrastado: é um arrasto
  const q = await centro(2)
  await toque('touchStart', q)
  await page.waitForTimeout(800)
  for (let k = 1; k <= 8; k += 1) {
    await toque('touchMove', [q[0] - 6 * k, q[1] + 5 * k])
    await page.waitForTimeout(25)
  }
  await toque('touchEnd')
  await page.waitForTimeout(700)
  const depois = await anel()
  check(
    'toque longo e arrasto: o vértice move-se, e não sai',
    depois.length === 5 && JSON.stringify(depois[2]) !== JSON.stringify(antes[2]),
    `${depois.length} vértices`,
  )

  await tocar(page.locator('.vertex-handle').nth(3))
  await page.screenshot({ path: 'tests/e2e/out/toque-longo.png' })
  await tocar(caixa.getByRole('button', { name: 'Remover vértice' }))
  check('com o dedo, «Remover vértice» tira-o', (await anel()).length === 4)
  check('toque longo: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
