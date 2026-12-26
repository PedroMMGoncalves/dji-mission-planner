import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { abrirNoPainel, closeDrawer, openDrawer, undo } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Folga por voo (#174): uma base longe dos blocos faz voos passarem do tempo
// útil; o botão do aviso refaz os blocos e dá os voos que dizia.
scenario('folga-por-voo', async () => {
  const geojson = join(OUT, 'folga-area.geojson')
  const cantos = [toLL(0, 0), toLL(3000, 0), toLL(3000, 2000), toLL(0, 2000)]
  writeFileSync(geojson, JSON.stringify({ type: 'Polygon', coordinates: [[...cantos, cantos[0]]] }))
  const { page, errors } = await comProjecto(
    { area: geojson, dem: false },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      battery: { usefulMin: 28 },
      split: { mode: 'battery', mosaic: 3, slackPct: 0 },
      params: { altitude: 80, speed: 8, angle: 90 },
      bases: [{ id: 'f-a', label: 'A', point: toLL(1500, 1000), radiusM: 100 }],
    },
  )
  await abrirNoPainel(page, 'divisao')
  await page.getByTestId('block-row').first().waitFor({ state: 'attached', timeout: 20000 })
  const voos = () => page.getByTestId('block-row').count()
  await page.getByTestId('preflight-pill').click()
  const aviso = page.getByTestId('preflight-list').locator('[data-code="battery-block-base"]')
  await aviso.first().waitFor({ timeout: 20000 })
  const botao = aviso.first().getByTestId('preflight-action')
  const rotulo = await botao.innerText()
  const [, pct, n, agora] =
    /com (\d+) % de folga por voo \((\d+) voos, agora (\d+)\)/.exec(rotulo) ?? []
  const antes = await voos()
  check(
    'folga: o aviso da bateria propõe a folga e os voos que custa',
    Number(agora) === antes,
    rotulo,
  )
  await page.screenshot({ path: join(OUT, 'folga-aviso.png') })
  await botao.click()
  await page.waitForTimeout(1500)
  check(
    'folga: refazer dá os voos anunciados e tira o aviso',
    (await voos()) === Number(n) && (await aviso.count()) === 0,
    `${antes} → ${await voos()} voos, ${await aviso.count()} avisos`,
  )
  check(
    'folga: grava-se no projecto',
    (await savedProject(page)).split.slackPct === Number(pct),
    `${(await savedProject(page)).split.slackPct}`,
  )
  await page.keyboard.press('Escape')
  await openDrawer(page, 'divisao')
  check(
    'folga: o campo em «Mais opções» mostra o mesmo valor',
    (await page.getByTestId('slack-pct').inputValue()) === pct,
    await page.getByTestId('slack-pct').inputValue(),
  )
  await page.screenshot({ path: join(OUT, 'folga-campo.png') })
  await closeDrawer(page)
  await undo(page)
  await page.waitForTimeout(1200)
  check('folga: o Ctrl+Z repõe os blocos', (await voos()) === antes, `${await voos()}`)
  check('folga: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
