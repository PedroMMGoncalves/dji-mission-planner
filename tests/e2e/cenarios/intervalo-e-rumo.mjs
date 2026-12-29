import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { closeDrawer, inv, reach } from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

// Intervalo de disparo escrito à mão: em «Distância» os metros, em «Tempo»
// os segundos, tal como saem no KMZ e nas estatísticas, com a sobreposição
// frontal que resulta; e o rumo fixo, o mesmo ângulo em todos os waypoints.
scenario('intervalo-manual-e-rumo-fixo', async () => {
  // relevo global plano: com o MDT de colinas, a grelha sem seguir terreno bloqueia
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await exportReady(page)
  const usa = async (loc) => {
    const { el, where } = await reach(page, 'voo', loc)
    if (!where) throw new Error('controlo do cartão «Parâmetros de voo» fora de alcance')
    return el
  }
  const params = (wpml, tipo) =>
    [
      ...wpml.matchAll(
        new RegExp(
          `<wpml:actionTriggerType>${tipo}</wpml:actionTriggerType>\\s*<wpml:actionTriggerParam>([\\d.]+)<`,
          'g',
        ),
      ),
    ].map((m) => Number(m[1]))
  await (await usa(inv.id('interval-manual'))).check()
  check(
    'espaçamento automático: a dica da gaveta traz a unidade',
    (await page.getByText(/Automático: [\d.]+ m, pela sobreposição lateral/).count()) > 0,
  )
  // o valor escreve-se no cartão, no lugar da sobreposição frontal
  await closeDrawer(page)
  const metros = await usa(inv.id('interval-metres'))
  await metros.fill('25')
  await metros.press('Tab')
  await page.waitForTimeout(600)
  const sobre = await page.getByTestId('flight-result').innerText()
  let [r] = await readRoutes(await exportKmz(page, join(OUT, 'intervalo-25m.kmz')))
  let p = params(r.wpml, 'multipleDistance')
  check(
    'intervalo manual: 25 m no KMZ, nas estatísticas e na sobreposição do painel',
    p.length > 0 &&
      p.every((x) => x === 25) &&
      /25\.0 m · manual/.test(await page.getByTestId('stats-interval').innerText()) &&
      /uma foto a cada 25 m \(\d+ % de sobreposição frontal\)/.test(sobre),
    `${p.length} grupos (${[...new Set(p)].join(',')}) · ${sobre}`,
  )
  // por tempo: os segundos escritos, sem passar por metros
  await (
    await usa(inv.group(/Disparo por/))
  )
    .getByRole('button', { name: /^(Tempo|Time)$/ })
    .click()
  await closeDrawer(page)
  const segundos = await usa(inv.id('interval-seconds'))
  await segundos.fill('2.3')
  await segundos.press('Tab')
  await page.waitForTimeout(600)
  await closeDrawer(page)
  ;[r] = await readRoutes(await exportKmz(page, join(OUT, 'intervalo-2_3s.kmz')))
  p = params(r.wpml, 'multipleTiming')
  check(
    'intervalo manual: 2,3 s no KMZ e nas estatísticas',
    p.length > 0 &&
      p.every((x) => x === 2.3) &&
      /2\.3 s · manual/.test(await page.getByTestId('stats-interval').innerText()),
    `${p.length} grupos (${[...new Set(p)].join(',')})`,
  )
  // rumo fixo a 270°: −90 no WPML, em smoothTransition, em todos os waypoints
  await (await usa(inv.id('heading-mode'))).getByRole('button', { name: /^(Fixo|Fixed)$/ }).click()
  const graus = await usa(inv.id('heading-deg'))
  await graus.fill('270')
  await graus.press('Tab')
  await page.waitForTimeout(600)
  await closeDrawer(page)
  ;[r] = await readRoutes(await exportKmz(page, join(OUT, 'rumo-fixo.kmz')))
  const rumos = r.wpml
    .split('<Placemark>')
    .slice(1)
    .map((pm) =>
      /<wpml:waypointHeadingMode>(\w+)<\/wpml:waypointHeadingMode>\s*<wpml:waypointHeadingAngle>([-\d.]+)</.exec(
        pm,
      ),
    )
  check(
    'rumo fixo: smoothTransition a −90° em todos os waypoints',
    rumos.length > 0 && rumos.every((m) => m && m[1] === 'smoothTransition' && m[2] === '-90'),
    `${rumos.length} waypoints; o primeiro ${rumos[0]?.[1]} ${rumos[0]?.[2]}`,
  )
  check('intervalo e rumo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
