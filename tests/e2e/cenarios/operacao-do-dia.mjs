import { proposeAndWait, zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure } from '../apoio/painel.mjs'
import { gravarProjecto, savedProject } from '../apoio/projecto.mjs'
import { comDisposicao } from '../../lib/disposicao.mjs'

// A operação do dia: com a área dividida em voos e as bases marcadas, o
// botão «Operação do dia», por baixo das métricas, abre à direita do mapa o
// painel do dia de campo — os conjuntos, o tempo total e o voo mais longo
// (os números das métricas), o voo seguinte e uma linha por voo, pela ordem
// de voo —, com as métricas e o painel de parâmetros recolhidos. Feito é o
// voo com a «Hora fim» no registo de voos da checklist: «Marcar feito»
// escreve-a lá (com as linhas do plano, como «Importar blocos do plano»),
// desmarcar apaga-a, o que a checklist escreve vê-se no painel, e abrir e
// fechar o painel não grava nada.
const CHECKLIST_KEYS = (page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('dji-mission-planner:checklist'))
      .map((k) => [k, localStorage.getItem(k)]),
  )
scenario('operacao-do-dia', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { split: 'Bateria' })
  check(
    'operação: sem bases, não há operação do dia',
    (await page.getByTestId('block-row').count()) > 1 &&
      (await page.getByTestId('day-open').count()) === 0,
  )
  await proposeAndWait(page)
  await zonesReady(page)
  const voos = await page
    .getByTestId('block-row')
    .evaluateAll((els) => els.map((e) => e.dataset.flight))
  const n = voos.length
  const abre = page.getByTestId('day-open')
  await abre.waitFor({ timeout: 20000 })
  const total = (await page.getByTestId('stats-total').locator('[data-tone]').innerText()).trim()
  const longo = (await page.getByTestId('stats-longest').locator('[data-tone]').innerText())
    .trim()
    .split(/\s/)[0]
  check(
    'operação: o botão, por baixo das métricas, diz os voos e o tempo total delas',
    (await abre.innerText()).includes(`${n} voos · ${total}`),
    `${await abre.innerText()} · ${n} voos · ${total}`,
  )
  // abrir e fechar não grava nada no registo da checklist
  const antes = await CHECKLIST_KEYS(page)
  await abre.click()
  const painel = page.getByTestId('day-panel')
  await painel.waitFor({ timeout: 5000 })
  const fechar = painel.getByRole('button', { name: 'Fechar a operação do dia' })
  check(
    'operação: abre à direita do mapa, com o foco no fechar, sem as métricas e sem o painel de parâmetros',
    (await fechar.evaluate((e) => e === document.activeElement)) &&
      (await page.getByTestId('stats-panel').count()) === 0 &&
      !(await page.getByTestId('card-missao').isVisible()) &&
      (await page.getByTestId('panel-toggle').getAttribute('aria-expanded')) === 'false' &&
      (await page.locator('.leaflet-container').boundingBox()).x +
        (await page.locator('.leaflet-container').boundingBox()).width <=
        (await painel.boundingBox()).x + 1,
  )
  const linhas = painel.getByTestId('day-row')
  const ordem = await linhas.evaluateAll((els) => els.map((e) => e.dataset.flight))
  check(
    'operação: uma linha por voo, pela ordem de voo do painel da área',
    ordem.join(' ') === voos.join(' '),
    ordem.join(' '),
  )
  check(
    'operação: os conjuntos, o tempo total e o voo mais longo são os das métricas',
    (await painel.getByTestId('day-sets').innerText()).includes(String(n)) &&
      (await painel.getByTestId('day-total').innerText()).includes(total) &&
      (await painel.getByTestId('day-longest').innerText()).includes(longo),
    `${total} · ${longo}`,
  )
  check(
    'operação: o voo seguinte é o primeiro, e o mapa marca-o',
    (await painel.getByTestId('day-next').getAttribute('data-flight')) === voos[0] &&
      new RegExp(`A seguir · base [A-Z]+ · ${voos[0]}`).test(
        await page.locator('.day-focus-label').innerText(),
      ),
  )
  // o nome de cada botão começa pelo que ele mostra (WCAG 2.5.3): «Ver no
  // mapa» e «Marcar feito» com o voo; na linha, a base, com a acção na dica
  const base0 = voos[0].split('-')[0]
  const seguinte = painel.getByTestId('day-next')
  check(
    'operação: «Ver no mapa» e «Marcar feito» chamam-se pelo que mostram, com o voo',
    (await seguinte
      .getByRole('button', { name: `Ver no mapa: voo ${voos[0]} (base ${base0})`, exact: true })
      .count()) === 1 &&
      (await seguinte
        .getByRole('button', { name: `Marcar feito: voo ${voos[0]}`, exact: true })
        .count()) === 1 &&
      (await linhas
        .first()
        .getByRole('button', { name: new RegExp(`^Base ${base0}\\s*\\d+ conjuntos?$`) })
        .getAttribute('title')) === `Ver no mapa: voo ${voos[0]} (base ${base0})`,
  )
  await page.keyboard.press('Escape')
  check(
    'operação: Esc fecha, o foco volta ao botão, e as métricas e o painel voltam',
    (await painel.count()) === 0 &&
      (await abre.evaluate((e) => e === document.activeElement)) &&
      (await page.getByTestId('stats-panel').count()) === 1 &&
      (await page.getByTestId('card-missao').isVisible()),
  )
  check(
    'operação: abrir e fechar não grava nada no registo de voos',
    JSON.stringify(await CHECKLIST_KEYS(page)) === JSON.stringify(antes),
    JSON.stringify(antes).slice(0, 120),
  )
  // marcar o voo seguinte: a hora de fim no registo da checklist
  await abre.click()
  await painel.getByTestId('day-mark-next').click()
  const registo = async () => {
    const [[, v] = []] = await CHECKLIST_KEYS(page)
    return v ? (JSON.parse(v).voos ?? []) : []
  }
  let r = await registo()
  const hora = r.find((l) => l.n === voos[0])?.fim ?? ''
  check(
    'operação: «Marcar feito» escreve a hora na «Hora fim» do voo, com as linhas do plano',
    /^\d\d:\d\d$/.test(hora) &&
      r.map((l) => l.n).join(' ') === voos.join(' ') &&
      r.filter((l) => l.fim).length === 1,
    JSON.stringify(r).slice(0, 200),
  )
  check(
    'operação: o voo fica feito, o seguinte passa ao outro e o mapa marca-o com um visto',
    (await linhas.first().getAttribute('data-done')) === 'true' &&
      (await painel.getByTestId('day-next').getAttribute('data-flight')) === voos[1] &&
      new RegExp(`Feitos 1 de ${n}`).test(await painel.getByTestId('day-progress').innerText()) &&
      (await page.locator('.day-done-mark').count()) === 1,
    await painel.getByTestId('day-progress').innerText(),
  )
  // desmarcar na linha apaga a hora; marcar de novo volta a escrevê-la
  const caixa = linhas.first().getByRole('button', { name: `Marcar feito: voo ${voos[0]}` })
  await caixa.click()
  r = await registo()
  check(
    'operação: desmarcar apaga a «Hora fim» e o voo volta a ser o seguinte',
    (await caixa.getAttribute('aria-pressed')) === 'false' &&
      r.find((l) => l.n === voos[0])?.fim === '' &&
      (await painel.getByTestId('day-next').getAttribute('data-flight')) === voos[0],
  )
  await caixa.click()
  // «Ver no mapa» de outro voo: o rótulo dele no mapa
  await linhas
    .nth(2)
    .getByTitle(`Ver no mapa: voo ${voos[2]} (base ${voos[2].split('-')[0]})`)
    .click()
  await page.waitForTimeout(600)
  check(
    'operação: mostrar outro voo põe o rótulo dele no mapa',
    new RegExp(`Base [A-Z]+ · ${voos[2]}$`).test(
      (await page.locator('.day-focus-label').innerText()).trim(),
    ),
    await page.locator('.day-focus-label').innerText(),
  )
  const horaFim = (await registo()).find((l) => l.n === voos[0])?.fim ?? ''
  await fechar.click()
  // a checklist mostra a hora; apagada lá, o voo volta a estar por fazer
  await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
  await page.waitForTimeout(500)
  const campo = await page.evaluate(
    ({ voo, hora }) => {
      for (const tabela of document.querySelectorAll('table')) {
        const cols = [...tabela.querySelectorAll('thead th')].map((th) => th.textContent.trim())
        // a coluna do voo: «#», ou «Voo» com as linhas do plano
        const iN = cols.findIndex((c) => /^(#|Voo|Flight)$/.test(c))
        const iFim = cols.findIndex((c) => /^(Hora fim|End time)$/i.test(c))
        if (iN < 0 || iFim < 0) continue
        for (const tr of tabela.querySelectorAll('tbody tr')) {
          const celulas = [...tr.children]
          const fim = celulas[iFim]?.querySelector('input')
          if (celulas[iN]?.querySelector('input')?.value !== voo || !fim) continue
          fim.setAttribute('data-e2e-fim', '1')
          return fim.value === hora
        }
      }
      return false
    },
    { voo: voos[0], hora: horaFim },
  )
  check('operação: a checklist mostra a hora de fim no registo de voos', campo, horaFim)
  if (campo) {
    await page.locator('[data-e2e-fim]').fill('')
    await page.waitForTimeout(700)
  }
  await page.getByRole('button', { name: /Voltar ao planeador|Back to planner/ }).click()
  await page.waitForTimeout(500)
  await abre.click()
  check(
    'operação: a hora apagada na checklist deixa o voo por fazer no painel',
    (await painel.getByTestId('day-row').first().getAttribute('data-done')) === 'false' &&
      new RegExp(`Feitos 0 de ${n}`).test(await painel.getByTestId('day-progress').innerText()),
    await painel.getByTestId('day-progress').innerText(),
  )
  // o feito é do bloco voado, não do rótulo (#191): desligado o bloco, o
  // rótulo passa a outro, que fica por fazer, e o painel avisa; um registo
  // antigo, só com o rótulo, não conta até se confirmar
  const reabrir = async (celulas, semBloco) => {
    const p = await savedProject(page)
    await gravarProjecto(page, comDisposicao({ ...p, disabledTiles: celulas }))
    await page.evaluate((limpa) => {
      if (!limpa) return
      for (const c of Object.keys(localStorage)) {
        if (!c.startsWith('dji-mission-planner:checklist')) continue
        const g = JSON.parse(localStorage.getItem(c))
        for (const l of g.voos ?? []) delete l.bloco
        localStorage.setItem(c, JSON.stringify(g))
      }
    }, semBloco)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
    await abre.waitFor({ timeout: 20000 })
    await page.waitForTimeout(1500)
    await abre.click()
    await painel.waitFor({ timeout: 5000 })
  }
  const nFeitos = () => painel.locator('[data-testid="day-row"][data-done="true"]').count()
  // primeiro sem o MDT, que não se grava: a divisão fica a mesma ao reabrir
  await reabrir([], false)
  const total0 = await linhas.count()
  await painel.getByTestId('day-mark-next').click()
  const feitoAntes = (await registo()).find((l) => l.fim)
  await reabrir([feitoAntes.bloco.id - 1], false)
  const semVoo = painel.getByTestId('day-log-unmatched')
  check(
    'operação: desligado o bloco voado, nenhum outro fica feito, e o painel avisa do registo',
    (await nFeitos()) === 0 &&
      (await linhas.count()) === total0 - 1 &&
      (await semVoo.innerText()).includes(feitoAntes.n),
    `${await nFeitos()} feitos`,
  )
  await reabrir([], false)
  check(
    'operação: religado, o bloco volta a feito e o aviso sai',
    (await nFeitos()) === 1 && (await semVoo.count()) === 0,
  )
  await reabrir([], true)
  const porConfirmar = await nFeitos()
  await painel.getByTestId('day-log-confirm').click()
  check(
    'operação: um registo só com o rótulo conta depois de confirmado, com a mesma hora',
    porConfirmar === 0 &&
      (await nFeitos()) === 1 &&
      (await painel.getByTestId('day-log-label-only').count()) === 0 &&
      (await registo()).find((l) => l.n === feitoAntes.n)?.fim === feitoAntes.fim,
  )
  // «Painel», na barra dos modos, fecha a operação e mostra o painel
  await page.getByTestId('panel-toggle').click()
  check(
    'operação: o «Painel» da barra fecha a operação do dia e mostra o painel',
    (await painel.count()) === 0 && (await page.getByTestId('card-missao').isVisible()),
  )
  // num ecrã baixo (1024 × 768) com as métricas abertas, o botão da operação
  // fica com a sua altura por baixo do cartão: é o cartão que cede (rola)
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(400)
  const metricas = page.getByTestId('stats-toggle')
  if ((await metricas.getAttribute('aria-expanded')) !== 'true') await metricas.click()
  await page.waitForTimeout(300)
  const cartao = await page.getByTestId('stats-panel').boundingBox()
  const botao = await abre.boundingBox()
  check(
    'operação: num ecrã baixo, com as métricas abertas, o botão não encolhe e fica por baixo do cartão',
    botao.height >= 39.5 && cartao.y + cartao.height <= botao.y,
    `botão ${botao.height} px desde ${Math.round(botao.y)}; cartão até ${Math.round(cartao.y + cartao.height)}`,
  )
  check('operação: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
