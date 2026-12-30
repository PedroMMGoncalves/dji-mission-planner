import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download } from '../apoio/exportar.mjs'
import { RECT_M } from '../apoio/mapa.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNotas, closeDrawer, openDrawer } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

const BASES = [
  [500, 500],
  [1500, 500],
  [2300, 1400],
].map((p, i) => ({ id: `b${i}`, label: 'ABC'[i], point: toLL(...p), radiusM: null }))
const projecto = (mais = {}) => ({
  drone: { aircraftId: 'M400', payloadId: 'R3' },
  params: {
    ...{ altitude: 50, manualSpacing: 50, angle: 0, magCalibration: false },
    ...{ magReciprocal: true, magControlEvery: 5, magOverlapLines: 2 },
  },
  // os quadrados com que fica um projecto anterior com voos feitos (`keptCells`): em
  // «Bateria», o magnetómetro passou a dividir como «Blocos» (bateria-ligada.mjs)
  split: { mode: 'battery', keptCells: true },
  bases: BASES,
  terrainFollow: { enabled: true, tolerance: 5 },
  ...mais,
})
const lista = async (page) => {
  await page.getByTestId('preflight-pill').click()
  const l = page.getByTestId('preflight-list')
  await l.waitFor({ state: 'visible', timeout: 5000 })
  await abrirNotas(page)
  return l
}
/** O campo e a razão à vista, como na captura. */
const fotografar = async (page, nome) => {
  await page.getByTestId('mag-overlap-unused').scrollIntoViewIfNeeded()
  await page.getByTestId('drawer-voo').screenshot({ path: join(OUT, nome) })
}

// Nos quadrados as linhas nos dois sentidos vão num voo do levantamento, e a sobreposição
// entre voos, que ali não entra, diz porquê e propõe a divisão que os liga.
scenario('magnetometro-em-celulas', async () => {
  const { page, errors } = await comProjecto({ area: fx.rect, dem: false }, projecto())
  await exportReady(page)
  let l = await lista(page)
  const nota = await l.locator('[data-code="mag-reciprocal-flight"]').innerText()
  const voo = /([A-C]-\d+)/.exec(nota)?.[1]
  const ligar = l.locator('[data-code="mag-flights-unlinked-kept"]')
  check(
    'magnetómetro em células: o preflight diz o voo das linhas nos dois sentidos',
    Boolean(voo) && (await l.locator('[data-code="mag-reciprocal-missing"]').count()) === 0,
    nota,
  )
  check(
    'magnetómetro em células: os voos por ligar propõem «Dividir de novo»',
    /^Dividir de novo$/.test(await ligar.getByTestId('preflight-action').innerText()),
    await ligar.innerText(),
  )
  await page.screenshot({ path: join(OUT, 'magnetometro-em-celulas-preflight.png') })
  await page.keyboard.press('Escape')

  await openDrawer(page, 'voo')
  const [, f] = await download(
    page,
    page.getByTestId('mag-line-table'),
    join(OUT, 'magnetometro-em-celulas.csv'),
  )
  const linhas = readFileSync(f, 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((x) => x.split(','))
  const back = linhas.filter((x) => x[2] === 'reciprocal')
  const doVoo = linhas.filter((x) => x[3] === voo)
  check(
    'magnetómetro em células: na tabela, as duas estão à cabeça desse voo, com as originais',
    back.length === 2 &&
      back.every((x, i) => x === doVoo[i]) &&
      back.every((x) => doVoo.some((y) => y[2] === 'line' && y[1] === x[1])),
    `${voo}: ${doVoo.map((x) => `${x[2]} ${x[1]}`).join(', ')}`,
  )

  const campo = page.getByTestId('mag-overlap-lines')
  const razao = page.getByTestId('mag-overlap-unused')
  check(
    'magnetómetro em células: a sobreposição está desactivada, com a razão à vista e o valor guardado',
    (await campo.isDisabled()) &&
      (await campo.inputValue()) === '2' &&
      (await razao.isVisible()) &&
      (await campo.getAttribute('aria-describedby'))?.includes('mag-overlap-unused'),
    await razao.innerText(),
  )
  await fotografar(page, 'magnetometro-em-celulas-sobreposicao.png')
  await page.getByTestId('mag-overlap-battery').click()
  await razao.waitFor({ state: 'detached', timeout: 10000 })
  await closeDrawer(page)
  await exportReady(page)
  const p = await savedProject(page)
  check(
    'magnetómetro em células: o botão volta a dividir em «Bateria», e o campo volta com o valor',
    p.split.mode === 'battery' && !p.split.keptCells && p.params.magOverlapLines === 2,
    `${p.split.mode}, ${p.params.magOverlapLines}`,
  )
  l = await lista(page)
  check(
    'magnetómetro em células: divididos de novo, os voos ficam ligados',
    (await l.locator('[data-code^="mag-flights-unlinked"]').count()) === 0,
  )
  check('magnetómetro em células: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})

// Com uma grelha importada «Bateria» também não resolve: a razão, sem botão.
scenario('magnetometro-em-grelha', async () => {
  const { x0, y0 } = RECT_M
  const lado = 700
  const cells = [0, 1, 2].map((i) =>
    [
      [0, 0],
      [lado, 0],
      [lado, lado],
      [0, lado],
    ].map(([x, y]) => toLL(x0 + i * lado + x, y0 + y)),
  )
  const ring = [
    [0, 0],
    [3 * lado, 0],
    [3 * lado, lado],
    [0, lado],
  ].map(([x, y]) => toLL(x0 + x, y0 + y))
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    projecto({ ring, cells, split: { mode: 'none' } }),
  )
  await exportReady(page)
  await openDrawer(page, 'voo')
  const razao = page.getByTestId('mag-overlap-unused')
  check(
    'magnetómetro em grelha importada: a razão, sem botão para «Bateria»',
    (await page.getByTestId('mag-overlap-lines').isDisabled()) &&
      /grelha importada/.test(await razao.innerText()) &&
      (await page.getByTestId('mag-overlap-battery').count()) === 0,
    await razao.innerText(),
  )
  await fotografar(page, 'magnetometro-em-grelha-sobreposicao.png')
  await closeDrawer(page)
  const l = await lista(page)
  check(
    'magnetómetro em grelha importada: os voos por ligar e o das linhas nos dois sentidos',
    (await l.locator('[data-code="mag-flights-unlinked-grid"]').count()) === 1 &&
      (await l.locator('[data-code="mag-reciprocal-flight"]').count()) === 1,
  )
  check('magnetómetro em grelha importada: sem erros', errors.length === 0, errors.join(' | '))
  await page.close()
})
