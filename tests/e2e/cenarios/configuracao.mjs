import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'

// Configuração (equipamento): o tempo útil por conjunto de cada bateria
// alimenta a bateria da missão (selector e tempo útil por voo, que seguem a
// configuração até serem acertados à mão), sobrevive ao recarregar e vai e
// volta por ficheiro.
scenario('configuracao-equipamento', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  // a aeronave na secção «Missão»; a bateria da missão, na da divisão
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await abrirNoPainel(page, 'divisao')
  await page.getByRole('button', { name: 'Bateria', exact: true }).click()
  const batSel = page.getByTestId('mission-battery')
  const useful = page.getByTestId('mission-useful')
  check(
    'equipamento: M300 abre na TB60 com 25 min úteis',
    (await batSel.inputValue()) === 'TB60' && (await useful.inputValue()) === '25',
    `${await batSel.inputValue()} / ${await useful.inputValue()}`,
  )
  check(
    'equipamento: sem campo de reserva de regresso na divisão por bateria',
    (await page.getByText(/Reserva de regresso|Return reserve/).count()) === 0,
  )
  await batSel.selectOption('TB65')
  check('equipamento: TB65 escolhida dá 28 min úteis', (await useful.inputValue()) === '28')

  // abrir a configuração no botão do cabeçalho e mudar o tempo da TB65
  const gear = page.getByRole('button', { name: /^(Configuração|Settings)$/ }).first()
  await page.getByTestId('open-settings').click()
  const dlg = page.getByRole('dialog', { name: /Configuração|Settings/ })
  check(
    'equipamento: a configuração abre do cabeçalho, na aeronave da missão',
    (await dlg.isVisible()) &&
      (await gear.getAttribute('title')) !== null &&
      (await dlg
        .getByRole('tab', { name: 'DJI Matrice 300 RTK' })
        .getAttribute('aria-selected')) === 'true',
  )
  const tb65 = dlg.locator('li[data-battery-id="TB65"]')
  await tb65.locator('input[id$="-useful"]').fill('30')
  await tb65.locator('input[id$="-count"]').fill('3')
  await tb65.locator('input[id$="-count"]').press('Tab')
  // as quatro secções são separadores do índice: cada passo abre a sua
  const seccao = (nome) => dlg.getByRole('tab', { name: nome }).click()
  const AERONAVES = /^(Aeronaves e baterias|Aircraft and batteries)$/
  const DADOS = /^(Ficheiro e dados|File and data)$/
  const fechar = () =>
    dlg
      .getByRole('button', { name: /^(Fechar|Close)$/ })
      .last()
      .click()
  await fechar()
  await page.waitForTimeout(400)
  check(
    'equipamento: o selector e o tempo útil da missão seguem a configuração',
    (await batSel.inputValue()) === 'TB65' &&
      (await useful.inputValue()) === '30' &&
      /TB65 · 30 min/.test(await batSel.locator('option[value="TB65"]').innerText()),
    `${await useful.inputValue()}`,
  )
  // a nota dos conjuntos está no «Resumo e exportar»
  await abrirNoPainel(page, 'resumo')
  check(
    'equipamento: mais voos do que os 3 conjuntos dá a nota',
    await page.getByTestId('sets-note').isVisible(),
  )
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('dji-mission-planner:equipment') ?? 'null'),
  )
  const tb65Stored = stored?.aircraft?.M300RTK?.batteries?.find((b) => b.id === 'TB65')
  check(
    'equipamento: guardado no browser',
    tb65Stored?.usefulMin === 30 && tb65Stored?.count === 3 && tb65Stored?.estimated === false,
  )

  // acerto do dia na missão e volta ao valor da bateria (o campo confirma o
  // rascunho ao sair dele, no Enter ou 400 ms depois da última tecla)
  await abrirNoPainel(page, 'divisao')
  await useful.fill('26')
  await useful.press('Tab')
  await page.waitForTimeout(300)
  const reset = page.getByTestId('mission-useful-reset')
  check('equipamento: tempo útil acertado à mão mostra a reposição', await reset.isVisible())
  await reset.click()
  check('equipamento: repor volta ao tempo da bateria', (await useful.inputValue()) === '30')

  // exportar, estragar, importar de volta
  await page.getByTestId('open-settings').click()
  await seccao(DADOS)
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    dlg.getByRole('button', { name: /^(Exportar|Export)$/ }).click(),
  ])
  const file = join(OUT, 'equipamento-e2e.json')
  await dl.saveAs(file)
  const exported = JSON.parse(readFileSync(file, 'utf8'))
  check(
    'equipamento: o ficheiro exportado leva o marcador e o tempo da TB65',
    exported.kind === 'dji-mission-planner/equipment' &&
      exported.aircraft.M300RTK.batteries.find((b) => b.id === 'TB65')?.usefulMin === 30,
  )
  await seccao(AERONAVES)
  await tb65.locator('input[id$="-useful"]').fill('27')
  await tb65.locator('input[id$="-useful"]').press('Tab')
  await seccao(DADOS)
  const importInput = dlg.getByTestId('settings-import')
  await importInput.setInputFiles(fx.rect)
  check(
    'equipamento: um ficheiro que não é de equipamento dá o erro em português',
    /não é uma configuração de equipamento/.test(await dlg.getByRole('alert').innerText()),
  )
  await importInput.setInputFiles(file)
  await page.waitForTimeout(300)
  // a mensagem fica na secção do ficheiro; o tempo da TB65, na das aeronaves
  const importada = /importada|imported/.test(await dlg.getByRole('status').innerText())
  await seccao(AERONAVES)
  check(
    'equipamento: importar repõe a configuração exportada',
    (await tb65.locator('input[id$="-useful"]').inputValue()) === '30' && importada,
  )
  await fechar()

  // recarregar: equipamento e escolha da missão persistem
  await page.waitForTimeout(800) // autosave do projecto (debounce 500 ms)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page
    .locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
    .waitFor({ state: 'attached', timeout: 20000 })
  await page.waitForTimeout(800)
  check(
    'equipamento: recarregar mantém a TB65 com 30 min e a missão a segui-la',
    (await batSel.inputValue()) === 'TB65' &&
      (await useful.inputValue()) === '30' &&
      (await page.getByTestId('mission-useful-reset').count()) === 0,
    `${await batSel.inputValue()} / ${await useful.inputValue()}`,
  )

  // repor os valores por omissão pede confirmação (o tempo da TB65 lê-se na
  // secção das aeronaves, escondida enquanto se confirma)
  await page.getByTestId('open-settings').click()
  await seccao(DADOS)
  await dlg.getByRole('button', { name: /Repor valores por omissão|Restore defaults/ }).click()
  check(
    'equipamento: repor pede confirmação antes de apagar',
    (await tb65.locator('input[id$="-useful"]').inputValue()) === '30' &&
      (await dlg.getByRole('alertdialog').isVisible()),
  )
  await dlg.getByRole('button', { name: /^(Repor|Restore)$/ }).click()
  await fechar()
  check(
    'equipamento: valores por omissão repostos (TB65 28 min) e a missão segue',
    (await useful.inputValue()) === '28' && (await page.getByTestId('sets-note').count()) === 0,
  )
  check('equipamento: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Configuração em quatro secções com índice: cada separador mostra a sua
// secção e esconde as outras; as setas e o End andam no índice; os esquemas
// da zona e do piloto dizem os valores configurados.
scenario('configuracao-indice', async () => {
  const { page, errors } = await openMission({})
  await page.getByTestId('open-settings').click()
  const dlg = page.getByRole('dialog', { name: 'Configuração' })
  await dlg.waitFor({ timeout: 5000 })
  const indice = dlg.getByRole('tablist', { name: 'Secções da configuração' })
  const tab = (nome) => indice.getByRole('tab', { name: nome, exact: true })
  const nomes = ['Aeronaves e baterias', 'Zona de descolagem', 'Piloto', 'Ficheiro e dados']
  const contagens = await Promise.all(nomes.map((n) => tab(n).count()))
  const vis = (sel) => dlg.locator(sel).isVisible()
  check(
    'configuração: quatro secções no índice, a primeira aberta e as outras escondidas',
    contagens.every((n) => n === 1) &&
      (await tab('Aeronaves e baterias').getAttribute('aria-selected')) === 'true' &&
      (await vis('#set-vlos')) &&
      !(await vis('#set-zone-radius')) &&
      !(await vis('#set-eye-height')),
    contagens.join(','),
  )
  await tab('Zona de descolagem').click()
  const raio = dlg.locator('#set-zone-radius')
  await raio.fill('150')
  await raio.press('Tab')
  check(
    'configuração: a secção da zona, com o raio no esquema do mapa',
    (await tab('Zona de descolagem').getAttribute('aria-selected')) === 'true' &&
      !(await vis('#set-vlos')) &&
      /Raio pedido \(150 m\), a tracejado quando foi reduzido/.test(await dlg.innerText()),
  )
  // teclado: a seta para baixo passa ao Piloto, o End ao Ficheiro e dados
  await tab('Zona de descolagem').focus()
  await page.keyboard.press('ArrowDown')
  const piloto =
    (await tab('Piloto').getAttribute('aria-selected')) === 'true' &&
    (await vis('#set-eye-height')) &&
    /Linha de vista, dos olhos \(1\.7 m\)/.test(await dlg.innerText())
  await page.keyboard.press('End')
  check(
    'configuração: as setas e o End andam no índice (Piloto, Ficheiro e dados)',
    piloto &&
      (await tab('Ficheiro e dados').getAttribute('aria-selected')) === 'true' &&
      (await tab('Ficheiro e dados').evaluate((e) => e === document.activeElement)) &&
      (await dlg.getByRole('button', { name: /^Exportar$/ }).isVisible()) &&
      (await dlg.getByRole('button', { name: 'Limpar a cache do relevo' }).isVisible()),
  )
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  const guardado = await page.evaluate(
    () => JSON.parse(localStorage.getItem('dji-mission-planner:equipment') ?? 'null')?.zoneRadiusM,
  )
  check(
    'configuração: o raio fica guardado e Esc fecha a janela',
    guardado === 150 && (await dlg.count()) === 0,
    `${guardado}`,
  )
  check('configuração: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
