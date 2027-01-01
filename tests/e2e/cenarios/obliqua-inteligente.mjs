import { join } from 'node:path'
import { check, scenario } from '../apoio/contas.mjs'
import { OUT } from '../apoio/ambiente.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { closeDrawer, CROSS, openDrawer } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { readRoutes } from '../kmz.mjs'

// A oblíqua inteligente liga-se na gaveta do voo, desliga «Seguir o terreno» e sai num
// template de área; ao desligar, o terreno volta a como estava.
scenario('obliqua-inteligente', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: true },
    { drone: { aircraftId: 'M400', payloadId: 'P1' }, split: { mode: 'none' } },
  )
  const gaveta = page.getByTestId('drawer-voo')
  const chave = page.getByTestId('smart-oblique')
  const gravado = async () => {
    await page.waitForTimeout(900)
    return savedProject(page)
  }

  await openDrawer(page, 'voo')
  const antes = (await gravado()).terrainFollow.enabled
  await chave.click()
  let p = await gravado()
  check(
    'oblíqua inteligente: liga-se, e desliga «Seguir o terreno»',
    p.params.smartOblique === true && p.terrainFollow.enabled === false,
  )
  check(
    'oblíqua inteligente: substitui a dupla grelha no painel',
    (await gaveta.getByText(CROSS).count()) === 0,
  )
  const campo = page.getByTestId('smart-oblique-pitch')
  const entrada = (await campo.locator('input').count()) ? campo.locator('input') : campo
  await entrada.fill('-60')
  await entrada.press('Enter')
  p = await gravado()
  check('oblíqua inteligente: a inclinação grava-se', p.params.smartObliquePitch === -60)
  await page.screenshot({ path: join(OUT, 'obliqua-inteligente.png') })
  await closeDrawer(page)

  const file = await exportKmz(page, join(OUT, 'obliqua-inteligente.kmz'))
  const [rota] = await readRoutes(file)
  const t = rota.template
  check(
    'oblíqua inteligente: o KMZ leva a área e a inclinação',
    t.includes('<wpml:templateType>mapping2d<') &&
      t.includes('<wpml:smartObliqueEnable>1<') &&
      t.includes('<wpml:smartObliqueGimbalPitch>-60<') &&
      t.includes('<Polygon>'),
  )

  await openDrawer(page, 'voo')
  await chave.click()
  p = await gravado()
  check(
    'oblíqua inteligente: ao desligar, «Seguir o terreno» volta ao que era',
    p.params.smartOblique === false && p.terrainFollow.enabled === antes,
    `${p.terrainFollow.enabled} vs ${antes}`,
  )
  check('oblíqua inteligente: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
