import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { proposeAndWait, zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, escolherDivisao, opcaoDivisao } from '../apoio/painel.mjs'
import { toLL } from '../fixtures.mjs'

// Planear por baterias (#177): o cartão 4 diz os voos, o mínimo e os hectares
// por bateria; «Comparar divisões» planeia cada divisão pelo motor (os voos
// têm de ser os que a aplicação dá ao escolhê-la) e escolher uma é um passo do
// Ctrl+Z. Com os conjuntos e os recarregados por dia, os dias vêem-se no
// cartão, na operação do dia e no relatório.
scenario('baterias-da-divisao', async () => {
  const geojson = join(OUT, 'baterias-area.geojson')
  const cantos = [toLL(0, 0), toLL(1900, 0), toLL(1900, 1000), toLL(900, 1400), toLL(0, 1100)]
  writeFileSync(geojson, JSON.stringify({ type: 'Polygon', coordinates: [[...cantos, cantos[0]]] }))
  const { page, errors } = await openMission({ area: geojson, dem: false })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await exportReady(page)
  await abrirNoPainel(page, 'divisao')
  const caixa = page.getByTestId('split-batteries')
  const tabela = page.getByTestId('split-comparison')
  const minimo = async () => {
    await page.waitForFunction(
      () => document.querySelector('[data-testid="split-batteries"]')?.dataset.min !== '',
      null,
      { timeout: 10000 },
    )
    return Number(await caixa.getAttribute('data-min'))
  }
  const min = await minimo()
  // o mínimo e os hectares por bateria estão no «?» do resultado
  await caixa.getByRole('button', { name: 'Explicação: Baterias da divisão' }).click()
  check(
    'baterias: sem divisão, diz que não cabe numa e o mínimo da área',
    min > 1 &&
      /^1 voo\n/.test(await caixa.innerText()) &&
      /^A missão excede os [\d.]+ min de tempo útil da bateria\.$/.test(
        await page.getByTestId('split-over').innerText(),
      ) &&
      /^Mínimo de \d+ baterias · até [\d.]+ ha por bateria\.$/.test(
        await page.getByTestId('split-figures').innerText(),
      ),
    await caixa.innerText(),
  )
  const comparar = async () => {
    await page.getByTestId('split-compare-box').locator('h4 > button').click()
    await page.waitForFunction(
      () =>
        document.querySelector('[data-testid="split-comparison"]')?.getAttribute('aria-busy') ===
        'false',
      null,
      { timeout: 30000 },
    )
    return page
      .getByTestId('split-option')
      .evaluateAll((els) => els.map((e) => ({ ...e.dataset, texto: e.innerText })))
  }
  const linhas = await comparar()
  check(
    'baterias: compara as linhas e a bateria, nenhuma abaixo do mínimo',
    linhas.map((l) => l.mode).join() === 'lines,battery' &&
      linhas.every((l) => Number(l.over) > 0 || Number(l.flights) >= min),
    linhas.map((l) => l.texto.replace(/\s+/g, ' ')).join(' | '),
  )
  // escolher cada uma: os voos do plano são os que a comparação disse
  for (const l of linhas) {
    await page.locator(`[data-testid="split-option"][data-mode="${l.mode}"] button`).click()
    await page.waitForTimeout(700)
    const n = await page.getByTestId('block-row').count()
    const uso = await page
      .locator(`[data-testid="split-option"][data-mode="${l.mode}"]`)
      .innerText()
    check(
      `baterias: escolher «${l.mode}» num clique dá os voos comparados`,
      n === Number(l.flights) && /Em uso/.test(uso) && (await minimo()) === min,
      `${n} voos, ${l.flights} comparados · ${uso.replace(/\s+/g, ' ')}`,
    )
  }
  await page.screenshot({ path: join(OUT, 'baterias-comparar.png') })
  await caixa.scrollIntoViewIfNeeded()
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(500)
  await caixa.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'baterias-comparar-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  const desfazer = async () => {
    await page.evaluate(() => document.activeElement?.blur())
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(500)
  }
  const escolhida = async (nome) =>
    nome === 'Linhas'
      ? opcaoDivisao(page, nome).isChecked()
      : (await opcaoDivisao(page, nome).getAttribute('aria-pressed')) === 'true'
  await desfazer()
  const antes = await escolhida('Linhas')
  await desfazer()
  check(
    'baterias: Ctrl+Z desfaz cada escolha, até sem divisão',
    antes && (await escolhida('Voo único')),
    `${antes} ${await escolhida('Voo único')}`,
  )
  // o que muda o plano apaga a comparação, que se pede outra vez
  const useful = page.getByTestId('mission-useful')
  await useful.fill('20')
  await useful.press('Tab')
  await page.waitForTimeout(300)
  check(
    'baterias: mudar o tempo útil apaga a comparação',
    (await tabela.count()) === 0 && (await page.getByTestId('split-compare').isVisible()),
  )

  // sem os dois números não se fala em dias
  await escolherDivisao(page, 'Bateria')
  await page.waitForTimeout(700)
  await proposeAndWait(page)
  await zonesReady(page)
  await abrirNoPainel(page, 'divisao')
  const configurar = async (campos) => {
    await page.getByTestId('open-settings').click()
    const dlg = page.getByRole('dialog', { name: /Configuração/ })
    const tb = dlg.locator('li[data-battery-id="TB60"]')
    for (const [campo, v] of campos) {
      await tb.locator(`input[id$="-${campo}"]`).fill(v)
      await tb.locator(`input[id$="-${campo}"]`).press('Tab')
    }
    await page.waitForTimeout(200)
    await page.screenshot({ path: join(OUT, 'baterias-configuracao.png') })
    await dlg
      .getByRole('button', { name: /^Fechar$/ })
      .last()
      .click()
    await page.waitForTimeout(400)
  }
  const n = await page.getByTestId('block-row').count()
  await configurar([['count', '3']])
  check(
    'dias: só com os conjuntos, não se diz nada sobre dias',
    n > 5 && !/dias?\b/.test((await caixa.innerText()).split('\n')[0]),
    `${n} voos · ${await caixa.innerText()}`,
  )
  await configurar([['recharged', '2']])
  const dias = Math.ceil(n / 5)
  check(
    'dias: com os recarregados, o cartão diz os dias',
    (await caixa.innerText()).includes(`${dias} dias`),
    await caixa.innerText(),
  )
  await abrirNoPainel(page, 'resumo')
  const nota = await page.getByTestId('sets-note').innerText()
  const metricas = await page.getByTestId('stats-sets').innerText()
  check(
    'dias: a nota dos conjuntos e as métricas usam a mesma capacidade',
    nota.includes(`cabem 5 por dia`) &&
      nota.includes(`são ${dias} dias`) &&
      metricas.includes(`${n} necessários · 5 por dia`),
    `${nota} | ${metricas}`,
  )
  await page.screenshot({ path: join(OUT, 'baterias-metricas.png') })
  await page.getByTestId('day-open').click()
  const painel = page.getByTestId('day-panel')
  await painel.waitFor({ timeout: 5000 })
  const cabecas = await painel.getByTestId('day-heading').allInnerTexts()
  const voos = cabecas.map((x) => Number(/(\d+) voos?/.exec(x)?.[1] ?? 0))
  check(
    'dias: a operação do dia reparte os voos, cinco por dia no máximo',
    cabecas.length === dias &&
      voos.every((v) => v >= 1 && v <= 5) &&
      voos.reduce((a, b) => a + b, 0) === n &&
      new RegExp(`Total dos ${dias} dias`).test(await painel.innerText()),
    cabecas.join(' | '),
  )
  await page.screenshot({ path: join(OUT, 'baterias-dias.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'baterias-dias-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  await painel.getByRole('button', { name: 'Fechar a operação do dia' }).click()
  await page.getByRole('button', { name: /^(Relatório|Report)$/ }).click()
  const rel = page.getByTestId('report-days')
  await rel.waitFor({ timeout: 20000 })
  const noRelatorio = await rel.locator('li').allInnerTexts()
  check(
    'dias: o relatório diz os mesmos dias',
    noRelatorio.map((x) => x.replace(/\s+/g, ' ').trim()).join() ===
      cabecas.map((x) => x.replace(/\s+/g, ' ').trim()).join(),
    noRelatorio.join(' | '),
  )
  await rel.scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'baterias-relatorio.png') })
  check('baterias: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
