import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { abrirNoPainel, closeDrawer, openDrawer } from '../apoio/painel.mjs'
import { comProjecto, gravarProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Folga por voo (#174, #228): com a base longe dos blocos, a divisão deixa sozinha
// a folga com que todos os voos cabem no tempo útil, e di-lo no cartão e numa nota
// do preflight, sem a gravar. Com a base longe de mais fica o aviso.
scenario('folga-por-voo', async () => {
  const geojson = join(OUT, 'folga-area.geojson')
  const cantos = [toLL(0, 0), toLL(3000, 0), toLL(3000, 2000), toLL(0, 2000)]
  writeFileSync(geojson, JSON.stringify({ type: 'Polygon', coordinates: [[...cantos, cantos[0]]] }))
  const base = (point) => [{ id: 'f-a', label: 'A', point, radiusM: 100 }]
  const { page, errors } = await comProjecto(
    { area: geojson, dem: false },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      battery: { usefulMin: 28 },
      split: { mode: 'battery', mosaic: 3, slackPct: 0 },
      params: { altitude: 80, speed: 8, angle: 90 },
      bases: base(toLL(1500, 1000)),
    },
  )
  const abrirDivisao = async () => {
    await abrirNoPainel(page, 'divisao')
    await page.getByTestId('block-row').first().waitFor({ state: 'attached', timeout: 20000 })
  }
  const voos = () => page.getByTestId('block-row').count()
  const linha = page.getByTestId('split-auto-slack')
  const doCodigo = (code) => page.getByTestId('preflight-list').locator(`[data-code="${code}"]`)

  await abrirDivisao()
  await linha.waitFor({ timeout: 20000 })
  const texto = await linha.innerText()
  const [, pct, n, antes] =
    /Folga aplicada: (\d+) % por voo \(automática\).* Voos na divisão: (\d+); com 0 %, (\d+)\./.exec(
      texto,
    ) ?? []
  check(
    'folga: o cartão diz a folga automática e os voos que dá',
    Number(pct) > 0 && Number(n) === (await voos()) && Number(n) > Number(antes),
    texto,
  )
  await page.getByTestId('preflight-pill').click()
  const nota = doCodigo('battery-slack-auto')
  await nota.waitFor({ state: 'attached', timeout: 20000 })
  check(
    'folga: é uma nota do preflight, sem aviso da bateria',
    (await nota.getAttribute('data-level')) === 'info' &&
      (await nota.innerText()).includes(`${pct} %`) &&
      (await doCodigo('battery-block-base').count()) === 0,
    await nota.innerText(),
  )
  await page.screenshot({ path: join(OUT, 'folga-nota.png') })
  await page.keyboard.press('Escape')
  await openDrawer(page, 'divisao')
  check(
    'folga: a do operador fica como estava, no campo e no projecto',
    (await page.getByTestId('slack-pct').inputValue()) === '0' &&
      (await savedProject(page)).split.slackPct === 0,
    await page.getByTestId('slack-pct').inputValue(),
  )
  await closeDrawer(page)

  // a 2,5 km da área nenhuma folga chega: os blocos pedidos e o aviso
  await gravarProjecto(page, { ...(await savedProject(page)), bases: base(toLL(-2500, 0)) })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await abrirDivisao()
  await page.getByTestId('preflight-pill').click()
  await doCodigo('battery-block-base').first().waitFor({ timeout: 20000 })
  check(
    'folga: com a base longe de mais ficam os blocos pedidos e o aviso',
    (await voos()) === Number(antes) && (await linha.count()) === 0 && (await nota.count()) === 0,
    `${await voos()} voos`,
  )
  check('folga: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
