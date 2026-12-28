import { join } from 'node:path'
import { OUT, URL } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirProjecto, ficheiro, lerChave, projectoComVoos } from '../apoio/persistencia.mjs'

// Com o mesmo projecto em dois separadores, uma alteração no mais antigo gravava o estado dele
// inteiro, também o que já era velho: a altura mudada no outro desaparecia, sem se dizer.
const CHAVE = 'dji-mission-planner:project:v1'
scenario('dois-separadores', async () => {
  const { page: a, errors } = await openMission({ separadores: true, dem: false })
  await abrirProjecto(a, ficheiro('separadores.json', projectoComVoos('dois-separadores')))
  // o segundo separador abre o que o primeiro já gravou
  await a.waitForFunction(
    (k) => Boolean(JSON.parse(localStorage.getItem(k) ?? 'null')?.ring),
    CHAVE,
    { timeout: 60000 },
  )
  await a.waitForTimeout(1500)
  const b = await a.context().newPage()
  await b.goto(URL, { waitUntil: 'domcontentloaded' })
  await b.getByTestId('day-open').waitFor({ timeout: 30000 })
  await b.waitForTimeout(1500)
  const aviso = (p) => p.getByTestId('save-conflict')
  check(
    'dois separadores iguais: nenhum avisa',
    (await aviso(a).count()) + (await aviso(b).count()) === 0,
  )

  const nome = (p) => p.getByTestId('card-missao').locator('input[type="text"]').first()
  const mudar = async (p, texto) => {
    await nome(p).fill(texto)
    await nome(p).press('Tab')
    await p.waitForTimeout(1200)
    await p.evaluate(() => new Promise((r) => requestIdleCallback(r, { timeout: 10000 })))
    await p.waitForTimeout(600)
  }
  const gravado = async () => (await lerChave(a, CHAVE)).missionName
  await mudar(b, 'mudado-no-b')
  check('separadores: B gravou', (await gravado()) === 'mudado-no-b', await gravado())
  await aviso(a)
    .waitFor({ timeout: 5000 })
    .catch(() => {})
  const texto = (await aviso(a).count()) ? await aviso(a).innerText() : 'sem aviso'
  check('separadores: A di-lo sem se mexer nele', /alterado noutro separador/.test(texto), texto)
  await mudar(a, 'mudado-no-a')
  check(
    'separadores: A não passa por cima de B',
    (await gravado()) === 'mudado-no-b',
    await gravado(),
  )
  await a.screenshot({ path: join(OUT, 'dois-separadores.png') })
  if ((await aviso(a).count()) === 0) return

  await a.getByTestId('save-load').click()
  await a.waitForTimeout(1200)
  check(
    'separadores: carregar a mais recente traz a de B',
    (await nome(a).inputValue()) === 'mudado-no-b' && (await aviso(a).count()) === 0,
    await nome(a).inputValue(),
  )
  await mudar(a, 'mudado-no-a')
  check('separadores: e A volta a gravar', (await gravado()) === 'mudado-no-a', await gravado())
  await aviso(b).waitFor({ timeout: 5000 })
  await b.getByTestId('save-keep').click()
  await b.waitForTimeout(800)
  check(
    'separadores: «Ficar com esta» repõe a de B',
    (await gravado()) === 'mudado-no-b',
    await gravado(),
  )
  await aviso(a).waitFor({ timeout: 5000 })
  check('separadores: sem erros na consola', errors.length === 0, errors.join(' | '))
  await b.close()
})
