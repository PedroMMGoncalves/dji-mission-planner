import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { flightOfFile } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'
import { readRoutes } from '../kmz.mjs'

// O mesmo número em todo o lado: o tempo total, a distância de cada voo, a impressão do
// ficheiro e a área, no ecrã, no relatório e no que se exporta.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]

scenario('numeros-que-batem', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: caixa(0, 0, 900, 600),
      areaOrigin: 'draw',
      drone: { aircraftId: 'M300RTK', payloadId: 'R3' },
      params: { altitude: 40, manualSpacing: 50, angle: 0, magCalibration: false },
      split: { mode: 'lines' },
      bases: [{ id: 'a', label: 'A', point: toLL(450, -60), radiusM: null }],
      terrainFollow: { enabled: true, tolerance: 2 },
    },
  )
  await exportReady(page)
  await page.waitForTimeout(800)

  const metrica = async (id) =>
    (await page.getByTestId(id).locator('[data-tone]').innerText()).trim()
  const total = /\d+ h \d\d min|\d+ min( \d+ s)?|\d+ s/.exec(await metrica('stats-total'))?.[0]

  await page.getByTestId('day-open').click()
  const dia = page.getByTestId('day-panel')
  const noDia = await dia.getByTestId('day-total-line').innerText()
  await page.keyboard.press('Escape')
  await dia.waitFor({ state: 'detached', timeout: 5000 })

  await abrirNoPainel(page, 'missao')
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.getByRole('button', { name: /Guardar projecto/ }).click(),
  ])
  const ficheiro = join(OUT, 'numeros-que-batem.json')
  await dl.saveAs(ficheiro)
  const impressao = createHash('sha256').update(readFileSync(ficheiro)).digest('hex')

  const rotas = await readRoutes(await exportKmz(page, join(OUT, 'numeros-que-batem.zip')))
  const noKmz = new Map(
    rotas.map((r) => [
      flightOfFile(r.name),
      Number(/<wpml:distance>([\d.]+)</.exec(r.wpml)?.[1] ?? NaN),
    ]),
  )

  await page.getByRole('button', { name: /^Relatório$/ }).click()
  await page.getByTestId('report-total-time').waitFor({ timeout: 10000 })
  await page.waitForTimeout(800)
  const noRelatorio = (await page.getByTestId('report-total-time').innerText()).trim()
  check(
    'números: o tempo total é o mesmo nas métricas, na operação do dia e no relatório',
    Boolean(total) && noDia.includes(total) && noRelatorio === total,
    `${total} · ${noDia} · ${noRelatorio}`,
  )
  const linhas = await page
    .getByTestId('report-block-row')
    .evaluateAll((els) =>
      els.map((e) => [e.dataset.flight, Number(/([\d.]+) km/.exec(e.innerText)?.[1])]),
    )
  check(
    'números: a distância de cada voo no relatório é a que o ficheiro dele declara',
    linhas.length > 1 &&
      linhas.every(([voo, km]) => Math.abs(noKmz.get(voo) / 1000 - km) <= 0.0051),
    linhas.map(([v, km]) => `${v}: ${km} km, KMZ ${noKmz.get(v)} m`).join(' · '),
  )
  const texto = (await page.locator('.rep-root').innerText()).replace(/\s+/g, ' ')
  check(
    'números: a impressão no relatório é a do ficheiro de projecto que se descarrega',
    texto.includes(impressao),
    impressao,
  )
  check('números: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

scenario('area-com-margem', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: caixa(0, 0, 900, 600),
      areaOrigin: 'draw',
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      params: { altitude: 100, angle: 90, bufferPct: 10 },
      split: { mode: 'tiles', tileSize: 300 },
    },
  )
  await exportReady(page)
  const metrica = async (id) =>
    (await page.getByTestId(id).locator('[data-tone]').innerText()).trim()
  const area = [await metrica('stats-area'), await metrica('stats-area-margin')]
  // 15 m à volta de 900 × 600 m; a soma dos seis quadrados com margem seria de 65 ha
  check(
    'margem: as métricas dão a área desenhada e a que se cobre, sem contar duas vezes',
    /^54\.\d\d ha$/.test(area[0]) && parseFloat(area[1]) > 58 && parseFloat(area[1]) < 59.5,
    area.join(' · '),
  )
  await page.screenshot({ path: join(OUT, 'area-com-margem.png') })
  await page.getByRole('button', { name: /^Relatório$/ }).click()
  await page.locator('.rep-root').waitFor({ timeout: 10000 })
  await page.waitForTimeout(800)
  const texto = (await page.locator('.rep-root').innerText()).replace(/\s+/g, ' ')
  check(
    'margem: o relatório dá as duas, com o nome de cada uma',
    texto.includes(`Área desenhada ${area[0]}`) &&
      texto.includes(`Área com margem ${area[1]}`) &&
      texto.includes(`${area[0]} · ${area[1]} com margem`),
    texto.match(/Área[^·]{0,40}/g)?.join(' | '),
  )
  check('margem: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
