import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// A vista 3D mostra as zonas de exclusão, com uma linha na legenda: via-se a rota a dar uma
// volta sem nada que dissesse porquê.
const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]

scenario('vista-3d-zonas', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      ring: caixa(0, 0, 900, 600),
      holes: [caixa(200, 200, 320, 320), caixa(560, 250, 700, 380)],
      areaOrigin: 'draw',
      split: { noFlyZones: [0] },
      terrainFollow: { enabled: true },
    },
  )
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: /Vista 3D|3D View/ }).click()
  const legenda = page.getByTestId('map3d-legend')
  await legenda.waitFor({ timeout: 20000 })
  const zonas = legenda.getByTestId('map3d-legend-zones')
  const texto = (await zonas.count()) ? await zonas.innerText() : ''
  check(
    '3D: as zonas têm uma linha na legenda, com os dois tipos',
    /Zonas de exclusão/.test(texto) && /muro/.test(texto) && /contorno/.test(texto),
    texto.replace(/\s+/g, ' '),
  )
  await page.waitForTimeout(2500)
  const cena = () => page.locator('canvas').last().screenshot()
  const com = await cena()
  await page.screenshot({ path: join(OUT, 'vista-3d-zonas.png') })
  await zonas.click()
  await page.waitForTimeout(500)
  const sem = await cena()
  check('3D: o interruptor esconde-as', !com.equals(sem))
  check('3D: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
