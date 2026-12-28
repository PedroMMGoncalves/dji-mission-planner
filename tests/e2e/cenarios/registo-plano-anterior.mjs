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
} from '../apoio/persistencia.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'

// O registo de voos depois de o plano mudar: as linhas do plano velho ficavam, as do
// novo juntavam-se-lhes, e havia dois A-1 e voos que já não existem. Uma hora escrita
// numa dessas linhas dava por feito um voo do plano novo.
const CHAVE = 'dji-mission-planner:checklist:v1:registo-plano'

scenario('registo-plano-anterior', async () => {
  const { page, errors } = await openMission({})
  await abrirProjecto(page, ficheiro('pers-registo.json', projectoComVoos('registo-plano')))
  await marcarVoos(page, 2)
  const primeiro = (await lerChave(page, CHAVE)).voos
  await page.keyboard.press('Escape')

  // o espaçamento muda: a pergunta dos voos feitos, e «Continuar»
  await abrirNoPainel(page, 'divisao')
  const lado = page.getByLabel(/Lado personalizado/)
  await lado.fill('500')
  await lado.press('Enter')
  await page.getByTestId('flown-marks-confirm').click()
  await page.waitForTimeout(1200)
  await page.getByTestId('day-open').click()
  const voos = await page
    .getByTestId('day-row')
    .evaluateAll((els) => els.map((e) => e.dataset.flight))
  await page.keyboard.press('Escape')

  await abrirChecklist(page)
  await page.waitForTimeout(900)
  const tabela = page.getByRole('table', { name: /Registo de voos/ })
  await tabela.scrollIntoViewIfNeeded()
  const linhas = async () =>
    tabela.locator('tbody tr').evaluateAll((trs) =>
      trs.map((tr) => ({
        n: tr.querySelector('input').value,
        area: tr.querySelectorAll('input')[1].value,
        nota: tr.querySelector('[data-testid="row-plan-note"]')?.textContent ?? '',
      })),
    )
  const l = await linhas()
  const agora = l.filter((x) => x.nota !== 'plano anterior')
  check(
    'os dois voos feitos ficam, com «plano anterior», e a área que se voou',
    l
      .filter((x) => x.nota === 'plano anterior')
      .map((x) => `${x.n} ${x.area}`)
      .join() ===
      primeiro
        .slice(0, 2)
        .map((x) => `${x.n} ${x.area}`)
        .join(),
    JSON.stringify(l),
  )
  check(
    'cada voo do plano de agora tem uma linha, uma só, e não sobra nenhuma do outro',
    voos.length !== primeiro.length && agora.map((x) => x.n).join() === voos.join(),
    `${voos.join()} · ${agora.map((x) => x.n).join()}`,
  )
  await page.getByRole('button', { name: /Importar blocos do plano/ }).click()
  check(
    '«Importar blocos do plano» não acrescenta nada',
    JSON.stringify(await linhas()) === JSON.stringify(l),
  )
  // apagar a hora de uma linha do plano anterior e voltar a escrevê-la não dá
  // por feito o voo que hoje tem o mesmo rótulo
  const fim = tabela.locator('tbody tr').first().locator('input').nth(4)
  await fim.fill('')
  await fim.press('Tab')
  await fim.fill('09:30')
  await fim.press('Tab')
  await page.waitForTimeout(700)
  await voltarAoPlaneador(page)
  await page.getByTestId('day-open').click()
  check(
    'a hora reescrita numa linha do plano anterior não marca nenhum voo de agora',
    (await page.locator('[data-testid="day-row"][data-done="true"]').count()) === 0,
  )
  check('registo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
