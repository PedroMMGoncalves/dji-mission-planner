import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { basePin } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { porCima } from '../apoio/janelas.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { abrirNoPainel, opcaoDivisao, outraDivisao, undo } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Voos marcados feitos e um parâmetro mudado (#279): a mesma pergunta da área, uma por
// gesto, com o que se perde; «Cancelar» repõe também o que o campo mostra, e o foco.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
const abrir = (mais = {}) =>
  comProjecto(
    { area: fx.rect, dem: false },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      ring: caixa(0, 0, 1200, 800),
      areaOrigin: 'draw',
      params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
      split: { mode: 'tiles', tileSize: 400 },
      bases: [{ id: 'a', label: 'A', point: toLL(600, 400), radiusM: null }],
      ...mais,
    },
  )

/** O que os cenários lêem e fazem na página; o painel do dia está no lugar do dos parâmetros. */
async function preparar(page) {
  const dia = page.getByTestId('day-panel')
  /** Faz `fn` com o painel do dia aberto, e fecha-o. */
  const noDia = async (fn) => {
    await page.getByTestId('day-open').click()
    await dia.waitFor({ timeout: 5000 })
    const out = await fn()
    await dia
      .getByRole('button', { name: /^Fechar/ })
      .first()
      .click()
    await dia.waitFor({ state: 'detached', timeout: 5000 })
    return out
  }
  const janela = page.getByTestId('flown-marks-dialog')
  // as perguntas que se abriram desde o início, também as que se fechassem logo
  await page.evaluate(() => {
    window.__perguntas = 0
    let aberta = false
    new MutationObserver(() => {
      const ha = Boolean(document.querySelector('[data-testid="flown-marks-dialog"]'))
      if (ha && !aberta) window.__perguntas += 1
      aberta = ha
    }).observe(document.body, { childList: true, subtree: true })
  })
  return {
    janela,
    feitos: () => noDia(() => dia.locator('[data-testid="day-row"][data-done="true"]').count()),
    marcar: (n) =>
      noDia(async () => {
        for (let i = 0; i < n; i += 1) {
          await dia.getByTestId('day-mark-next').click()
          await page.waitForTimeout(250)
        }
      }),
    /** O projecto, sem a hora a que se gravou. */
    gravado: async () => {
      await page.waitForTimeout(700)
      const { savedAt: _hora, ...p } = await savedProject(page)
      return JSON.stringify(p)
    },
    perguntas: () => page.evaluate(() => window.__perguntas),
    frase: async () => (await janela.innerText()).replace(/\s+/g, ' '),
    cancelar: async () => {
      await janela.getByRole('button', { name: 'Cancelar' }).click()
      await janela.waitFor({ state: 'detached', timeout: 5000 })
    },
    continuar: async () => {
      await janela.getByTestId('flown-marks-confirm').click()
      await janela.waitFor({ state: 'detached', timeout: 5000 })
      await page.waitForTimeout(800)
    },
  }
}
const comFoco = (loc) => loc.evaluate((e) => e === document.activeElement)

