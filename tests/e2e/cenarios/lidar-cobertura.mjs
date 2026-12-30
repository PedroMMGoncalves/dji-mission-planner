import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { headerExport } from '../apoio/exportar.mjs'
import { bodyText, openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  closeDrawer,
  CROSS,
  escolherDivisao,
  label,
  openDrawer,
  pillText,
  semBloqueio,
  TF,
  semSeguirTerreno,
} from '../apoio/painel.mjs'

/* ---- cobertura e densidade do LiDAR sobre o relevo (#175, #176) --------- */
// Um cabeço de 30 m no meio da área, com a L3 a 50 m e 50 %: a faixa não
// chega à linha seguinte. O preflight bloqueia, e cada um dos dois botões
// resolve de facto; o de apertar diz os voos que custa, e são os que ficam.
scenario('lidar-cobertura-e-densidade', async () => {
  const { page, errors } = await openMission({ area: fx.knoll, demFile: fx.demKnoll })
  await semSeguirTerreno(page)
  await abrirNoPainel(page, 'missao')
  const cartao = page.getByTestId('card-missao')
  await cartao
    .locator('select')
    .filter({ has: page.locator('option[value="M400"]') })
    .first()
    .selectOption('M400')
  await cartao.getByTestId('area-payload').selectOption('L3')
  const fotos = cartao.getByTestId('l3-photo-overlap')
  await fotos.fill('60')
  await fotos.press('Enter')
  await abrirNoPainel(page, 'divisao')
  await escolherDivisao(page, 'Linhas')
  await abrirNoPainel(page, 'voo')
  const voo = page.getByTestId('card-voo')
  const campo = (re) => voo.locator('label').filter({ hasText: re }).locator('input').first()
  const escrever = async (loc, v) => {
    await loc.fill(String(v))
    await loc.press('Enter')
    await page.waitForTimeout(700)
  }
  const lateral = campo(/Sobreposição lateral|Side overlap/)
  await escrever(campo(/^Altura|^Height/), 50)
  await escrever(lateral, 50)
  const voos = async () =>
    Number(/\d+/.exec(await page.getByTestId('stats-flights').innerText())?.[0] ?? 0)
  const densidade = async (id) => (await page.getByTestId(id).innerText()).replace(/\s+/g, ' ')

  const pastilha = page.getByTestId('preflight-pill')
  const lista = page.getByTestId('preflight-list')
  const item = lista.locator('[data-code="lidar-gap"]')
  const abrir = async () => {
    if ((await pastilha.getAttribute('aria-expanded')) !== 'true') await pastilha.click()
    await page.waitForTimeout(600)
  }
  await abrir()
  const botoes = item.getByTestId('preflight-action')
  const texto = await item.innerText()
  check(
    'LiDAR: chão por varrer bloqueia a exportação, com o sítio e dois botões',
    /Falta cobertura LiDAR|LiDAR coverage is missing/.test(texto) &&
      (await botoes.count()) === 2 &&
      !(await headerExport(page).isEnabled()),
    texto.replace(/\n/g, ' | '),
  )
  await page.screenshot({ path: join(OUT, 'lidar-cobertura.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'lidar-cobertura-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })

  const antes = await voos()
  const minimo = await densidade('stats-density-min')
  const rotulo = await botoes.nth(1).innerText()
  const [, depois, agora] = /\((\d+) (?:voos|flights), (?:agora|now) (\d+)\)/.exec(rotulo) ?? []
  await botoes.nth(1).click()
  await page.waitForTimeout(900)
  check(
    'LiDAR: apertar as linhas tira o bloqueio e dá os voos que o botão dizia',
    Number(agora) === antes &&
      (await voos()) === Number(depois) &&
      (await lista.locator('[data-code^="lidar-gap"], [data-code="lidar-overlap-low"]').count()) ===
        0 &&
      Number(await lateral.inputValue()) > 50 &&
      semBloqueio(await pillText(page)),
    `${rotulo}: ${antes} → ${await voos()}, ${await lateral.inputValue()} %, ${await pillText(page)}`,
  )
  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(900)
  await abrir()
  check(
    'LiDAR: o Ctrl+Z repõe a sobreposição, e o bloqueio volta',
    (await lateral.inputValue()) === '50' && (await item.count()) === 1,
  )
  await botoes.nth(0).click()
  await page.waitForTimeout(1200)
  check(
    'LiDAR: «Seguir o terreno» também o tira, com as mesmas linhas',
    (await label(page, TF).isChecked()) &&
      (await item.count()) === 0 &&
      (await lateral.inputValue()) === '50' &&
      semBloqueio(await pillText(page)),
    await pillText(page),
  )
  await pastilha.click()

  // a densidade: com chão por varrer não há mínimo; a seguir o terreno, vai de uma faixa a duas
  const extremos = (s) => (s.match(/\d+/g) ?? []).map(Number).filter((n) => n > 2)
  const [loTf, hiTf] = extremos(await densidade('stats-density-min'))
  check(
    'LiDAR: sem a sobreposição mínima não há densidade mínima; a seguir o terreno há um intervalo',
    /sobreposição desce de 20 %/.test(minimo) && loTf > 20 && hiTf > loTf && hiTf / loTf < 2.5,
    `${minimo} → ${await densidade('stats-density-min')}`,
  )
  const media = extremos(await densidade('stats-density'))[0]
  await openDrawer(page, 'voo')
  await label(page, CROSS).check()
  await closeDrawer(page)
  await page.waitForTimeout(900)
  const dupla = extremos(await densidade('stats-density'))[0]
  // cada passagem tem a sua média: as faixas caem noutros sítios da área
  check(
    'LiDAR: em dupla grelha a densidade conta as duas',
    Math.abs(dupla / (2 * media) - 1) < 0.02,
    `${media} → ${dupla}`,
  )
  await openDrawer(page, 'voo')
  await label(page, CROSS).uncheck()
  await closeDrawer(page)
  await page.waitForTimeout(700)

  // a densidade pretendida: propõe, e só o botão a aplica
  const pretendida = page.getByTestId('lidar-density-wanted')
  await escrever(pretendida, 900)
  await page.getByTestId('lidar-density-apply').waitFor({ timeout: 30000 })
  const proposta = await page.getByTestId('lidar-density-proposal').innerText()
  const naoMudou = (await lateral.inputValue()) === '50'
  await page.getByTestId('lidar-density-apply').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(OUT, 'lidar-densidade.png') })
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(OUT, 'lidar-densidade-1024.png') })
  await page.setViewportSize({ width: 1500, height: 950 })
  const [, prometidos] = /\((\d+) (?:voos|flights)/.exec(proposta) ?? []
  await page.getByTestId('lidar-density-apply').press('Enter')
  await page.waitForTimeout(1000)
  check(
    'LiDAR: com o teclado, «Aplicar» deixa o foco na densidade pretendida',
    await pretendida.evaluate((el) => el === document.activeElement),
  )
  const dada = extremos(await densidade('stats-density'))[0]
  check(
    'LiDAR: a densidade pretendida propõe sem mudar nada, e o botão dá-a com os voos ditos',
    naoMudou && dada >= 900 && (await voos()) === Number(prometidos),
    `${proposta} → ${dada} pts/m², ${await voos()} voos`,
  )
  // o relatório diz os mesmos números
  const [m, mn] = [await densidade('stats-density'), await densidade('stats-density-min')]
  await page.getByRole('button', { name: /^(Relatório|Report)$/ }).click()
  await page.waitForTimeout(1500)
  const relatorio = (await bodyText(page)).replace(/\s+/g, ' ')
  const valor = (s) => /[\d–-]+ pts\/m²/.exec(s)?.[0] ?? '?'
  check(
    'LiDAR: o relatório leva a mesma densidade das métricas',
    relatorio.includes(valor(m)) && relatorio.includes(valor(mn)),
    `${valor(m)}; ${valor(mn)}`,
  )
  check('LiDAR: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
