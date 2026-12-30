import { join } from 'node:path'
import { AGL_M, OUT } from '../apoio/ambiente.mjs'
import { check, clearanceOk, executavel, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { PASS_MODE, STOP_MODE, turnModes } from '../apoio/ficheiros.mjs'
import { openMission } from '../apoio/pagina.mjs'
import {
  closeDrawer,
  configure,
  openDrawer,
  pillText,
  semBloqueio,
  semSeguirTerreno,
} from '../apoio/painel.mjs'
import { ground, toM } from '../fixtures.mjs'
import { analyseRoute, readRoutes } from '../kmz.mjs'

/* Paragem nos waypoints: com seguimento de terreno as faixas levam vértices
   a meio. Por omissão passam sem parar e só os cantos param; «Em todos»
   repõe a paragem em cada ponto. */
scenario('paragens-waypoints', async () => {
  const { page, errors } = await openMission({ area: fx.u })
  await semSeguirTerreno(page)
  // um controlo segmentado na gaveta dos parâmetros de voo (só nos cantos | em todos)
  const stops = page.getByRole('group', {
    name: /^(Paragem nos waypoints|Stop at waypoints)$/,
    includeHidden: true,
  })
  const escolha = (re) => stops.getByRole('button', { name: re, includeHidden: true })
  check('paragens: controlo escondido sem pontos intermédios', (await stops.count()) === 0)
  await configure(page, { tf: true })
  check(
    'paragens: com seguimento de terreno aparece, só nos cantos por omissão',
    (await stops.count()) === 1 &&
      (await escolha(/^(Só nos cantos|Corners only)$/).getAttribute('aria-pressed')) === 'true',
  )
  const cantos = turnModes(
    (await readRoutes(await exportKmz(page, join(OUT, 'u-tf-cantos.kmz'))))[0].wpml,
  )
  const nPass = cantos.filter((m) => m === PASS_MODE).length
  check(
    'paragens: vértices do terreno passam, extremos param',
    nPass > 0 && cantos[0] === STOP_MODE && cantos.at(-1) === STOP_MODE,
    `${nPass} de ${cantos.length} passam`,
  )
  await openDrawer(page, 'voo')
  await escolha(/^(Em todos|At every waypoint)$/).click()
  await page.waitForTimeout(800)
  const todos = turnModes(
    (await readRoutes(await exportKmz(page, join(OUT, 'u-tf-todos.kmz'))))[0].wpml,
  )
  check(
    'paragens: «Em todos» pára em cada waypoint',
    todos.length === cantos.length && todos.every((m) => m === STOP_MODE),
    `${todos.length} waypoints`,
  )
  check('paragens: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Seguir o terreno com foto por waypoint: os pontos de foto entram na rota do
// relevo, com a acção a seguir o ponto; a exportação deixa de ficar bloqueada
scenario('terreno-foto-por-waypoint', async () => {
  const { page, errors } = await openMission({ area: fx.u })
  await configure(page, { tf: true })
  await openDrawer(page, 'voo')
  await page
    .getByRole('group', { name: /^(Disparo por|Trigger by)$/ })
    .getByRole('button', { name: 'Waypoint', exact: true })
    .click()
  await page.waitForTimeout(800)
  await closeDrawer(page)
  const pill = await pillText(page)
  check('terreno + foto por waypoint: sem bloqueio no preflight', semBloqueio(pill), pill)
  const routes = await readRoutes(await exportKmz(page, join(OUT, 'u-tf-waypoint.kmz')))
  const wpml = routes[0].wpml
  const tiros = (wpml.match(/<wpml:actionActuatorFunc>takePhoto</g) ?? []).length
  const alturas = [...wpml.matchAll(/<wpml:executeHeight>([^<]+)</g)].map((m) => +m[1])
  const r = analyseRoute(wpml, { toM, ground, aglNominalM: AGL_M })
  executavel(r)
  check(
    'terreno + foto por waypoint: uma acção de foto por ponto de foto, às dezenas, com alturas do relevo',
    tiros >= 30 && Math.max(...alturas) - Math.min(...alturas) > 10,
    `${tiros} fotos, alturas ${Math.min(...alturas)}–${Math.max(...alturas)} m`,
  )
  check(
    'terreno + foto por waypoint: a rota segue o relevo com a folga pedida',
    clearanceOk(r),
    `${r.minClearance.toFixed(1)} m (AGL ${r.agl}) ${r.minAt}`,
  )
  check('terreno + foto por waypoint: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
