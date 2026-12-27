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
import { toLL, toM } from '../fixtures.mjs'
import { readRoutes } from '../kmz.mjs'

// O trânsito à volta de uma zona «não sobrevoar» (#279): um círculo desenhado
// entre a base e um voo, e o que cada KMZ voa da base ao fim e de volta.

const BASE = toM(...BASE_A.point)

/** Os waypoints de cada KMZ, em metros. */
const voos = async (file) =>
  (await readRoutes(file)).map(({ wpml }) =>
    [...wpml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) => toM(+m[1], +m[2])),
  )

/** A menor distância do voo inteiro (base, rota, base) à zona; negativa lá dentro. */
function distancia(rota, zona) {
  const pts = [BASE, ...rota, BASE]
  let min = Infinity
  for (let k = 0; k + 1 < pts.length; k++) {
    const [a, b] = [pts[k], pts[k + 1]]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
    for (let j = 0; j <= n; j++) {
      const [x, y] = [0, 1].map((e) => a[e] + ((b[e] - a[e]) * j) / n)
      let dentro = false
      let d = Infinity
      zona.forEach(([x0, y0], i) => {
        const [x1, y1] = zona[(i + 1) % zona.length]
        const [dx, dy] = [x1 - x0, y1 - y0]
        const t = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)
        const c = Math.min(1, Math.max(0, t))
        d = Math.min(d, Math.hypot(x - x0 - c * dx, y - y0 - c * dy))
        if (y0 > y !== y1 > y && x < x0 + ((y - y0) * dx) / dy) dentro = !dentro
      })
      min = Math.min(min, dentro ? -d : d)
    }
  }
  return min
}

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
  const antes = await voos(await exportKmz(page, join(OUT, 'transito-sem-zona.zip')))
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
    Math.min(...antes.map((r) => distancia(r, zona))) < 0 && semDesvio === '0',
  )
  await zonesReady(page)
  await exportReady(page)
  const depois = await voos(await exportKmz(page, join(OUT, 'transito-com-zona.zip')))
  const perto = Math.min(...depois.map((r) => distancia(r, zona)))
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
