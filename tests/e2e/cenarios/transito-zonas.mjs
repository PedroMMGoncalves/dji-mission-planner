import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz, headerExport } from '../apoio/exportar.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { bodyText, exportReady } from '../apoio/pagina.mjs'
import { naBarra } from '../apoio/painel.mjs'
import { BASE_A, comProjecto, gravarProjecto, savedProject } from '../apoio/projecto.mjs'
import { distanciaAZona, voosDoKmz } from '../apoio/zonas.mjs'
import { toLL, toM } from '../fixtures.mjs'

// O trânsito à volta de uma zona «não sobrevoar» (#279): um círculo desenhado
// entre a base e um voo, e o que cada KMZ voa da base ao fim e de volta.

const BASE = toM(...BASE_A.point)

scenario('transito-contorna-zona', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      terrainFollow: { enabled: true },
      split: { mode: 'battery' },
      bases: [BASE_A],
    },
  )
  await zonesReady(page)
  await exportReady(page)
  const antes = await voosDoKmz(await exportKmz(page, join(OUT, 'transito-sem-zona.zip')))
  // a meio do caminho da base ao voo que começa mais longe dela
  const longe = (p) => Math.hypot(p[0] - BASE[0], p[1] - BASE[1])
  const [x, y] = antes
    .map((r) => r[0])
    .sort((a, b) => longe(b) - longe(a))[0]
    .map((v, i) => (v + BASE[i]) / 2)
  const mapa = page.locator('[data-transit-detours]').first()
  const semDesvio = await mapa.getAttribute('data-transit-detours')
  await naBarra(page)
    .getByRole('button', { name: /^(Desenhar zona|Draw zone)$/ })
    .click()
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Círculo', exact: true }).click()
  await clickMap(page, x, y)
  await clickMap(page, x + 60, y)
  await page.waitForTimeout(1500)
  const { holes, split } = await savedProject(page)
  const zona = holes[0].map((p) => toM(...p))
  const margem = split.noFlyMarginM
  check(
    'trânsito: sem a zona, um voo passava-lhe por cima entre a base e a rota',
    Math.min(...antes.map((r) => distanciaAZona([BASE, ...r, BASE], zona))) < 0 &&
      semDesvio === '0',
  )
  await zonesReady(page)
  await exportReady(page)
  const depois = await voosDoKmz(await exportKmz(page, join(OUT, 'transito-com-zona.zip')))
  const perto = Math.min(...depois.map((r) => distanciaAZona([BASE, ...r, BASE], zona)))
  check(
    'trânsito: nos KMZ, da base à base, nenhum voo passa a menos da distância pedida da zona',
    split.noFlyZones.length === 1 && margem > 0 && perto >= margem - 0.05,
    `${perto.toFixed(2)} m, pedidos ${margem} m, ${depois.length} voos`,
  )
  const desvios = Number(await mapa.getAttribute('data-transit-detours'))
  check('trânsito: o mapa desenha os contornos', desvios > 0, `${desvios} voos`)

  // a base passa para dentro da zona: não há contorno, e nada se exporta
  const p = await savedProject(page)
  await gravarProjecto(page, { ...p, bases: [{ ...p.bases[0], point: toLL(x, y) }] })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await zonesReady(page)
  await page.waitForTimeout(1000)
  await page.getByTestId('preflight-pill').click()
  const texto = await bodyText(page)
  check(
    'trânsito: com a base dentro da zona a exportação fica bloqueada, e diz a base e o que fazer',
    (await headerExport(page).isDisabled()) && /[Bb]ase A\b[^\n]*zona[^\n]*sobrevoar/.test(texto),
    texto.match(/[^\n]*sobrevoar[^\n]*/g)?.join(' | '),
  )
  check('trânsito: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
