import { URL } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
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

// Recarregar a página na checklist (ou abrir #checklist noutro separador) lia a
// checklist com o nome por omissão, antes de o projecto gravado chegar, e gravava-a
// vazia na chave da missão: os itens e o registo de voos perdiam-se.
const CHAVE = 'dji-mission-planner:checklist:v1:evora-norte'
const resumo = (c) => ({
  marcados: Object.values(c?.checked ?? {}).filter(Boolean).length,
  feitos: (c?.voos ?? []).filter((v) => v.fim).length,
  operador: c?.missao?.operador ?? null,
})

scenario('checklist-recarregar', async () => {
  const { page, errors } = await openMission({ separadores: true })
  await abrirProjecto(page, ficheiro('pers-recarregar.json', projectoComVoos('evora-norte')))
  await marcarVoos(page, 3)
  await abrirChecklist(page)
  await page.locator('button.chk-item:visible').nth(0).click()
  await page.locator('button.chk-item:visible').nth(1).click()
  await page.getByLabel(/Operador \/ Piloto/).fill('Operador Teste')
  await page.waitForTimeout(900)
  const antes = resumo(await lerChave(page, CHAVE))
  check(
    'antes: 2 itens, 3 voos e o operador gravados',
    antes.marcados === 2 && antes.feitos === 3 && antes.operador === 'Operador Teste',
    JSON.stringify(antes),
  )

  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.chk-root').waitFor({ timeout: 20000 })
  await page.waitForTimeout(1500)
  const depois = resumo(await lerChave(page, CHAVE))
  check(
    'F5 na checklist: o que estava gravado fica gravado',
    JSON.stringify(depois) === JSON.stringify(antes),
    JSON.stringify(depois),
  )
  check(
    'F5 na checklist: a página mostra a missão, o operador e os itens dela',
    (await page.getByLabel(/Missão \/ Projecto/).inputValue()) === 'evora-norte' &&
      (await page.getByLabel(/Operador \/ Piloto/).inputValue()) === 'Operador Teste' &&
      (await page.locator('button.chk-item[aria-checked="true"]').count()) === 2,
  )

  // a ligação directa, num separador novo
  const outro = await page.context().newPage()
  await outro.goto(`${URL}#checklist`, { waitUntil: 'domcontentloaded' })
  await outro.locator('.chk-root').waitFor({ timeout: 20000 })
  await outro.waitForTimeout(1500)
  const direita = resumo(await lerChave(outro, CHAVE))
  check(
    '#checklist num separador novo: nada se apaga',
    JSON.stringify(direita) === JSON.stringify(antes),
    JSON.stringify(direita),
  )
  await outro.close()

  // só ver a checklist de uma missão sem nenhuma não a cria
  const chaves = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith('dji-mission-planner:checklist')),
  )
  check(
    'a missão por omissão não ganhou uma checklist vazia',
    chaves.join() === CHAVE,
    chaves.join(),
  )
  await voltarAoPlaneador(page)
  const feitos = await voosFeitos(page)
  check('de volta ao planeador: os 3 voos continuam feitos', feitos === 3, String(feitos))
  check('checklist-recarregar: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
