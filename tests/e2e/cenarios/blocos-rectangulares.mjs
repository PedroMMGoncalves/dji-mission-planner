import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import JSZip from 'jszip'
import { planMissionFromProject } from '../../../src/mission/planFromProject.js'
import { normalizeProject } from '../../../src/mission/project.js'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, configure, openDrawer, undo } from '../apoio/painel.mjs'
import { BASE_A, comProjecto, savedProject } from '../apoio/projecto.mjs'

// Blocos rectangulares por bateria (#174): uma missão nova divide-se com eles;
// um projecto gravado com quadrados mantém-nos, com as células desligadas e as
// bases, até se carregar no botão, e o Ctrl+Z volta atrás.
scenario('blocos-rectangulares-bateria', async () => {
  const M300 = { drone: { aircraftId: 'M300RTK', payloadId: 'P1' } }
  const { page, errors } = await comProjecto({ area: fx.rect }, M300)
  const cartao = page.getByTestId('split-battery')
  const texto = async () => (await cartao.innerText()).replace(/\s+/g, ' ').trim()
  const espera = (re) =>
    page.waitForFunction(
      (r) => new RegExp(r).test(document.querySelector('[data-testid="split-battery"]')?.innerText),
      re,
      { timeout: 20000 },
    )
  const voos = () => page.getByTestId('block-row').count()
  await configure(page, { split: 'Bateria' })
  await espera('rectangulares')
  await page.waitForTimeout(900)
  const novos = await voos()
  const lados = /de (\d+)(?:–(\d+))? × (\d+)(?:–(\d+))? m/.exec(await texto())
  check(
    'blocos: uma missão nova divide-se em blocos rectangulares, com as medidas dentro do tecto',
    (await savedProject(page)).split.mosaic === 3 &&
      Boolean(lados) &&
      lados.slice(1).every((m) => m === undefined || Number(m) <= 1000) &&
      (await page.getByTestId('blocks-older').count()) === 0,
    await texto(),
  )
  // o motor sem interface (ferramentas, testes unitários) dá os mesmos blocos
  const semInterface = planMissionFromProject(normalizeProject(await savedProject(page)))
  const areas = await page
    .getByTestId('block-row')
    .evaluateAll((els) => els.map((e) => e.children[1].textContent.trim()))
  check(
    'blocos: a aplicação e o plano a partir do projecto dão a mesma divisão',
    semInterface.mosaic.shape === 'rect' &&
      areas.join() === semInterface.blocks.map((b) => `${b.areaHa.toFixed(1)} ha`).join(),
    `${areas.join(' ')} | ${semInterface.blocks.map((b) => b.areaHa.toFixed(1)).join(' ')}`,
  )
  await page.screenshot({ path: join(OUT, 'blocos-novos.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(OUT, 'blocos-novos-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })

  // o mesmo projecto, gravado antes dos blocos rectangulares
  await page.evaluate(
    ([base, k]) => {
      const p = JSON.parse(localStorage.getItem(k))
      p.split.mosaic = 2
      p.disabledTiles = [0, 1, 2, 3]
      p.bases = [base]
      p.blockBase = { 7: base.id, 8: base.id, 9: base.id, 10: base.id }
      localStorage.setItem(k, JSON.stringify(p))
    },
    [BASE_A, 'dji-mission-planner:project:v1'],
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await abrirNoPainel(page, 'divisao')
  await espera('quadrados')
  await page.waitForTimeout(1200)
  const antigos = await voos()
  const estado = async () => {
    const p = await savedProject(page)
    return JSON.stringify([p.split.mosaic, p.disabledTiles, p.blockBase])
  }
  const gravado = await estado()
  check(
    'blocos: um projecto gravado mantém os quadrados, as células desligadas e as bases, e di-lo',
    gravado ===
      JSON.stringify([2, [0, 1, 2, 3], { 7: 'imp-a', 8: 'imp-a', 9: 'imp-a', 10: 'imp-a' }]) &&
      /mantém os quadrados/.test(await page.getByTestId('blocks-older').innerText()),
    `${gravado}: ${antigos} voos`,
  )
  await page.screenshot({ path: join(OUT, 'blocos-antigos.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.getByTestId('blocks-update').scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(OUT, 'blocos-antigos-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })

  await page.getByTestId('blocks-update').click()
  await espera('rectangulares')
  await page.waitForTimeout(1200)
  const refeito = await savedProject(page)
  check(
    'blocos: refazer passa as células desligadas e as bases para os blocos novos',
    refeito.split.mosaic === 3 &&
      (await voos()) < novos &&
      refeito.blockBaseLayout.cells.length === 4 &&
      (await page.getByTestId('blocks-older').count()) === 0,
    await estado(),
  )
  await undo(page)
  await espera('quadrados')
  await page.waitForTimeout(1200)
  check(
    'blocos: o Ctrl+Z repõe os quadrados, as células desligadas e as bases',
    (await estado()) === gravado && (await page.getByTestId('blocks-older').isVisible()),
    await estado(),
  )

  // sem células desligadas, os blocos novos são menos, e saem no ZIP
  await page.getByTestId('blocks-update').click()
  await espera('rectangulares')
  await openDrawer(page, 'divisao')
  const paralelos = (await page.getByTestId('drawer-divisao').innerText()).includes(
    'Blocos paralelos às faixas',
  )
  await page.getByRole('button', { name: /^Reactivar todas$/ }).click()
  await closeDrawer(page)
  await page.waitForTimeout(1200)
  await abrirNoPainel(page, 'divisao')
  const depois = await voos()
  await exportReady(page)
  const zip = await JSZip.loadAsync(
    readFileSync(await exportKmz(page, join(OUT, 'blocos-rectangulares.zip'))),
  )
  const kmz = Object.keys(zip.files).filter((f) => f.endsWith('.kmz')).length
  check(
    'blocos: menos voos do que os quadrados, e um KMZ por bloco',
    paralelos && depois === novos && depois < antigos + 4 && kmz === depois,
    `${depois} voos (${kmz} KMZ) para ${antigos + 4} quadrados`,
  )
  check('blocos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
