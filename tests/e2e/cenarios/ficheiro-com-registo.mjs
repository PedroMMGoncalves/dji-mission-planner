import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import {
  abrirChecklist,
  abrirProjecto,
  ficheiro,
  lerChave,
  marcarVoos,
  projectoComVoos,
  voltarAoPlaneador,
  voosFeitos,
} from '../apoio/persistencia.mjs'
import { projectFile } from '../apoio/projecto.mjs'

// O ficheiro de «Guardar projecto» não levava os voos feitos nem a checklist: aberto
// noutro computador, a campanha voltava ao início sem se dizer.
const CHAVE = 'dji-mission-planner:checklist:v1:ficheiro-registo'

scenario('ficheiro-com-registo', async () => {
  const { page, errors } = await openMission({})
  await abrirProjecto(page, ficheiro('pers-fr.json', projectoComVoos('ficheiro-registo')))
  await marcarVoos(page, 2)
  // com a operação do dia aberta, o painel está recolhido
  await page.keyboard.press('Escape')
  await abrirChecklist(page)
  await page.locator('button.chk-item:visible').first().click()
  await page.getByLabel(/Operador \/ Piloto/).fill('Operador Teste')
  await page.waitForTimeout(700)
  await voltarAoPlaneador(page)
  const guardar = async (nome) => {
    const [d] = await Promise.all([
      page.waitForEvent('download'),
      page
        .getByTestId('card-missao')
        .getByRole('button', { name: /Guardar projecto/ })
        .click(),
    ])
    return ficheiro(nome, readFileSync(await d.path(), 'utf8'))
  }
  await abrirNoPainel(page, 'missao')
  const f = await guardar('pers-fr-guardado.json')
  const json = JSON.parse(readFileSync(f, 'utf8'))
  const cabecalho = () => page.locator('#project-button').innerText()
  await page.waitForTimeout(700)
  check('guardado: o cabeçalho diz «em ficheiro»', /em ficheiro/.test(await cabecalho()))
  check(
    'o ficheiro guardado é da versão 3 e leva os dois voos feitos e a checklist',
    json.version === 3 &&
      json.checklist?.voos.filter((v) => v.fim && v.bloco).length === 2 &&
      Object.values(json.checklist.checked).filter(Boolean).length === 1 &&
      json.checklist.missao.operador === 'Operador Teste',
    JSON.stringify(Object.keys(json.checklist ?? {})),
  )

  // outro computador: um browser sem nada
  const outro = await openMission({})
  await abrirProjecto(outro.page, f)
  await outro.page.getByTestId('project-log-note').waitFor({ timeout: 5000 })
  check(
    'noutro browser: os voos feitos e a checklist vêm com o ficheiro, e o cartão 1 di-lo',
    (await voosFeitos(outro.page)) === 2 &&
      /Voos feitos no registo: 2/.test(
        await outro.page.getByTestId('project-log-note').innerText(),
      ) &&
      (await lerChave(outro.page, CHAVE))?.missao.operador === 'Operador Teste',
  )
  await outro.page.close()

  // o mesmo ficheiro com uma hora diferente num voo: pergunta
  const hora = structuredClone(json)
  hora.checklist.voos.find((v) => v.fim).fim = '23:59'
  const g = ficheiro('pers-fr-hora.json', hora)
  const daqui = JSON.stringify(await lerChave(page, CHAVE))
  await abrirProjecto(page, g)
  const janela = page.getByTestId('file-log-dialog')
  await janela.waitFor({ timeout: 5000 })
  await page.screenshot({ path: ficheiro('pers-fr-pergunta.png', '') })
  await janela.getByRole('button', { name: 'Cancelar' }).click()
  check(
    'uma hora diferente pergunta; «Cancelar» deixa tudo como estava',
    (await janela.count()) === 0 && JSON.stringify(await lerChave(page, CHAVE)) === daqui,
  )
  await abrirProjecto(page, g)
  await page.getByTestId('file-log-alt').click()
  await page.waitForTimeout(500)
  check(
    '«Ficar com a deste browser»: a hora de cá',
    (await lerChave(page, CHAVE)).voos.every((v) => v.fim !== '23:59'),
  )
  await abrirProjecto(page, g)
  await page.getByTestId('file-log-confirm').click()
  await page.waitForTimeout(500)
  check(
    '«Ficar com a do ficheiro»: a hora dele',
    (await lerChave(page, CHAVE)).voos.filter((v) => v.fim === '23:59').length === 1,
  )
  // um ficheiro da versão 2, sem checklist, não mexe na de cá
  await abrirProjecto(page, ficheiro('pers-fr.json', projectoComVoos('ficheiro-registo')))
  await page.waitForTimeout(700)
  check(
    'um ficheiro da versão 2 abre sem pergunta e não apaga os voos feitos',
    (await janela.count()) === 0 && (await voosFeitos(page)) === 2,
  )
  // um voo marcado depois de guardar não está em nenhum ficheiro
  await page.keyboard.press('Escape')
  await abrirNoPainel(page, 'missao')
  await guardar('pers-fr-outra-vez.json')
  await page.waitForTimeout(700)
  const antes = await cabecalho()
  await marcarVoos(page, 1)
  // enquanto grava diz outra coisa, e com a máquina ocupada demora
  let depois = await cabecalho()
  for (let i = 0; i < 50 && !/só no browser/.test(depois); i++) {
    await page.waitForTimeout(100)
    depois = await cabecalho()
  }
  check(
    'mais um voo feito: o cabeçalho passa de «em ficheiro» a «só no browser»',
    /em ficheiro/.test(antes) && /só no browser/.test(depois),
    `${antes} | ${depois}`,
  )
  // «Abrir projecto» diz o mesmo que o cabeçalho: pergunta, e cancelar deixa ficar
  await page.keyboard.press('Escape')
  await abrirNoPainel(page, 'missao')
  await projectFile(page).setInputFiles(f)
  const pergunta = page.getByTestId('open-project-dialog')
  await pergunta.waitFor({ timeout: 5000 })
  const dito = await pergunta.innerText()
  await page.screenshot({ path: ficheiro('pers-fr-so-voos.png', '') })
  await pergunta.getByRole('button', { name: 'Cancelar' }).click()
  check(
    'só um voo marcado por guardar: «Abrir projecto» pergunta, e diz que são os voos',
    /voos marcados como feitos/.test(dito) && (await voosFeitos(page)) === 3,
    dito.replace(/\s+/g, ' '),
  )
  await page.keyboard.press('Escape')
  await abrirNoPainel(page, 'missao')
  // a impressão do relatório é a do ficheiro que se guarda, com os três voos
  const ultimo = readFileSync(await guardar('pers-fr-tres.json'))
  const sha = createHash('sha256').update(ultimo).digest('hex')
  await page.getByRole('button', { name: /^(Relatório|Report)$/ }).click()
  const impressa = await page
    .getByText(sha, { exact: true })
    .waitFor({ timeout: 10000 })
    .then(
      () => true,
      () => false,
    )
  check(
    'relatório: a impressão é o SHA-256 do ficheiro guardado, com os voos feitos',
    impressa && JSON.parse(ultimo).checklist.voos.filter((v) => v.fim).length === 3,
    sha,
  )
  check('ficheiro: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
