import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { zipOrder } from '../apoio/ficheiros.mjs'
import { download, headerExport } from '../apoio/exportar.mjs'
import { clickMap, RECT_M } from '../apoio/mapa.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirListaDeVoos,
  abrirNoPainel,
  abrirNotas,
  configure,
  marcarBase,
  modo,
} from '../apoio/painel.mjs'
import { BASE_A, comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

const voosDaLista = async (page) => {
  await abrirListaDeVoos(page)
  const linhas = page.getByTestId('block-row')
  await linhas.first().waitFor({ state: 'visible', timeout: 20000 })
  return linhas.evaluateAll((els) => els.map((e) => e.dataset.flight))
}
const abrirLista = async (page) => {
  const lista = page.getByTestId('preflight-list')
  if ((await lista.count()) === 0) await page.getByTestId('preflight-pill').click()
  await lista.waitFor({ state: 'visible', timeout: 5000 })
  await abrirNotas(page)
  return lista
}

// #268: marca-se o ponto de calibração junto às linhas, e depois a base: o voo de
// calibração passa a ser um voo à parte, a descolar da base.
scenario('calibracao-da-base', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await modo(page, /^(Geofísica|Geophysics)$/)
  await configure(page, { tf: true })
  await exportReady(page)
  const lista = await abrirLista(page)
  await lista.locator('[data-code="mag-cal-unplaced"]').getByTestId('preflight-action').click()
  await clickMap(page, (RECT_M.x0 + RECT_M.x1) / 2, (RECT_M.y0 + RECT_M.y1) / 2)
  await abrirNoPainel(page, 'voo')
  check(
    'calibração da base: sem bases, não há de onde escolher',
    (await page.getByTestId('mag-cal-from-point').count()) === 0,
  )
  await abrirNoPainel(page, 'bases')
  await marcarBase(page).click()
  await clickMap(page, RECT_M.x0 + 60, RECT_M.y0 + 60)
  const voos = await voosDaLista(page)
  const primeira = page.getByTestId('block-row').first()
  check(
    'calibração da base: o primeiro voo da lista é só da figura, A-1, e os outros são da mesma base',
    voos.length > 1 &&
      voos.every((v, i) => v === `A-${i + 1}`) &&
      (await primeira.getByTestId('block-row-calibration').count()) === 1 &&
      (await page.getByTestId('block-row-calibration').count()) === 1,
    voos.join(', '),
  )
  await page.screenshot({ path: join(OUT, 'calibracao-da-base-lista.png') })
  await abrirNoPainel(page, 'voo')
  const onde = await page.getByTestId('mag-cal-takeoff').innerText()
  check('calibração da base: o cartão 3 diz de onde descola', /da base A/.test(onde), onde)
  check('calibração da base: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})

// a figura longe da base: o aviso propõe descolar do ponto, e o cartão 3 desfá-lo
const [magCalLon, magCalLat] = toLL(-300, -250)
scenario('calibracao-fora-do-alcance-da-base', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      params: {
        altitude: 50,
        manualSpacing: 100,
        angle: 0,
        magCalibration: true,
        magCalPlaced: true,
        magCalLon,
        magCalLat,
      },
      split: { mode: 'lines' },
      bases: [{ ...BASE_A, point: toLL(2000, 1500) }],
      terrainFollow: { enabled: true, tolerance: 5 },
    },
  )
  await exportReady(page)
  const antes = await voosDaLista(page)
  check(
    'fora do alcance: o voo de calibração é o primeiro da base',
    antes[0] === 'A-1' && antes.length > 1,
    antes.join(', '),
  )
  let lista = await abrirLista(page)
  const aviso = lista.locator('[data-code="mag-cal-base-vlos"]')
  await aviso.scrollIntoViewIfNeeded()
  const texto = await aviso.innerText()
  await page.screenshot({ path: join(OUT, 'calibracao-fora-do-alcance-pt.png') })
  check(
    'fora do alcance: o aviso diz a base e propõe descolar do ponto',
    /excede a distância VLOS: chega a \d+ m da base A/.test(texto) &&
      /Descolar do ponto de calibração/.test(texto),
    texto.replace(/\n/g, ' '),
  )
  await aviso
    .getByTestId('preflight-action')
    .filter({ hasText: 'Descolar do ponto de calibração' })
    .click()
  await page.waitForTimeout(1500)
  const depois = await voosDaLista(page)
  const gravado = await savedProject(page)
  check(
    'fora do alcance: com a acção, o voo é o CAL-1, os outros ficam, e a escolha grava-se',
    depois[0] === 'CAL-1' &&
      depois.length === antes.length &&
      depois.slice(1).join() === antes.slice(1).join() &&
      gravado.params.magCalFromPoint === true,
    depois.join(', '),
  )
  lista = await abrirLista(page)
  check(
    'fora do alcance: o aviso sai, e a nota manda descolar do ponto',
    (await lista.locator('[data-code="mag-cal-base-vlos"]').count()) === 0 &&
      (await lista.locator('[data-code="mag-cal-stand"]').count()) === 1,
  )
  await page.keyboard.press('Escape')

  // desfaz-se no cartão 3
  await abrirNoPainel(page, 'voo')
  const interruptor = page.getByTestId('mag-cal-from-point')
  await interruptor.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'calibracao-interruptor-pt.png') })
  check('fora do alcance: o interruptor do cartão 3 está ligado', await interruptor.isChecked())
  await interruptor.uncheck()
  const outraVez = await voosDaLista(page)
  check(
    'fora do alcance: desligado, volta a descolar da base',
    outraVez.join() === antes.join(),
    outraVez.join(', '),
  )
  const zip = join(OUT, 'calibracao-da-base.zip')
  await download(page, headerExport(page), zip)
  const nomes = await zipOrder(zip)
  check(
    'fora do alcance: o ficheiro da figura vai na pasta da base',
    nomes.filter((x) => /^base-A\/.*_A-0*1-cal\.kmz$/.test(x)).length === 1 &&
      !nomes.some((x) => x.startsWith('calibracao/')),
    nomes.join(', '),
  )
  check('fora do alcance: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
