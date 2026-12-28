import { URL } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirProjecto, ficheiro, lerChave, projectoComVoos } from '../apoio/persistencia.mjs'

// A gravação espera meio segundo: fechar o separador antes disso perdia a última alteração, com
// o cabeçalho a dizer «gravado» desde a anterior.
const CHAVE = 'dji-mission-planner:project:v1'
scenario('fechar-logo', async () => {
  const { page, errors } = await openMission({ separadores: true, dem: false })
  await abrirProjecto(page, ficheiro('fechar.json', projectoComVoos('fechar-logo')))
  await page.waitForTimeout(1500)
  // outro sítio da mesma origem, para ler o que ficou depois de fechar
  const depois = await page.context().newPage()
  await depois.route('**/*', (r) =>
    r.request().resourceType() === 'document'
      ? r.fulfill({ contentType: 'text/html', body: '<p>vazio</p>' })
      : r.abort(),
  )
  await depois.goto(URL)
  await page.bringToFront()
  const nome = page.getByTestId('card-missao').locator('input[type="text"]').first()
  const estado = () => page.locator('#project-button').innerText()
  await nome.fill('mudado-e-recarregado')
  const jaMudado = await estado()
  await nome.press('Tab')
  await page.reload({ waitUntil: 'domcontentloaded' })
  const recarregado = (await lerChave(depois, CHAVE)).missionName
  check('F5 logo a seguir: a alteração ficou', recarregado === 'mudado-e-recarregado', recarregado)
  check('o cabeçalho diz «a gravar…» com ela por gravar', /a gravar/.test(jaMudado), jaMudado)
  await nome.waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(1500)
  check('e diz «só no browser» depois', /só no browser/.test(await estado()), await estado())
  await nome.fill('mudado-e-fechado')
  await nome.press('Tab')
  await page.close({ runBeforeUnload: false })
  await depois.waitForTimeout(300)
  const fechado = (await lerChave(depois, CHAVE)).missionName
  check(
    'fechar o separador logo a seguir: a alteração ficou',
    fechado === 'mudado-e-fechado',
    fechado,
  )
  check('fechar: sem erros na consola', errors.length === 0, errors.join(' | '))
  await depois.close()
})
