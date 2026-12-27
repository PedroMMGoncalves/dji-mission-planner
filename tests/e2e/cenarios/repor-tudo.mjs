import { proposeAndWait, zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'

// «Repor tudo» (#249), no menu do projecto e no cartão 1: pergunta antes, com
// o foco em «Cancelar»; o projecto volta ao estado de um aparelho novo, as
// definições pessoais ficam, e «Desfazer» ou Ctrl+Z trazem tudo de volta, com
// o MDT importado e o voo marcado feito, enquanto nada mudou depois (#263).
const NOME = 'Pedreira do Vale'
const guardado = (page, prefixo) =>
  page.evaluate(
    (p) =>
      Object.keys(localStorage)
        .filter((k) => k.startsWith(`dji-mission-planner:${p}`))
        .sort()
        .map((k) => [k, localStorage.getItem(k)]),
    prefixo,
  )
const focado = (loc) => loc.evaluate((e) => e === document.activeElement)
// «MDT ou MDS» só se pergunta com um ficheiro de relevo carregado
const importado = async (page) => (await page.getByTestId('dem-surface-dtm').count()) === 1

scenario('repor-tudo', async () => {
  // um aparelho novo: o que a gravação automática escreve sem mexer em nada
  const novo = await openMission({})
  await novo.page.waitForTimeout(1500)
  const vazio = JSON.stringify(await savedProject(novo.page))
  await novo.page.close()

  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  const nome = page.getByPlaceholder(/nome-da-missao/)
  await nome.fill(NOME)
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { tf: true, split: 'Bateria' })
  await proposeAndWait(page)
  await zonesReady(page)
  await exportReady(page)
  // um voo marcado feito, no registo da checklist
  await page.getByTestId('day-open').click()
  const dia = page.getByTestId('day-panel')
  await dia
    .getByRole('button', { name: /^Marcar feito/ })
    .first()
    .click()
  const feitos = dia.locator('[data-testid="day-row"][data-done="true"]')
  const umFeito = (await feitos.count()) === 1
  await dia.getByRole('button', { name: 'Fechar a operação do dia' }).click()
  await page.waitForTimeout(1200)
  const antes = JSON.stringify(await savedProject(page))
  const registo = JSON.stringify(await guardado(page, 'checklist'))
  const pessoal = JSON.stringify(await guardado(page, 'equipment'))
  check(
    'repor: o projecto tem nome, aeronave, área, bases, MDT e um voo feito',
    antes.includes(NOME) &&
      antes.includes('M300RTK') &&
      antes !== vazio &&
      umFeito &&
      (await importado(page)) &&
      JSON.parse(antes).bases.length > 0 &&
      Boolean(JSON.parse(antes).demFile),
  )

  // pelo menu do projecto: a pergunta, com o foco em «Cancelar»; Esc cancela
  const projecto = page.locator('#project-button')
  const dialogo = page.getByTestId('reset-dialog')
  const cancelar = dialogo.getByRole('button', { name: 'Cancelar', exact: true })
  const confirmar = page.getByTestId('reset-confirm')
  await projecto.click()
  await page.getByTestId('header-reset').click()
  await dialogo.waitFor({ timeout: 5000 })
  const texto = await dialogo.innerText()
  check(
    'repor: a pergunta diz o que se perde e o que fica, com o foco em «Cancelar»',
    /Registo de voos e checklist/.test(texto) &&
      /Modelos de missão, língua/.test(texto) &&
      (await dialogo.getAttribute('role')) === 'alertdialog' &&
      (await focado(cancelar)),
  )
  await page.keyboard.press('Tab')
  const noConfirmar = await focado(confirmar)
  await page.keyboard.press('Tab')
  check('repor: o Tab dá a volta dentro da pergunta', noConfirmar && (await focado(cancelar)))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(800)
  check(
    'repor: o Esc cancela, nada muda e o foco volta ao botão do projecto',
    (await dialogo.count()) === 0 &&
      JSON.stringify(await savedProject(page)) === antes &&
      JSON.stringify(await guardado(page, 'checklist')) === registo &&
      (await focado(projecto)),
  )

  // pelo cartão 1, com «Cancelar» e depois a sério
  await abrirNoPainel(page, 'missao')
  const botao = page.getByTestId('project-reset')
  await botao.click()
  await cancelar.click()
  await page.waitForTimeout(800)
  check(
    'repor: «Cancelar» também não muda nada',
    JSON.stringify(await savedProject(page)) === antes,
  )
  await botao.click()
  await confirmar.click()
  const aviso = page.getByTestId('reset-notice')
  await aviso.waitFor({ timeout: 5000 })
  await page.waitForTimeout(1200)
  check(
    'repor: o projecto gravado é o de um aparelho novo',
    JSON.stringify(await savedProject(page)) === vazio,
    JSON.stringify(await savedProject(page)).slice(0, 300),
  )
  check(
    'repor: a checklist sai e a configuração fica',
    (await guardado(page, 'checklist')).length === 0 &&
      JSON.stringify(await guardado(page, 'equipment')) === pessoal,
  )
  await abrirNoPainel(page, 'area')
  check(
    'repor: sem área no mapa e sem o MDT',
    (await page.locator('.vertex-handle').count()) === 0 &&
      (await page.getByRole('button', { name: 'Limpar área' }).count()) === 0 &&
      !(await importado(page)),
  )

  // «Desfazer», no aviso: o mesmo projecto, com o MDT (sem o reimportar) e o registo
  await aviso.getByRole('button', { name: 'Desfazer' }).click()
  await exportReady(page)
  await page.waitForTimeout(1200)
  check(
    'repor: «Desfazer» traz o projecto, o registo e o MDT, e o aviso sai',
    JSON.stringify(await savedProject(page)) === antes &&
      JSON.stringify(await guardado(page, 'checklist')) === registo &&
      (await importado(page)) &&
      (await aviso.count()) === 0 &&
      (await focado(projecto)),
  )
  await page.getByTestId('day-open').click()
  check('repor: o voo continua feito na operação do dia', (await feitos.count()) === 1)
  await dia.getByRole('button', { name: 'Fechar a operação do dia' }).click()

  // com o aviso à vista, o Ctrl+Z também desfaz; na checklist não
  await projecto.click()
  await page.getByTestId('header-reset').click()
  await confirmar.click()
  await aviso.waitFor({ timeout: 5000 })
  await page.getByRole('button', { name: 'Checklist de campo' }).click()
  await page.waitForTimeout(800)
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(800)
  check(
    'repor: o Ctrl+Z na checklist não traz o projecto',
    JSON.stringify(await savedProject(page)) === vazio,
  )
  await page.getByRole('button', { name: /Voltar ao planeador|Planeador/ }).click()
  await page.evaluate(() => document.activeElement?.blur?.())
  await page.keyboard.press('Control+z')
  await exportReady(page)
  await page.waitForTimeout(1200)
  check(
    'repor: de volta ao planeador, o Ctrl+Z traz tudo',
    JSON.stringify(await savedProject(page)) === antes &&
      JSON.stringify((await guardado(page, 'checklist')).filter(([k]) => /pedreira/.test(k))) ===
        registo,
  )
  check('repor: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// O Ctrl+Z depois de «Repor tudo» não apaga o trabalho novo (#263): à primeira
// alteração, ou ao fechar o aviso, a reposição fica definitiva.
scenario('repor-tudo-trabalho-novo', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  const nome = page.getByPlaceholder(/nome-da-missao/)
  const fabrica = await nome.inputValue()
  await nome.fill(NOME)
  await page.waitForTimeout(1200)
  const antes = JSON.stringify(await savedProject(page))
  const aviso = page.getByTestId('reset-notice')
  const repor = async () => {
    await page.getByTestId('project-reset').click()
    await page.getByTestId('reset-confirm').click()
    await aviso.waitFor({ timeout: 5000 })
  }
  const ctrlZ = async () => {
    await page.evaluate(() => document.activeElement?.blur?.())
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(1200)
  }

  await repor()
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await aviso.waitFor({ state: 'detached', timeout: 5000 })
  await ctrlZ()
  const novo = await savedProject(page)
  check(
    'repor: com a aeronave mudada, o aviso sai e o Ctrl+Z não traz o projecto antigo nem o nome',
    antes.includes(NOME) &&
      !antes.includes('M300RTK') &&
      novo.drone.aircraftId === 'M300RTK' &&
      novo.missionName === fabrica &&
      !novo.ring,
    JSON.stringify(novo).slice(0, 300),
  )

  await repor()
  await aviso.getByRole('button', { name: 'Fechar', exact: true }).click()
  await ctrlZ()
  const fechado = await savedProject(page)
  check(
    'repor: fechado o aviso, o Ctrl+Z também não o traz',
    fechado.missionName === fabrica &&
      fechado.drone.aircraftId !== 'M300RTK' &&
      !fechado.ring &&
      (await aviso.count()) === 0,
    fechado.missionName,
  )
  check('repor: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
