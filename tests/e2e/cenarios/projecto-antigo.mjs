import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { baseRows } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { bodyText, openMission } from '../apoio/pagina.mjs'
import { openDrawer } from '../apoio/painel.mjs'
import { projectFile } from '../apoio/projecto.mjs'
import { rectRing, toLL } from '../fixtures.mjs'

// Projecto gravado antes das bases múltiplas e do mosaico novo: a base única
// abre como base A, o mosaico manual mantém a orientação guardada e as
// células desactivadas na grelha antiga passam para as células novas que
// ficam (pelo menos meio) dentro delas.
scenario('projecto-antigo-mosaico-e-base', async () => {
  const { page, errors } = await openMission({})
  const file = join(OUT, 'projecto-antigo.json')
  writeFileSync(
    file,
    JSON.stringify({
      version: 2,
      missionName: 'antigo',
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      params: { altitude: 100, speed: 10, frontOverlap: 80, sideOverlap: 70, angle: 90 },
      split: { mode: 'tiles', tileSize: 500, tileOrientation: 0, reservePct: 30, maxSide: 500 },
      ring: rectRing.slice(0, -1),
      areaOrigin: 'draw',
      basePoint: toLL(100, 100),
      disabledTiles: [0, 1],
    }),
  )
  await page
    .locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
    .waitFor({ state: 'attached', timeout: 20000 })
  await projectFile(page).setInputFiles(file)
  await page.waitForTimeout(1500)
  const rows = await baseRows(page)
  check(
    'antigo: a base única abre como base A',
    rows.length === 1 && rows[0].label === 'A',
    rows.map((r) => r.label).join(','),
  )
  check(
    'antigo: o mosaico manual mantém a orientação guardada (não segue as faixas)',
    (await page.getByTestId('tile-orientation-auto').isChecked()) === false,
  )
  // as contagens das células estão na gaveta do cartão «Divisão em voos»
  await openDrawer(page, 'divisao')
  const m = /(\d+) células geradas, (\d+) activas/.exec(await bodyText(page))
  const total = Number(m?.[1])
  const active = Number(m?.[2])
  check(
    'antigo: as duas células desactivadas passam para o mosaico novo',
    m && total - active === 2,
    m ? `${active} activas de ${total}` : 'sem contagem',
  )
  check('antigo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
