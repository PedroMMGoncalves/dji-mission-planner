import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { baseRows } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { bodyText, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, openDrawer } from '../apoio/painel.mjs'
import { projectFile, savedProject } from '../apoio/projecto.mjs'
import { rectRing, toLL } from '../fixtures.mjs'

// Projecto gravado antes das bases múltiplas e do mosaico novo: a base única
// abre como base A, o mosaico manual mantém a orientação guardada, a divisão é
// a de agora e as células desactivadas na grelha antiga voltam a voar-se, com
// uma nota no cartão da missão até se dispensar (#222). Um valor inválido fica
// com o da omissão, e o cartão diz qual.
scenario('projecto-antigo-mosaico-e-base', async () => {
  const { page, errors } = await openMission({})
  const file = join(OUT, 'projecto-antigo.json')
  writeFileSync(
    file,
    JSON.stringify({
      version: 2,
      missionName: 'antigo',
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      params: { altitude: 100, speed: -3, frontOverlap: 80, sideOverlap: 70, angle: 90 },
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
    'antigo: as células desactivadas na divisão antiga voltam a voar-se',
    m && total > 0 && total === active,
    m ? `${active} activas de ${total}` : 'sem contagem',
  )
  await closeDrawer(page)
  await abrirNoPainel(page, 'missao')
  const nota = page.getByTestId('project-division-note')
  check(
    'antigo: o cartão da missão diz que as escolhas não passaram e pede para as refazer',
    /abre com a divisão de agora/.test(await nota.innerText()) &&
      /Escolha outra vez os blocos e as bases/.test(await nota.innerText()),
    await nota.innerText(),
  )
  const valores = page.getByTestId('project-corrected-note')
  check(
    'antigo: o cartão da missão lista os valores corrigidos, com o nome da interface',
    /Velocidade: -3 → \d+/.test(await valores.innerText()),
    await valores.innerText(),
  )
  await page.screenshot({ path: join(OUT, 'projecto-antigo.png') })
  await page.waitForTimeout(1200)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await nota.waitFor({ timeout: 20000 })
  check('antigo: a nota da divisão mantém-se ao recarregar', await nota.isVisible())
  await nota.getByRole('button', { name: 'Entendido' }).click()
  await page.waitForTimeout(1200)
  const gravado = await savedProject(page)
  check(
    'antigo: dispensada a nota, grava-se no formato de agora, sem ela',
    (await nota.count()) === 0 && gravado.split.mosaic === 3 && !gravado.divisionNote,
    JSON.stringify([gravado.split.mosaic, gravado.divisionNote ?? null]),
  )
  check('antigo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
