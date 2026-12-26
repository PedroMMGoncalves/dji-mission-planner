import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, openDrawer } from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

// M4T térmica: cada acção de foto do KMZ leva a lente ir (payloadLensIndex);
// a larga leva visable (a grafia dos ficheiros reais do M4); os enums da aeronave e do payload são os do M4T
scenario('m4t-termica-exporta-lente-ir', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  const sel = (v) =>
    page
      .locator('select')
      .filter({ has: page.locator(`option[value="${v}"]`) })
      .first()
  // a aeronave e o sensor, na secção «Missão»
  await abrirNoPainel(page, 'missao')
  await sel('M4T').selectOption('M4T')
  await openDrawer(page, 'missao')
  await sel('M4T_THERMAL').selectOption('M4T_THERMAL')
  await closeDrawer(page)
  await exportReady(page)
  const lentes = (w) => {
    const fotos = (w.match(/<wpml:actionActuatorFunc>takePhoto</g) ?? []).length
    const ir = (w.match(/<wpml:payloadLensIndex>ir</g) ?? []).length
    const vis = (w.match(/<wpml:payloadLensIndex>visable</g) ?? []).length
    const wide = (w.match(/<wpml:payloadLensIndex>wide</g) ?? []).length
    return { fotos, ir, vis, wide }
  }
  const termica = await readRoutes(await exportKmz(page, join(OUT, 'm4t-termica.kmz')))
  const t = lentes(termica[0].wpml)
  check(
    'M4T térmica: todas as acções de foto levam a lente ir',
    t.fotos > 0 && t.ir === t.fotos && t.vis === 0 && t.wide === 0,
    `${t.ir} ir, ${t.vis} visable, ${t.wide} wide, ${t.fotos} fotos`,
  )
  check(
    'M4T térmica: enums da aeronave (99) e do payload (89) no KMZ',
    /<wpml:droneEnumValue>99</.test(termica[0].wpml) &&
      /<wpml:payloadEnumValue>89</.test(termica[0].wpml),
  )
  await openDrawer(page, 'missao')
  await sel('M4T_WIDE').selectOption('M4T_WIDE')
  await closeDrawer(page)
  await exportReady(page)
  const larga = await readRoutes(await exportKmz(page, join(OUT, 'm4t-larga.kmz')))
  const l = lentes(larga[0].wpml)
  check(
    'M4T larga: todas as acções de foto levam a lente visable',
    l.fotos > 0 && l.vis === l.fotos && l.ir === 0 && l.wide === 0,
    `${l.vis} visable, ${l.ir} ir, ${l.wide} wide, ${l.fotos} fotos`,
  )
  check('M4T: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
