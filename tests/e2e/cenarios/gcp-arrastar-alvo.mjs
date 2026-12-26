import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { label, openDrawer } from '../apoio/painel.mjs'

// Os alvos GCP arrastam-se no mapa e o ponto fica no projecto, pelo id do
// alvo; «Repor posições» devolve-os à heurística
scenario('gcp-arrastar-alvo', async () => {
  const { page } = await openMission({ area: fx.rect })
  await openDrawer(page, 'extras')
  await label(page, /Planear posições de GCPs|Plan GCP positions/).check()
  const marker = page.locator('.gcp-marker').first()
  await marker.waitFor({ state: 'visible', timeout: 10000 })
  const n0 = await page.locator('.gcp-marker').count()
  const box = await marker.boundingBox()
  const x0 = box.x + box.width / 2
  const y0 = box.y + box.height / 2
  await page.mouse.move(x0, y0)
  await page.mouse.down()
  await page.mouse.move(x0 + 40, y0, { steps: 6 })
  await page.mouse.move(x0 + 80, y0, { steps: 6 })
  await page.mouse.up()
  await page.waitForTimeout(1200) // autosave com debounce de 500 ms
  const manual = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('dji-mission-planner:project:v1') ?? 'null')?.gcpConfig
        ?.manual ?? {},
  )
  const ids = Object.keys(manual)
  check(
    'gcp: o alvo arrastado fica no projecto, pelo seu id',
    ids.length === 1 && /^GCP-\d+$/.test(ids[0]) && Array.isArray(manual[ids[0]]),
    JSON.stringify(manual),
  )
  const moved = page.locator('.gcp-marker.gcp-manual')
  const box2 = await moved.first().boundingBox()
  check(
    'gcp: o marcador movido fica assinalado, a Este de onde estava, e os alvos continuam todos',
    (await moved.count()) === 1 &&
      (await page.locator('.gcp-marker').count()) === n0 &&
      box2 != null &&
      box2.x > box.x + 50,
    `${await moved.count()} movidos, ${await page.locator('.gcp-marker').count()}/${n0} alvos, x ${box?.x?.toFixed(0)} → ${box2?.x?.toFixed(0)}`,
  )
  await page
    .getByTestId('gcp-manual')
    .getByRole('button', { name: /Repor posições|Reset positions/ })
    .click()
  await page.waitForTimeout(300)
  check(
    'gcp: «Repor posições» devolve o alvo à heurística',
    (await moved.count()) === 0 && (await page.getByTestId('gcp-manual').count()) === 0,
    `${await moved.count()} movidos`,
  )
  await page.close()
  return { page }
})
