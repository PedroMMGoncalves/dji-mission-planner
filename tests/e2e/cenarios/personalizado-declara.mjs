import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz, headerExport } from '../apoio/exportar.mjs'
import { kmzTextos } from '../apoio/ficheiros.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, configure, openDrawer } from '../apoio/painel.mjs'
import { readRoutes } from '../kmz.mjs'

// «Personalizado»: o que o KMZ declara ao Pilot 2 tem de ser escolhido. Com
// 60 e 50 de omissão num grupo fechado, uma missão exportada assim abria no
// comando como M300 RTK + Zenmuse P1 sem ninguém o ter escolhido.
scenario('personalizado-declara', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true })
  await exportReady(page)
  await abrirNoPainel(page, 'missao')
  await page
    .getByTestId('card-missao')
    .locator('select')
    .filter({ has: page.locator('option[value="CUSTOM"]') })
    .selectOption('CUSTOM')
  await page.waitForTimeout(400)
  // por escolher: o preflight bloqueia e diz porquê
  await page.getByTestId('preflight-pill').click()
  const lista = await page.getByTestId('preflight-list').innerText()
  check(
    'personalizado: por escolher, o preflight bloqueia a exportação',
    /Falta escolher a aeronave e a câmara|Choose the aircraft and the camera/.test(lista),
    lista.slice(0, 200),
  )
  check(
    'personalizado: por escolher, o botão de exportar está desactivado',
    await headerExport(page).isDisabled(),
  )
  await page.keyboard.press('Escape')
  // o grupo abre à vista, com as duas escolhas vazias
  await openDrawer(page, 'missao')
  const aeronave = page.getByTestId('declared-aircraft')
  const camara = page.getByTestId('declared-camera')
  check(
    'personalizado: aeronave e câmara declaradas à vista e por escolher',
    (await aeronave.isVisible()) &&
      (await camara.isVisible()) &&
      (await aeronave.inputValue()) === '' &&
      (await camara.inputValue()) === '',
    `${await aeronave.inputValue()} | ${await camara.inputValue()}`,
  )
  await aeronave.selectOption('M3E')
  await camara.selectOption('M3E')
  await closeDrawer(page)
  await exportReady(page)
  const file = await exportKmz(page, join(OUT, 'personalizado-m3e.kmz'))
  await readRoutes(file) // o validador de conformidade
  const { template, waylines } = await kmzTextos(file)
  check(
    'personalizado: o KMZ declara o que se escolheu (77/0 e 66/0), nos dois ficheiros',
    [template, waylines].every(
      (x) =>
        /<wpml:droneEnumValue>77</.test(x) &&
        /<wpml:droneSubEnumValue>0</.test(x) &&
        /<wpml:payloadEnumValue>66</.test(x),
    ),
  )
  await page.waitForTimeout(800)
  const saved = JSON.parse(
    (await page.evaluate(() => localStorage.getItem('dji-mission-planner:project:v1'))) ?? 'null',
  )
  check(
    'personalizado: a escolha fica no projecto, confirmada',
    saved?.custom?.droneEnumValue === 77 &&
      saved?.custom?.payloadEnumValue === 66 &&
      saved?.custom?.enumsConfirmed === true,
    JSON.stringify(saved?.custom),
  )
  // um projecto de uma versão anterior (60 e 50, sem confirmação): por confirmar
  await page.evaluate(() => {
    const k = 'dji-mission-planner:project:v1'
    const p = JSON.parse(localStorage.getItem(k))
    p.custom = { ...p.custom, droneEnumValue: 60, payloadEnumValue: 50 }
    delete p.custom.enumsConfirmed
    delete p.custom.droneSubEnumValue
    delete p.custom.payloadSubEnumValue
    localStorage.setItem(k, JSON.stringify(p))
  })
  await page.reload()
  await page.waitForTimeout(1500)
  await page.getByTestId('preflight-pill').click()
  const antiga = await page.getByTestId('preflight-list').innerText()
  check(
    'personalizado: projecto antigo com 60 e 50 fica por confirmar, e diz o que declara',
    /Matrice 300 RTK \+ 50\/0/.test(antiga) && (await headerExport(page).isDisabled()),
    antiga.slice(0, 240),
  )
  await page.keyboard.press('Escape')
  await abrirNoPainel(page, 'missao')
  await openDrawer(page, 'missao')
  await page.getByTestId('declared-enums-confirm').click()
  await closeDrawer(page)
  await exportReady(page)
  check(
    'personalizado: confirmado, volta a poder exportar',
    !(await headerExport(page).isDisabled()),
  )
  check('personalizado: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
