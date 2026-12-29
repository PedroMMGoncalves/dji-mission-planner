import { join } from 'node:path'
import { AGL_M, OUT } from '../apoio/ambiente.mjs'
import { check, clearanceOk, executavel, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { bodyText, openMission } from '../apoio/pagina.mjs'
import { closeDrawer, configure, openDrawer, revelar } from '../apoio/painel.mjs'
import { ground, toM } from '../fixtures.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

scenario('rectangulo-crosshatch-tf', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  // o datum está na gaveta do cartão «Área e relevo»
  await openDrawer(page, 'area')
  check(
    'terreno: datum vertical apresentado no painel (MDT sem GeoKeys verticais)',
    /Datum vertical: não declarado|Vertical datum: not declared/.test(await bodyText(page)),
  )
  await closeDrawer(page)
  await configure(page, { cross: true, tf: true })
  const txt = await bodyText(page)
  // as cotas e os waypoints estão na gaveta do cartão 3
  await openDrawer(page, 'voo')
  const cotas = page
    .getByTestId('drawer-voo')
    .getByText(/\d+ (waypoints com altura própria|waypoints with individual heights)/)
  await revelar(page, cotas)
  check('gaveta: waypoints com altura própria', await cotas.isVisible())
  await closeDrawer(page)
  check('painel: fonte do terreno é o MDT local', /MDT local dem\.tif|local DTM dem\.tif/.test(txt))
  const routes = await readRoutes(await exportKmz(page, join(OUT, 'rect-cross-tf.kmz')))
  const r = analyseRoute(routes[0].wpml, { toM, ground, aglNominalM: AGL_M })
  executavel(r)
  check(
    'rota única, sem valores não finitos',
    routes.length === 1 && r.nan === 0,
    `${r.n} waypoints`,
  )
  check(
    'folga ao solo ≥ AGL − tolerância em toda a rota',
    clearanceOk(r),
    `${r.minClearance.toFixed(1)} m (AGL ${r.agl}) ${r.minAt}`,
  )
  check(
    'disparo: um grupo por grelha, ligação entre grelhas sem disparo',
    r.groups.length === 2 && r.linksWithoutTrigger >= 1,
    `${r.groups.length} grupos, ${r.linksWithoutTrigger} ligações`,
  )
  await page.getByRole('button', { name: /Vista 3D|3D View/ }).click()
  await page.waitForSelector('canvas', { timeout: 15000 })
  await page.waitForTimeout(1500)
  check('vista 3D abre sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('u-terrain-follow', async () => {
  const { page, errors } = await openMission({ area: fx.u })
  await configure(page, { tf: true })
  const routes = await readRoutes(await exportKmz(page, join(OUT, 'u-tf.kmz')))
  const r = analyseRoute(routes[0].wpml, { toM, ground, aglNominalM: AGL_M })
  executavel(r)
  // antes da correcção das ligações: 64,4 m para 100 m de AGL
  check(
    'U: ligações através do entalhe sobem sobre a colina',
    clearanceOk(r),
    `${r.minClearance.toFixed(1)} m (AGL ${r.agl}) ${r.minAt}`,
  )
  check('U: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('u-crosshatch-tf', async () => {
  const { page, errors } = await openMission({ area: fx.u })
  await configure(page, { cross: true, tf: true })
  const routes = await readRoutes(await exportKmz(page, join(OUT, 'u-cross-tf.kmz')))
  const r = analyseRoute(routes[0].wpml, { toM, ground, aglNominalM: AGL_M })
  executavel(r)
  // antes da correcção das ligações: 17,8 m para 100 m de AGL
  check(
    'U + dupla grelha: folga ≥ AGL − tolerância, ligações incluídas',
    clearanceOk(r),
    `${r.minClearance.toFixed(1)} m (AGL ${r.agl}) ${r.minAt}`,
  )
  check(
    'U + dupla grelha: disparo suspenso nas travessias do entalhe',
    r.groups.length >= 3 && r.linksWithoutTrigger >= 3,
    `${r.groups.length} grupos, ${r.linksWithoutTrigger} ligações`,
  )
  check('U + dupla grelha: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('blocos-bateria-crosshatch-nadir-tf', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { cross: true, nadir: true, tf: true, split: 'Bateria' })
  const routes = await readRoutes(await exportKmz(page, join(OUT, 'blocos.zip')))
  const rs = routes.map((x) => analyseRoute(x.wpml, { toM, ground, aglNominalM: AGL_M }))
  check('blocos: um KMZ por bloco', routes.length >= 2, `${routes.length} blocos`)
  check(
    'blocos: folga ao solo em todos os blocos',
    rs.every(clearanceOk),
    rs.map((r) => r.minClearance.toFixed(0)).join(','),
  )
  // cada bloco arranca da base: o primeiro troço é uma linha, não um ponto de
  // ligação. As faixas da primeira grelha são E-W (90°) e as ligações entre
  // elas N-S: o troço tem de ser E-W. Com o mosaico recortado uma célula de
  // bordo pode ter faixas curtas, pelo que o comprimento já não serve de
  // critério (antes: >= 100 m, com quadrados inteiros). O segundo ponto é onde o
  // disparo da linha começa (seamShots), à distância mínima da DJI ou mais
  check(
    'blocos: cada bloco começa numa linha de voo',
    rs.every(
      (r) =>
        Math.abs(r.firstSeg[0]) >= 2.1 && Math.abs(r.firstSeg[1]) <= 0.02 * Math.abs(r.firstSeg[0]),
    ),
    rs.map((r) => `${r.firstSeg[0].toFixed(0)}/${r.firstSeg[1].toFixed(0)}`).join(','),
  )
  check(
    'blocos: intervalos de disparo válidos em índices locais',
    rs.every((r) => r.groups.length >= 1 && r.groups.every(([s, e]) => s <= e && e < r.n)),
  )
  check('blocos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