scenario('perder-voos-parametros', async () => {
  const { page, errors } = await abrir()
  const { janela, feitos, marcar, gravado, perguntas, frase, cancelar, continuar } =
    await preparar(page)
  const cartao = page.getByTestId('card-voo')
  const campo = (re) => cartao.locator('label', { hasText: re }).locator('input').first()

  /* ---- um modelo com outra altitude, gravado antes de haver voos feitos ---- */
  await abrirNoPainel(page, 'voo')
  const altitude = campo(/Altura acima da descolagem|Altura AGL/)
  await altitude.fill('80')
  await altitude.press('Tab')
  await abrirNoPainel(page, 'missao')
  await page.getByTestId('template-menu').click()
  await page.getByTestId('template-save').click()
  await page.keyboard.type('Outra altura')
  await page.keyboard.press('Enter')
  await page.getByTestId('template-saved').waitFor({ timeout: 5000 })
  await abrirNoPainel(page, 'voo')
  await altitude.fill('100')
  await altitude.press('Tab')
  await marcar(4)
  const antes = await gravado()
  check('parâmetros: quatro voos feitos, sem perguntas', (await feitos()) === 4)

  /* ---- a altitude ---- */
  await altitude.click()
  await altitude.press('Control+a')
  await page.keyboard.type('60', { delay: 80 })
  // mais do que a espera de um campo sem voos feitos (400 ms)
  await page.waitForTimeout(900)
  check(
    'altitude: a meio da escrita nem se pergunta nem se aplica',
    (await perguntas()) === 0 &&
      (await altitude.inputValue()) === '60' &&
      (await gravado()) === antes,
  )
  await page.keyboard.press('Enter')
  await janela.waitFor({ timeout: 5000 })
  const texto = await frase()
  await page.screenshot({ path: join(OUT, 'perder-voos-parametros.png') })
  check(
    'altitude: a pergunta diz o que se muda e os números',
    /Mudar «Altura acima da descolagem» põe 4 dos 4 voos feitos por voar\. Continuar\?/.test(texto),
    texto,
  )
  await cancelar()
  const focoVolta = await comFoco(altitude)
  check(
    'altitude, «Cancelar»: o campo com o valor antigo e o foco, o plano e as marcas iguais',
    (await altitude.inputValue()) === '100' &&
      focoVolta &&
      (await feitos()) === 4 &&
      (await gravado()) === antes,
    `${await altitude.inputValue()} · foco ${focoVolta}`,
  )
  await altitude.fill('60')
  await altitude.press('Tab')
  await continuar()
  check(
    'altitude, «Continuar»: muda, e as marcas saem',
    (await altitude.inputValue()) === '60' && (await feitos()) === 0,
    `${await altitude.inputValue()} · ${await feitos()} feitos`,
  )
  await undo(page)
  check(
    'altitude: um Ctrl+Z repõe o valor e as marcas, sem perguntar',
    (await altitude.inputValue()) === '100' &&
      (await feitos()) === 4 &&
      (await perguntas()) === 2 &&
      (await gravado()) === antes,
    `${await altitude.inputValue()} · ${await feitos()} feitos · ${await perguntas()} perguntas`,
  )

  /* ---- o que não perde nenhum ---- */
  const velocidade = campo(/Velocidade/)
  await velocidade.fill('8')
  await velocidade.press('Enter')
  await page.waitForTimeout(800)
  check(
    'a velocidade, em «Quadrícula», não perde voos: muda sem perguntar',
    (await perguntas()) === 2 &&
      (await savedProject(page)).params.speed === 8 &&
      (await feitos()) === 4,
  )
  await velocidade.fill('10')
  await velocidade.press('Enter')

  /* ---- o cursor da direcção ---- */
  const cursor = cartao.locator('input[type=range]').first()
  await cursor.scrollIntoViewIfNeeded()
  const b = await cursor.boundingBox()
  const arrastar = async () => {
    await page.mouse.move(b.x + b.width / 4, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 })
  }
  await arrastar()
  const meio = [await perguntas(), Number(await cursor.inputValue())]
  const pendente = cartao.getByTestId('angle-pending')
  const numero = cartao.locator('input[type=number][aria-label="Direcção das linhas (°)"]')
  const aArrastar = [Number(await numero.inputValue()), await pendente.innerText()]
  await page.screenshot({ path: join(OUT, 'cursor-por-aplicar.png') })
  check(
    'cursor: a arrastar, o número ao lado é o do cursor, e diz-se por aplicar',
    aArrastar[0] === meio[1] && aArrastar[1] === 'por aplicar' && (await gravado()) === antes,
    `${aArrastar} · cursor ${meio[1]}`,
  )
  await page.mouse.up()
  await janela.waitFor({ timeout: 5000 })
  const doCursor = await frase()
  check(
    'cursor: arrastado, só pergunta ao largar, e uma vez',
    meio[0] === 2 &&
      Math.abs(meio[1] - 180) < 10 &&
      (await perguntas()) === 3 &&
      /Mudar «Direcção das linhas» põe 4 dos 4/.test(doCursor),
    `${meio} · ${doCursor}`,
  )
  await cancelar()
  await page.waitForTimeout(500)
  check(
    'cursor, «Cancelar»: volta ao sítio, com o foco',
    (await cursor.inputValue()) === '90' &&
      (await comFoco(cursor)) &&
      (await perguntas()) === 3 &&
      Number(await numero.inputValue()) === 90 &&
      (await pendente.count()) === 0 &&
      (await gravado()) === antes,
    await cursor.inputValue(),
  )
  // toques rápidos nas setas: nenhum se perde, e a pergunta é uma, com o último valor
  const TOQUES = 12
  const tocar = async () => {
    for (let i = 0; i < TOQUES; i += 1) await page.keyboard.press('ArrowRight', { delay: 20 })
  }
  await tocar()
  const tocado = Number(await numero.inputValue())
  await janela.waitFor({ timeout: 5000 })
  const naPergunta = Number(await cursor.inputValue())
  await cancelar()
  check(
    'cursor: doze toques seguidos nas setas dão uma pergunta, e «Cancelar» repõe',
    tocado === 90 + TOQUES &&
      naPergunta === 90 + TOQUES &&
      (await cursor.inputValue()) === '90' &&
      (await gravado()) === antes,
    `${tocado}° antes da pergunta, ${naPergunta}° com ela`,
  )
  await tocar()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(900)
  check(
    'cursor: o Esc a meio dos toques volta ao valor, sem pergunta',
    (await cursor.inputValue()) === '90' && (await perguntas()) === 4,
  )
  await tocar()
  await janela.waitFor({ timeout: 5000 })
  await continuar()
  const em = Number(await cursor.inputValue())
  check('cursor: com «Continuar», ficam os doze', em === 90 + TOQUES, `${em}°`)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(500)
  check(
    'cursor: setas seguidas perguntam uma vez, e o foco volta a ele',
    (await perguntas()) === 5 && Number(await cursor.inputValue()) === em + 2,
    `${await perguntas()} perguntas · ${em}° → ${await cursor.inputValue()}°`,
  )
  await undo(page)
  check('cursor: o Ctrl+Z devolve as marcas', (await feitos()) === 4, String(await feitos()))
  // o que se andou antes de perguntar não está no histórico: repõe-se à mão
  await cursor.focus()
  while (Number(await cursor.inputValue()) > 90) await page.keyboard.press('ArrowLeft')
  await cursor.blur()

  /* ---- uma lista, a divisão e uma célula ---- */
  await abrirNoPainel(page, 'missao')
  const sensor = page.getByTestId('area-payload')
  await sensor.selectOption('MAPPER_PLUS')
  await janela.waitFor({ timeout: 5000 })
  const doSensor = await frase()
  await cancelar()
  check(
    'sensor: a lista volta ao que estava',
    /Mudar a aeronave ou o sensor põe 4 dos 4/.test(doSensor) &&
      (await sensor.inputValue()) === 'P1' &&
      (await gravado()) === antes,
    `${doSensor} · ${await sensor.inputValue()}`,
  )
  await abrirNoPainel(page, 'divisao')
  const linhas = opcaoDivisao(page, 'Linhas')
  await linhas.click()
  await janela.waitFor({ timeout: 5000 })
  const daDivisao = await frase()
  await cancelar()
  check(
    'divisão: «Cancelar» deixa a escolha antiga',
    /Mudar a divisão em voos põe 4 dos 4/.test(daDivisao) &&
      (await opcaoDivisao(page, 'Quadrícula').isChecked()) &&
      !(await linhas.isChecked()) &&
      (await outraDivisao(page).innerText()).trim() === 'Outra: Quadrícula' &&
      (await gravado()) === antes,
    daDivisao,
  )

  /* ---- um modelo ---- */
  const n0 = await perguntas()
  const aplicar = async () => {
    await abrirNoPainel(page, 'missao')
    await page.getByTestId('template-menu').click()
    await page.getByTestId('template-apply').filter({ hasText: 'Outra altura' }).first().click()
    await janela.waitFor({ timeout: 5000 })
  }
  await aplicar()
  const doModelo = await frase()
  await cancelar()
  check(
    'modelo: uma pergunta com o total, e cancelado nada muda',
    /Aplicar o modelo põe 4 dos 4/.test(doModelo) &&
      (await perguntas()) === n0 + 1 &&
      (await gravado()) === antes,
    doModelo,
  )
  await aplicar()
  await continuar()
  const comModelo = [(await savedProject(page)).params.altitude, await feitos()]
  await undo(page)
  check(
    'modelo, «Continuar»: aplica-se, e o Ctrl+Z devolve as marcas',
    String(comModelo) === '80,0' && (await feitos()) === 4 && (await perguntas()) === n0 + 2,
    `${comModelo} · ${await feitos()} feitos`,
  )

  /* ---- o nome da missão, que é o do registo ---- */
  const nome = page
    .getByTestId('card-missao')
    .locator('input[type=text], input:not([type])')
    .first()
  const eraNome = await nome.inputValue()
  await nome.fill('outra missao')
  await nome.press('Enter')
  await janela.waitFor({ timeout: 5000 })
  await cancelar()
  check(
    'nome da missão: «Cancelar» repõe o que lá estava',
    (await nome.inputValue()) === eraNome && (await feitos()) === 4,
    await nome.inputValue(),
  )
  // também no nome do cabeçalho, em que o foco volta ao botão
  await page.locator('#project-button').click()
  await page.getByRole('menuitem', { name: /Mudar o nome/ }).click()
  await page.keyboard.type('mais outra')
  await page.keyboard.press('Enter')
  await janela.waitFor({ timeout: 5000 })
  const focoNaJanela = await page.evaluate(() => document.activeElement.textContent)
  await cancelar()
  check(
    'nome da missão no cabeçalho: pergunta com o foco em «Cancelar», e fica o antigo',
    focoNaJanela === 'Cancelar' && (await nome.inputValue()) === eraNome,
    focoNaJanela,
  )
  check('parâmetros: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Numa divisão pelo tempo de voo com uma zona a contornar, a ida e a volta da base contam:
// a base arrastada muda os voos.
scenario('perder-voos-base', async () => {
  const { page, errors } = await abrir({
    holes: [caixa(300, 100, 700, 600)],
    split: { mode: 'battery', noFlyZones: [0] },
  })
  const { janela, feitos, marcar, gravado, perguntas, frase, cancelar, continuar } =
    await preparar(page)
  // o tempo útil passa a vir da Configuração, para a janela dela também o mudar
  const definicoes = page.getByTestId('settings')
  const util = definicoes.locator('input[id$="-useful"]').first()
  const abrirConfiguracao = async () => {
    await page.getByRole('button', { name: 'Configuração' }).first().click()
    await util.waitFor({ timeout: 5000 })
  }
  await abrirConfiguracao()
  await util.fill('9')
  await util.press('Tab')
  await page.keyboard.press('Escape')
  await definicoes.waitFor({ state: 'detached', timeout: 5000 })
  // a missão gravada trazia o tempo da bateria: passa a seguir o da Configuração
  await abrirNoPainel(page, 'divisao')
  await page.getByTestId('mission-useful-reset').click()
  await page.waitForTimeout(500)
  await marcar(4)
  const n = await feitos()
  const antes = await gravado()
  const base = basePin(page, 'A').first()
  await base.waitFor({ timeout: 10000 })
  const sitio = await base.boundingBox()
  await dragMarker(page, base, -120, 60)
  await janela.waitFor({ timeout: 5000 })
  const texto = await frase()
  const m = Number(/Mover a base põe (\d+) dos/.exec(texto)?.[1])
  await cancelar()
  await page.waitForTimeout(400)
  const volta = await base.boundingBox()
  const desvio = Math.hypot(volta.x - sitio.x, volta.y - sitio.y)
  check(
    'base arrastada: pergunta uma vez, e cancelada volta ao sítio',
    m > 0 && (await perguntas()) === 1 && desvio < 1 && (await gravado()) === antes,
    `${texto} · base a ${desvio.toFixed(1)} px`,
  )
  await dragMarker(page, base, -120, 60)
  await continuar()
  const depois = await feitos()
  await undo(page)
  check(
    'base, «Continuar»: perdem-se os que se disse, e o Ctrl+Z devolve-os',
    depois === n - m && (await feitos()) === n,
    `${n} − ${m} = ${depois}; desfeito, ${await feitos()}`,
  )

  /* ---- a Configuração: a pergunta por cima da janela ---- */
  await abrirConfiguracao()
  const eram = await perguntas()
  await util.fill('15')
  await util.press('Enter')
  await janela.waitFor({ timeout: 5000 })
  const daConfiguracao = await frase()
  const cancelarBotao = janela.getByRole('button', { name: 'Cancelar' })
  const porCimaDela = [
    await porCima(cancelarBotao),
    await porCima(janela.getByTestId('flown-marks-confirm')),
    !(await porCima(util)),
  ]
  // o Tab dá a volta à pergunta, sem sair para a janela de baixo
  const voltas = []
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Tab')
    voltas.push(await janela.evaluate((e) => e.contains(document.activeElement)))
  }
  await page.keyboard.press('Escape')
  await janela.waitFor({ state: 'detached', timeout: 5000 })
  check(
    'Configuração: pergunta por cima da janela, e o Esc só fecha a pergunta',
    /Mudar a Configuração põe/.test(daConfiguracao) &&
      !porCimaDela.includes(false) &&
      !voltas.includes(false) &&
      (await perguntas()) === eram + 1 &&
      (await definicoes.isVisible()) &&
      (await util.inputValue()) === '9' &&
      (await comFoco(util)),
    `${daConfiguracao} · por cima ${porCimaDela} · Tab ${voltas} · ${await util.inputValue()}`,
  )
  // com o rato, nos dois botões: um clique a sério no sítio em que estão
  const clicarEm = async (loc) => {
    const b = await loc.boundingBox()
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
    await page.waitForTimeout(500)
  }
  await util.fill('15')
  await util.press('Enter')
  await janela.waitFor({ timeout: 5000 })
  await clicarEm(cancelarBotao)
  const semPergunta = (await janela.count()) === 0
  check(
    'Configuração: «Cancelar» com o rato repõe o campo e devolve-lhe o foco, com a janela aberta',
    semPergunta &&
      (await definicoes.isVisible()) &&
      (await util.inputValue()) === '9' &&
      (await comFoco(util)),
    `fechou ${semPergunta}`,
  )
  await page.keyboard.press('Escape')
  await definicoes.waitFor({ state: 'detached', timeout: 5000 })
  check('Configuração: cancelada, os voos feitos ficam', (await feitos()) === n)
  check('base: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

// Depois de «Continuar» o foco volta ao campo, e o Ctrl+Z é o da aplicação enquanto não se
// escreve nele; a meio da escrita é o do campo.
scenario('desfazer-no-campo', async () => {
  const { page, errors } = await abrir()
  const { janela, feitos, marcar, gravado, continuar } = await preparar(page)
  await abrirNoPainel(page, 'voo')
  const cartao = page.getByTestId('card-voo')
  const altitude = cartao
    .locator('label', { hasText: /Altura acima da descolagem|Altura AGL/ })
    .locator('input')
    .first()
  await marcar(4)
  const antes = await gravado()
  await altitude.click()
  await altitude.press('Control+a')
  await page.keyboard.type('120')
  await page.keyboard.press('Enter')
  await janela.waitFor({ timeout: 5000 })
  await continuar()
  const mudou = [await altitude.inputValue(), await comFoco(altitude)]
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(1200)
  check(
    'altitude: logo a seguir a «Continuar», o Ctrl+Z no campo repõe o valor e as marcas',
    String(mudou) === '120,true' &&
      (await altitude.inputValue()) === '100' &&
      (await gravado()) === antes &&
      (await feitos()) === 4,
    `${mudou} → ${await altitude.inputValue()}`,
  )
  await altitude.focus()
  await page.keyboard.press('Control+y')
  // refazer volta a tirar as marcas, e pergunta
  await janela.waitFor({ timeout: 5000 })
  await continuar()
  await page.waitForTimeout(1200)
  const refeito = await altitude.inputValue()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(1200)
  check(
    'altitude: e o Ctrl+Y no campo refá-lo',
    refeito === '120' && (await altitude.inputValue()) === '100',
    refeito,
  )
  // a meio da escrita, as teclas são do campo: a área não muda
  await altitude.press('End')
  await page.keyboard.type('5')
  const escrito = await altitude.inputValue()
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(400)
  const desfeito = await altitude.inputValue()
  await altitude.press('Escape')
  await altitude.fill('100')
  await altitude.press('Tab')
  check(
    'altitude: a meio da escrita, o Ctrl+Z só desfaz o que se escreveu',
    escrito === '1005' && desfeito === '100' && (await gravado()) === antes,
    `${escrito} → ${desfeito}`,
  )

  const cursor = cartao.locator('input[type=range]').first()
  await cursor.scrollIntoViewIfNeeded()
  const b = await cursor.boundingBox()
  await page.mouse.move(b.x + b.width / 4, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 })
  await page.mouse.up()
  await janela.waitFor({ timeout: 5000 })
  await continuar()
  const angulo = [Number(await cursor.inputValue()), await comFoco(cursor)]
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(1200)
  check(
    'cursor do ângulo: logo a seguir a «Continuar», o Ctrl+Z repõe-no com as marcas',
    Math.abs(angulo[0] - 180) < 10 &&
      angulo[1] &&
      (await cursor.inputValue()) === '90' &&
      (await gravado()) === antes &&
      (await feitos()) === 4,
    `${angulo} → ${await cursor.inputValue()}`,
  )
  check('desfazer no campo: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
