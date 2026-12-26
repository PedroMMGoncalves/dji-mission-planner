import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import Ajv2020 from 'ajv/dist/2020.js'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { bodyText, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, CROSS, label, openDrawer } from '../apoio/painel.mjs'
import { projectFile } from '../apoio/projecto.mjs'

// Projecto: gravação automática, recarregar a página, guardar em ficheiro
// e abrir — a ligação entre o estado e o ficheiro de projecto que nenhuma
// suite em Node exercita de ponta a ponta.
scenario('projecto-autosave-ficheiro', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  // o nome e «Guardar projecto» estão na secção «Missão»
  const nameInput = page.getByPlaceholder(/nome-da-missao|mission-name/)
  await abrirNoPainel(page, 'missao')
  await nameInput.fill('projecto-e2e')
  await openDrawer(page, 'voo')
  await label(page, CROSS).check()
  await page.waitForTimeout(1200) // autosave com debounce de 500 ms
  const stored = await page.evaluate(() => localStorage.getItem('dji-mission-planner:project:v1'))
  const saved = stored ? JSON.parse(stored) : null
  check(
    'projecto: autosave em localStorage com versão 2 e área',
    saved?.version === 2 &&
      saved.missionName === 'projecto-e2e' &&
      Array.isArray(saved.ring) &&
      saved.ring.length >= 3,
  )

  await page.reload({ waitUntil: 'domcontentloaded' })
  await page
    .locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
    .waitFor({ state: 'attached', timeout: 20000 })
  // o projecto gravado repõe o estado e o plano recalcula-se: espera-se por
  // isso (até 20 s) e não por uma pausa fixa, que no CI às vezes não chegava
  for (const t0 = Date.now(); Date.now() - t0 < 20000; await page.waitForTimeout(250))
    if ((await nameInput.inputValue()) === 'projecto-e2e' && (await headerExport(page).isEnabled()))
      break
  check(
    'projecto: nome e dupla grelha sobrevivem ao recarregar',
    (await nameInput.inputValue()) === 'projecto-e2e' && (await label(page, CROSS).isChecked()),
  )
  const afterReload = await bodyText(page)
  check(
    'projecto: a área volta com o plano calculado',
    /Exportar para o Pilot 2|Export to Pilot 2/.test(afterReload) &&
      (await headerExport(page).isEnabled()),
  )

  await abrirNoPainel(page, 'missao')
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.getByRole('button', { name: /Guardar projecto|Save project/ }).click(),
  ])
  const file = join(OUT, 'projecto-e2e.json')
  await dl.saveAs(file)
  const onDisk = JSON.parse(readFileSync(file, 'utf8'))
  // o ficheiro que a aplicação escreve tem de cumprir o contrato publicado
  const ajv = new Ajv2020({ allErrors: true })
  const valid = ajv.compile(
    JSON.parse(readFileSync('public/schema/project-v2.schema.json', 'utf8')),
  )
  check(
    'projecto: o ficheiro guardado valida contra public/schema/project-v2.schema.json',
    valid(onDisk) === true,
    (valid.errors ?? []).map((e) => `${e.instancePath} ${e.message}`).join('; '),
  )
  check(
    'projecto: ficheiro guardado com o mesmo conteúdo do autosave',
    onDisk.version === 2 &&
      onDisk.missionName === 'projecto-e2e' &&
      onDisk.params?.crosshatch === true &&
      JSON.stringify(onDisk.ring) === JSON.stringify(saved.ring),
  )
  check(
    'projecto: guarda a bateria da missão (tipo e tempo útil) sem reserva por cima',
    typeof onDisk.battery?.batteryId === 'string' &&
      onDisk.battery.usefulMin > 0 &&
      onDisk.split?.reservePct === 0 &&
      onDisk.batteryByCombo === undefined,
    JSON.stringify(onDisk.battery),
  )

  // estado limpo, depois abrir o ficheiro: tudo tem de voltar
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page
    .locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
    .waitFor({ state: 'attached', timeout: 20000 })
  check(
    'projecto: sem projecto gravado o nome volta ao defeito',
    (await nameInput.inputValue()) !== 'projecto-e2e',
  )
  await projectFile(page).setInputFiles(file)
  // o projecto aberto repõe o estado e o plano recalcula-se: espera-se por
  // isso (até 20 s) e não por uma pausa fixa, que no CI às vezes não chegava
  for (const t0 = Date.now(); Date.now() - t0 < 20000; await page.waitForTimeout(250))
    if ((await nameInput.inputValue()) === 'projecto-e2e' && (await headerExport(page).isEnabled()))
      break
  check(
    'projecto: abrir o ficheiro repõe nome, dupla grelha e área',
    (await nameInput.inputValue()) === 'projecto-e2e' &&
      (await label(page, CROSS).isChecked()) &&
      (await headerExport(page).isEnabled()),
  )
  // «Mudar o nome», no menu do projecto do cabeçalho: o Enter grava o nome,
  // o menu não reabre e o foco volta ao botão do projecto
  const projecto = page.locator('header').getByRole('button', { name: /^(Projecto|Project) / })
  await projecto.click()
  await page
    .locator('#project-menu')
    .getByRole('menuitem', { name: /Mudar o nome|Rename/ })
    .click()
  const novoNome = page
    .locator('header')
    .getByRole('textbox', { name: /Nome da missão|Mission name/ })
  await novoNome.fill('projecto-renomeado')
  await novoNome.press('Enter')
  await page.waitForTimeout(300)
  const menuAberto = await page.locator('#project-menu').count()
  const foco = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
  check(
    'projecto: o Enter de «Mudar o nome» grava, não reabre o menu e devolve o foco ao botão',
    menuAberto === 0 &&
      (await nameInput.inputValue()) === 'projecto-renomeado' &&
      /^(Projecto|Project) projecto-renomeado,/.test(foco),
    `menu aberto: ${menuAberto}, foco: ${foco}`,
  )
  check('projecto: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
