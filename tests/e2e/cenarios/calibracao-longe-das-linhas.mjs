import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { zipOrder } from '../apoio/ficheiros.mjs'
import { download, headerExport } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, abrirNotas } from '../apoio/painel.mjs'
import { BASE_A, comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// #229: por «Linhas», o ponto de calibração longe das linhas dá um voo só com a
// figura; com a base marcada, por escolha, a descolar do ponto (#268). A lista marca-o, o preflight diz de onde descolar, e o voo não é da base:
// tem o seu lugar no dia, a sua ficha e a sua pasta no ZIP.
const [magCalLon, magCalLat] = toLL(-300, -250)
scenario('calibracao-longe-das-linhas', async () => {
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
        magCalFromPoint: true,
      },
      split: { mode: 'lines' },
      bases: [BASE_A],
      terrainFollow: { enabled: true, tolerance: 5 },
    },
  )
  await exportReady(page)
  await abrirNoPainel(page, 'divisao')
  const linhas = page.getByTestId('block-row')
  const marca = page.getByTestId('block-row-calibration')
  await marca.waitFor({ state: 'visible', timeout: 20000 })
  const voos = await linhas.evaluateAll((els) => els.map((e) => e.dataset.flight))
  check(
    'calibração longe: o primeiro voo da lista é CAL-1, com a marca «calibração», e os outros da base',
    (await marca.count()) === 1 &&
      (await marca.innerText()) === 'calibração' &&
      (await linhas.first().getByTestId('block-row-calibration').count()) === 1 &&
      voos[0] === 'CAL-1' &&
      voos.length > 1 &&
      voos.slice(1).every((v, i) => v === `A-${i + 2}`),
    voos.join(', '),
  )
  // a nota no ecrã, nas duas línguas
  const nota = async (re, ficheiro) => {
    await page.getByTestId('preflight-pill').click()
    const lista = page.getByTestId('preflight-list')
    await lista.waitFor({ state: 'visible', timeout: 5000 })
    await abrirNotas(page)
    const codigos = await lista
      .locator('[data-code]')
      .evaluateAll((es) => es.map((e) => e.dataset.code))
    const item = lista.locator('[data-code="mag-cal-stand"]')
    await item.scrollIntoViewIfNeeded()
    const texto = await item.innerText()
    await page.screenshot({ path: join(OUT, ficheiro) })
    check(
      `calibração longe: a nota diz de onde descolar (${ficheiro})`,
      re.test(texto) &&
        !codigos.some((c) => /^(mag-cal-vlos|mag-cal-no-terrain|block-no-base)$/.test(c)),
      texto,
    )
    await page.keyboard.press('Escape')
  }
  await nota(
    /descole do ponto de calibração e permaneça aí durante o voo\. A figura tem 160 m/,
    'nota-pt.png',
  )

  // a operação do dia: o primeiro voo, do ponto de calibração
  await page.getByTestId('day-open').click()
  const seguinte = page.getByTestId('day-next')
  await seguinte.waitFor({ timeout: 5000 })
  check(
    'calibração longe: na operação do dia é o voo a seguir, do ponto de calibração',
    /Ponto de calibração · voo CAL-1/.test(await seguinte.innerText()) &&
      /Descolar no ponto marcado/.test(await seguinte.innerText()) &&
      (await page.getByTestId('day-row').count()) === voos.length,
    (await seguinte.innerText()).replace(/\n/g, ' '),
  )
  await page.screenshot({ path: join(OUT, 'dia-pt.png') })
  await page.keyboard.press('Escape')

  // a ficha do ponto de calibração, a primeira, e a folha A4 dela
  await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
  const cartoes = page.getByTestId('base-sheet-card')
  await cartoes.first().waitFor({ timeout: 10000 })
  const nCartoes = await cartoes.count()
  const cartao = await cartoes.first().innerText()
  await page.screenshot({ path: join(OUT, 'checklist-pt.png') })
  await cartoes.first().click()
  const folha = page.getByTestId('sheet-view').getByTestId('base-sheet')
  await folha.waitFor({ timeout: 5000 })
  const texto = await folha.innerText()
  await folha.screenshot({ path: join(OUT, 'ficha-pt.png') })
  check(
    'calibração longe: há uma ficha do ponto de calibração e uma da base, sem «Base CAL»',
    nCartoes === 2 &&
      /Ponto de calibração/.test(cartao) &&
      /Descolar no ponto marcado/.test(texto) &&
      /CAL-1/.test(texto) &&
      !/base CAL|desta base|vista da base/i.test(cartao + texto),
    cartao.replace(/\n/g, ' '),
  )
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /Voltar ao planeador|Back to planner/ }).click()
  await page.getByRole('button', { name: /^(Relatório|Report)$/ }).click()
  const noRelatorio = page.getByTestId('report-base').first()
  await noRelatorio.waitFor({ timeout: 10000 })
  await noRelatorio.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'relatorio-pt.png') })
  check(
    'calibração longe: o relatório dá-lhe o ponto de calibração, e não uma base',
    /Ponto de calibração/.test(await noRelatorio.innerText()),
    (await noRelatorio.innerText()).replace(/\n/g, ' '),
  )
  await page.keyboard.press('Escape')

  const zip = join(OUT, 'calibracao-por-base.zip')
  await download(page, headerExport(page), zip)
  const nomes = await zipOrder(zip)
  check(
    'calibração longe: o ZIP por base leva-o na pasta calibracao, e os outros em base-A',
    nomes.filter((x) => /^calibracao\/.*_CAL-0?1-cal\.kmz$/.test(x)).length === 1 &&
      nomes.filter((x) => /^base-A\/.*_A-\d+\.kmz$/.test(x)).length === voos.length - 1,
    nomes.join(', '),
  )

  await page.evaluate(() => localStorage.setItem('dji-mission-planner:lang', 'en'))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await exportReady(page)
  await nota(
    /take off from the calibration point and stay there during the flight\. The figure has a radius of 160 m/,
    'nota-en.png',
  )
  check('calibração longe: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
