import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { abrirProjecto, ficheiro, projectoComVoos } from '../apoio/persistencia.mjs'

// Uma área com a latitude e a longitude trocadas, ou a 75 km das bases, importava-se com um
// visto; as bases ficavam lá. E 5000 vértices passavam a 400 sem se dizer.
const EVORA = [-7.91, 38.57]
const quadrado = ([lon, lat]) => [
  [lon, lat],
  [lon + 0.006, lat],
  [lon + 0.006, lat + 0.004],
  [lon, lat + 0.004],
  [lon, lat],
]
const area = (nome, ring) => ficheiro(nome, { type: 'Polygon', coordinates: [ring] })
scenario('importar-duvidas', async () => {
  const { page, errors } = await openMission({ dem: false })
  await abrirProjecto(page, ficheiro('duvidas.json', projectoComVoos('duvidas')))
  await page.getByTestId('day-open').waitFor({ timeout: 30000 })
  const projecto = async () => {
    await page.waitForTimeout(900)
    // numa máquina lenta, a alteração ainda se está a desenhar: só depois há o que gravar
    await page.evaluate(() => new Promise((r) => requestIdleCallback(r, { timeout: 10000 })))
    return savedProject(page)
  }
  const importar = page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]').first()
  const janela = page.getByTestId('import-check-dialog')
  const antes = (await projecto()).ring

  await importar.setInputFiles(
    area(
      'trocada.geojson',
      quadrado(EVORA).map(([a, b]) => [b, a]),
    ),
  )
  await janela.waitFor({ timeout: 5000 })
  const texto = await janela.innerText()
  check('dúvidas: diz que estão trocadas', /trocadas fica em Portugal/.test(texto), texto)
  await page.keyboard.press('Escape')
  check(
    'dúvidas: «Cancelar» deixa a área que lá estava',
    JSON.stringify((await projecto()).ring) === JSON.stringify(antes),
  )

  await importar.setInputFiles(
    area(
      'trocada.geojson',
      quadrado(EVORA).map(([a, b]) => [b, a]),
    ),
  )
  await page.getByTestId('import-check-alt').click()
  await page.waitForTimeout(300)
  const longe = await janela.innerText()
  check(
    'dúvidas: já no sítio, pergunta pela base que ficava longe',
    /106 km|10\d km/.test(longe) && /Bases a mais de 5 km da área nova: A/.test(longe),
    longe,
  )
  await page.screenshot({ path: join(OUT, 'importar-duvidas.png') })
  await page.getByTestId('import-check-confirm').click()
  const p = await projecto()
  check('dúvidas: a área fica em Évora', Math.abs(p.ring[0][0] - EVORA[0]) < 1e-6, `${p.ring[0]}`)
  check('dúvidas: e a base saiu', p.bases.length === 0, `${p.bases.length}`)
  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('Control+z')
  const u = await projecto()
  check(
    'dúvidas: um Ctrl+Z repõe a área e a base',
    u.bases.length === 1 && JSON.stringify(u.ring) === JSON.stringify(antes),
  )

  // muitos vértices, perto da área: não há pergunta, e diz-se o que se perdeu
  const meio = antes[0]
  const volta = Array.from({ length: 5001 }, (_, i) => {
    const a = (2 * Math.PI * (i % 5000)) / 5000
    const r = 0.004 + 0.00003 * Math.sin(30 * a)
    return [meio[0] + r * Math.cos(a), meio[1] + r * Math.sin(a)]
  })
  await importar.setInputFiles(area('volta.geojson', volta))
  const nota = page.getByTestId('import-warning')
  await nota.waitFor({ timeout: 8000 })
  const dito = await nota.innerText()
  check(
    'dúvidas: diz quantos vértices ficaram e o desvio',
    /tinha 5000 vértices e ficou com \d+: desvia-se até \d+[.,]\d m/.test(dito),
    dito,
  )
  check('dúvidas: sem pergunta ao pé do que lá está', (await janela.count()) === 0)
  await importar.setInputFiles(
    ficheiro('ponto.kml', { type: 'Polygon', coordinates: [[meio, meio, meio, meio]] }),
  )
  await page.waitForTimeout(600)
  const corpo = await page.evaluate(() => document.body.innerText)
  check('dúvidas: um polígono sem área diz porquê', /não tem tamanho para se levantar/.test(corpo))
  check('dúvidas: sem erros na consola', errors.length === 0, errors.join(' | '))
})
