import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Abrir um projecto troca o que está aberto: o que não está em nenhum ficheiro só se
// perde depois de perguntar, e um Ctrl+Z ainda o traz.
scenario('abrir-projecto-por-cima', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    { ring: [toLL(0, 0), toLL(700, 0), toLL(700, 500), toLL(0, 500)], areaOrigin: 'draw' },
  )
  await exportReady(page)
  const projecto = page.locator('#project-button')
  const dialogo = page.getByTestId('open-project-dialog')
  const anel = async () => JSON.stringify((await savedProject(page)).ring)
  const estado = async () => (await projecto.getAttribute('aria-label')).split(', ').pop()
  const espera = () => page.waitForTimeout(900)
  const guardar = async (carregar) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), carregar()])
    const f = join(mkdtempSync(join(tmpdir(), 'dmp-abrir-')), dl.suggestedFilename())
    await dl.saveAs(f)
    return f
  }
  const abrir = (f) => page.getByTestId('header-project-file').setInputFiles(f)
  const arrastar = async () => {
    await dragMarker(page, page.locator('.vertex-handle').first(), 40, 30)
    await espera()
  }

  await espera()
  const antesDeGuardar = await estado()
  const ficheiro = await guardar(async () => {
    await projecto.click()
    await page.getByRole('menuitem', { name: /^Guardar projecto/ }).click()
  })
  const guardado = await anel()
  const depoisDeGuardar = await estado()
  await arrastar()
  const editado = await anel()
  check(
    'abrir por cima: o cabeçalho distingue o browser do ficheiro',
    antesDeGuardar === 'só no browser' &&
      depoisDeGuardar === 'em ficheiro' &&
      (await estado()) === 'só no browser' &&
      editado !== guardado,
    [antesDeGuardar, depoisDeGuardar, await estado()].join(' | '),
  )

  // Cancelar é a resposta por omissão, e o Esc também
  await abrir(ficheiro)
  await dialogo.waitFor()
  const foco = await page.evaluate(() => document.activeElement?.textContent)
  await page.keyboard.press('Escape')
  await espera()
  check(
    'abrir por cima: pergunta antes, com o foco em «Cancelar», e o Esc não muda nada',
    foco === 'Cancelar' && (await dialogo.count()) === 0 && (await anel()) === editado,
    foco,
  )

  await abrir(ficheiro)
  await dialogo.getByRole('button', { name: 'Abrir sem guardar' }).click()
  await espera()
  const aberto = await anel()
  const aviso = await page.getByTestId('reset-notice').innerText()
  await page.evaluate(() => document.activeElement?.blur?.())
  await page.keyboard.press('Control+z')
  await espera()
  check(
    'abrir por cima: sem guardar, abre o outro, e um Ctrl+Z traz o de antes',
    aberto === guardado && /Outro projecto aberto/.test(aviso) && (await anel()) === editado,
    aviso,
  )

  // guardar primeiro: o ficheiro leva a edição, e a seguir abre o outro
  await abrir(ficheiro)
  const segundo = await guardar(() =>
    dialogo.getByRole('button', { name: 'Guardar primeiro' }).click(),
  )
  await espera()
  const outro = await anel()
  // tudo em ficheiro: não há o que perguntar, também depois de recarregar
  await abrir(segundo)
  await espera()
  const semPergunta = (await dialogo.count()) === 0 && (await anel()) === editado
  await page.reload({ waitUntil: 'domcontentloaded' })
  await exportReady(page)
  await espera()
  const recarregado = await estado()
  await abrir(ficheiro)
  await espera()
  check(
    'abrir por cima: «Guardar primeiro» guarda e abre; com tudo em ficheiro não pergunta',
    outro === guardado &&
      semPergunta &&
      recarregado === 'em ficheiro' &&
      (await dialogo.count()) === 0 &&
      (await anel()) === guardado,
    `${semPergunta} ${recarregado}`,
  )
  check('abrir por cima: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
