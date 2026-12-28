import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { abrirNoPainel, naBarra, undo } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// O número de uma zona é dela: desenhar outra dentro da área, importar ou apagar não
// muda os das que lá estão, no mapa e no cartão; um projecto antigo abre com os de sempre.

const rect = (x, y, l, h) => [toLL(x, y), toLL(x + l, y), toLL(x + l, y + h), toLL(x, y + h)]

scenario('numeros-das-zonas', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      holes: [rect(700, 300, 60, 60), rect(1000, 300, 60, 60)],
      split: { mode: 'none', noFlyZones: [1], outsideZones: [rect(900, 0, 60, 60)] },
    },
  )
  /** Onde está cada etiqueta do mapa (o centro, em px). */
  const noMapa = () =>
    page.locator('[data-zone-id]').evaluateAll((els) =>
      Object.fromEntries(
        els.map((el) => {
          const b = el.getBoundingClientRect()
          return [el.textContent, [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]]
        }),
      ),
    )
  const nomes = async () =>
    Object.keys(await noMapa())
      .sort()
      .join()
  const mesmas = (antes, agora) =>
    Object.entries(antes).every(
      ([k, [x, y]]) => agora[k] && Math.hypot(agora[k][0] - x, agora[k][1] - y) < 4,
    )
  await abrirNoPainel(page, 'area')
  const cartao = async () =>
    (
      await page
        .getByTestId('exclusion-zones')
        .locator('[data-testid^="zone-kind-"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')))
    ).join()
  const antes = await noMapa()
  check(
    'números: um projecto antigo abre com os da ordem, no mapa e no cartão',
    Object.keys(antes).sort().join() === 'Z1,Z2,Z3' &&
      (await cartao()) === 'zone-kind-1,zone-kind-2,zone-kind-3',
    `${Object.keys(antes)} ${await cartao()}`,
  )

  await naBarra(page)
    .getByRole('button', { name: /^Desenhar zona$/ })
    .click()
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Círculo', exact: true }).click()
  await page.getByTestId('zone-drawing').locator('input[type=number]').fill('30')
  await clickMap(page, 850, 420)
  await page.getByTestId('zone-drawing').locator('input[type=number]').press('Enter')
  await page.waitForTimeout(400)
  const depois = await noMapa()
  check(
    'números: uma zona nova dentro é a Z4, e a de fora continua a Z3, no mesmo sítio',
    Object.keys(depois).sort().join() === 'Z1,Z2,Z3,Z4' && mesmas(antes, depois),
    JSON.stringify([antes, depois]),
  )
  check(
    'números: a nota e o cartão dizem os mesmos',
    /^Z4/.test((await page.getByTestId('zone-note').innerText()).trim()) &&
      (await cartao()) === 'zone-kind-1,zone-kind-2,zone-kind-3,zone-kind-4',
    await cartao(),
  )

  await page.getByTestId('zone-delete-1').click()
  await page.waitForTimeout(300)
  check('números: apagada a Z1, as outras ficam como estavam', (await nomes()) === 'Z2,Z3,Z4')
  const kml = join(mkdtempSync(join(tmpdir(), 'dmp-zonas-')), 'casa.geojson')
  writeFileSync(
    kml,
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [[...rect(1150, 420, 40, 40), toLL(1150, 420)]],
          },
        },
      ],
    }),
  )
  await page.getByTestId('zone-import-file').setInputFiles(kml)
  await page.getByTestId('zone-import').getByRole('button', { name: 'Acrescentar zonas' }).click()
  await page.waitForTimeout(500)
  const importada = await nomes()
  check('números: a importada é a Z5, e nenhuma muda', importada === 'Z2,Z3,Z4,Z5', importada)
  await undo(page)
  await undo(page)
  check(
    'números: o Ctrl+Z traz a Z1 de volta, com o número dela',
    (await nomes()) === 'Z1,Z2,Z3,Z4',
  )
  check('números: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
