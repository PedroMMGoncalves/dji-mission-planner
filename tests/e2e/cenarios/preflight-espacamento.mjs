import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, configure, modo } from '../apoio/painel.mjs'
import { gravarProjecto, savedProject } from '../apoio/projecto.mjs'

/* ---- o espaçamento do magnetómetro, a partir do preflight ---------------- */
// «Usar N m» muda o espaçamento para o que o objectivo pede, a lista diz de quantos
// para quantos voos passa a missão, e «Desfazer» repõe-no. A falta de um DSM é uma
// sugestão neutra. No telemóvel, o topo da lista (o estado e o ✕) fica à vista.
scenario('preflight-espacamento', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await modo(page, /^Geofísica$/)
  await configure(page, { tf: true, split: 'Blocos' })
  await exportReady(page)
  const p = await savedProject(page)
  await gravarProjecto(page, { ...p, params: { ...p.params, altitude: 40, manualSpacing: 100 } })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  await page.locator('input[accept=".tif,.tiff"]').setInputFiles(fx.dem)
  await exportReady(page)
  const lista = page.getByTestId('preflight-list')
  const abrir = async () => {
    if ((await lista.count()) === 0) await page.getByTestId('preflight-pill').click()
  }
  const frase = page.getByTestId('preflight-change-spacing')
  const aviso = lista.locator('[data-code="mag-reid-over"]')
  const voos = () => page.getByTestId('block-row').count()
  const espacamento = async () => (await savedProject(page)).params.manualSpacing

  await abrirNoPainel(page, 'divisao')
  await abrir()
  const antes = await voos()
  const botao = aviso.getByTestId('preflight-action')
  check(
    'espaçamento: o aviso propõe o valor do objectivo, e nada diz ainda dos voos',
    (await botao.innerText()) === 'Usar 80 m' && (await frase.count()) === 0,
    await botao.innerText(),
  )
  await botao.click()
  await frase.waitFor({ timeout: 10000 })
  await page.waitForTimeout(1500)
  const depois = await voos()
  const dito = (await frase.innerText()).replace(/\s+/g, ' ')
  check(
    'espaçamento: depois do toque a frase diz os voos do plano novo, os do painel',
    depois > antes &&
      dito.startsWith(
        `Espaçamento alterado para 80 m. A missão passa de ${antes} para ${depois} voos.`,
      ) &&
      (await espacamento()) === 80,
    `${dito} | ${antes} → ${depois}`,
  )
  const naLista = await frase.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return Boolean(document.elementFromPoint(r.x + 20, r.y + r.height / 2)?.closest('li') === el)
  })
  check(
    'espaçamento: o aviso sai sem dar lugar a outro, e a frase fica à vista',
    naLista &&
      (await lista
        .locator('[data-code^="mag-reid"], [data-code^="mag-objective"]')
        .and(lista.locator('[data-level="warn"]'))
        .count()) === 0,
  )
  await page.screenshot({ path: join(OUT, 'preflight-espacamento.png') })
  await frase.getByRole('button', { name: 'Desfazer' }).click()
  await aviso.waitFor({ timeout: 10000 })
  check(
    'espaçamento: «Desfazer» repõe o valor e os voos, e a frase sai',
    (await espacamento()) === 100 && (await voos()) === antes && (await frase.count()) === 0,
    `${await espacamento()} m, ${await voos()} voos`,
  )

  // a falta do DSM: sem âmbar, fora da contagem, com a ligação ao sítio onde se importa
  const dsm = lista.locator('[data-code="mag-bare-terrain"], [data-code="mag-coarse-terrain"]')
  const avisosDitos = Number(
    /(\d+) avisos?/.exec(await page.getByTestId('preflight-verdict').innerText())?.[1],
  )
  check(
    'sugestão: a do DSM está à vista e não conta como aviso',
    (await dsm.isVisible()) &&
      (await dsm.getAttribute('data-level')) === 'info' &&
      avisosDitos === (await lista.locator('li[data-level="warn"]').count()),
    `${avisosDitos} avisos`,
  )
  await dsm.getByRole('button', { name: 'Carregar DSM' }).click()
  await page.waitForTimeout(400)
  check(
    'sugestão: «Carregar DSM» abre a fonte do relevo, onde se importa',
    (await lista.count()) === 0 &&
      (await page
        .getByRole('button', { name: /Importar MDT/ })
        .first()
        .isVisible()),
  )
  await closeDrawer(page)
  await abrir()
  await aviso.getByRole('button', { name: 'Alterar altura' }).click()
  check(
    'espaçamento: «Alterar altura» abre o cartão 3 e não muda nada',
    (await page
      .getByTestId('card-voo')
      .locator(':scope > h3 > button')
      .getAttribute('aria-expanded')) === 'true' && (await espacamento()) === 100,
  )

  await page.setViewportSize({ width: 360, height: 800 })
  await page.waitForTimeout(400)
  await abrir()
  const estreito = await lista.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const tapado = ['[data-testid="preflight-verdict"]', 'button'].filter((s) => {
      const q = el.querySelector(s).getBoundingClientRect()
      return !el.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2))
    })
    const baixos = [...el.querySelectorAll('button')].filter((b) => {
      const h = b.getBoundingClientRect().height
      return h > 0 && h < 43.5
    })
    return { dentro: r.left >= 0 && r.right <= innerWidth, tapado, baixos: baixos.length }
  })
  check(
    'a 360 px: a lista cabe no ecrã, com o estado e o ✕ à vista e os botões a 44 px',
    estreito.dentro && estreito.tapado.length === 0 && estreito.baixos === 0,
    JSON.stringify(estreito),
  )
  check('espaçamento: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
