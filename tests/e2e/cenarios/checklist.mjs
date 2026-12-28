import { readFileSync } from 'node:fs'
import { PORT, URL } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure } from '../apoio/painel.mjs'

// M3-U5: a checklist de campo era uma para todos os projectos e abria com a
// missão, a plataforma e os itens críticos da missão anterior.
scenario('checklist-por-projecto', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  const nameInput = page.getByPlaceholder(/nome-da-missao|mission-name/)
  const abrir = async () => {
    await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
    await page.waitForTimeout(500)
  }
  const voltar = async () => {
    await page.getByRole('button', { name: /Voltar ao planeador|Back to planner/ }).click()
    await page.waitForTimeout(300)
  }
  const campoMissao = () =>
    page
      .locator('label', { hasText: /Missão|Mission/ })
      .locator('input')
      .first()
  // com a checklist preenchida, mudar o nome pergunta por ela: aqui começa-se outra
  const mudarNome = async (nome) => {
    await nameInput.fill(nome)
    await nameInput.press('Tab')
    const pergunta = page.getByTestId('flown-marks-dialog')
    await pergunta.waitFor({ timeout: 10000 })
    const texto = await pergunta.innerText()
    await pergunta.getByRole('button', { name: 'Começar vazia', exact: true }).click()
    await pergunta.waitFor({ state: 'detached' })
    return texto
  }
  // o nome da missão está na secção «Missão» (que fica aberta ao voltar)
  await abrirNoPainel(page, 'missao')
  await nameInput.fill('corta-norte')
  await abrir()
  // os itens são caixas (role="checkbox"); a fase aberta é a dos críticos por fazer
  const item = page.locator('button.chk-item:visible').first()
  await item.click()
  check('checklist: o item fica marcado', (await item.getAttribute('aria-checked')) === 'true')
  check(
    'checklist: o campo da missão vem do planeador',
    (await campoMissao().inputValue()) === 'corta-norte',
  )
  // as fases em separadores: as setas mudam de fase (o foco segue) e só o
  // painel da escolhida se vê; um grupo fecha no título e esconde os itens
  await page.getByRole('tab', { name: 'Pré-campo', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  const tabDurante = page.getByRole('tab', { name: 'Durante', exact: true })
  check(
    'checklist: fases em separadores; a seta passa ao Durante e só o painel dele se vê',
    (await tabDurante.getAttribute('aria-selected')) === 'true' &&
      (await tabDurante.evaluate((e) => e === document.activeElement)) &&
      (await page.getByRole('tabpanel').count()) === 1 &&
      (await page.getByRole('tabpanel').getAttribute('aria-labelledby')) ===
        (await tabDurante.getAttribute('id')),
  )
  const grupo = page.getByRole('button', { name: 'Chegada ao local', exact: true })
  const itensDoGrupo = page.locator(`#${await grupo.getAttribute('aria-controls')}`)
  const abertoAntes = await grupo.getAttribute('aria-expanded')
  await grupo.click()
  check(
    'checklist: um grupo fecha no título (aria-expanded) e os itens escondem-se',
    abertoAntes === 'true' &&
      (await grupo.getAttribute('aria-expanded')) === 'false' &&
      !(await itensDoGrupo.isVisible()),
  )
  await grupo.click()
  await page.getByRole('tab', { name: 'Pré-campo', exact: true }).click()
  await page.waitForTimeout(700) // gravação
  // no papel vão as três fases, com os grupos abertos, e não só a do ecrã
  await page.emulateMedia({ media: 'print' })
  const noPapel = await page
    .locator('.chk-fase')
    .evaluateAll((els) =>
      els.map(
        (e) =>
          e.getBoundingClientRect().height > 100 &&
          [...e.querySelectorAll('.chk-itens')].every((u) => u.getBoundingClientRect().height > 0),
      ),
    )
  await page.emulateMedia({ media: null })
  check(
    'checklist: impressa, leva as três fases com todos os itens',
    noPapel.length === 3 && noPapel.every(Boolean),
    noPapel.join(),
  )
  // a checklist gravada e o JSON exportado com a forma de sempre (as mesmas
  // chaves, pela mesma ordem): a página nova é uma vista sobre os mesmos dados
  const gravado = JSON.parse(
    await page.evaluate(() => localStorage.getItem('dji-mission-planner:checklist:v1:corta-norte')),
  )
  check(
    'checklist: o registo gravado tem as chaves de sempre, pela mesma ordem',
    Object.keys(gravado).join() === 'missionName,savedAt,checked,missao,voos,gcps,notas' &&
      gravado.checked['pre.0.0'] === true &&
      Object.keys(gravado.missao).join() === 'operador,local,missao,plataforma,data' &&
      Object.keys(gravado.voos[0]).join() ===
        '_id,n,inicio,fim,previsto,duracao,baterias,area,imagens,sensor,meteo,obs' &&
      Object.keys(gravado.gcps[0]).join() === '_id,n,ident,lat,lon,alt,crs,metodo,incerteza,obs',
    JSON.stringify(gravado).slice(0, 200),
  )
  const [dlJson] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.getByRole('button', { name: /Exportar JSON|Export JSON/ }).click(),
  ])
  const exportado = JSON.parse(readFileSync(await dlJson.path(), 'utf8'))
  check(
    'checklist: o JSON exportado tem a forma de sempre (fases, itens e linhas)',
    /^checklist-corta-norte-\d{4}-\d{2}-\d{2}\.json$/.test(dlJson.suggestedFilename()) &&
      Object.keys(exportado).join() === 'idioma,missao,checklist,voos,gcps,notas,exportado_em' &&
      Object.keys(exportado.checklist).join() === 'pre,durante,pos' &&
      Object.keys(exportado.checklist.pre).join() === 'itens,concluidos,total' &&
      Object.keys(exportado.checklist.pre.itens[0]).join() === 'texto,concluido,critico' &&
      exportado.checklist.pre.itens[0].concluido === true &&
      exportado.checklist.pre.concluidos === 1 &&
      exportado.checklist.pre.total +
        exportado.checklist.durante.total +
        exportado.checklist.pos.total ===
        71 &&
      Object.keys(exportado.voos[0]).join() ===
        'n,inicio,fim,previsto,duracao,baterias,area,imagens,sensor,meteo,obs',
    `${dlJson.suggestedFilename()} ${['pre', 'durante', 'pos'].map((f) => exportado.checklist[f].total).join('+')} ${JSON.stringify(exportado).slice(0, 160)}`,
  )
  await voltar()
  const pergunta = await mudarNome('corta-sul')
  check(
    'checklist: mudar o nome com itens marcados pergunta se ela vai para o nome novo',
    /«corta-sul» ainda não tem/.test(pergunta) && /1 item marcado/.test(pergunta),
    pergunta.replace(/\s+/g, ' ').slice(0, 200),
  )
  await abrir()
  check(
    'checklist: outra missão abre com a sua própria checklist, por marcar',
    (await page.locator('button.chk-item:visible').first().getAttribute('aria-checked')) ===
      'false' && (await campoMissao().inputValue()) === 'corta-sul',
  )
  check(
    'checklist: sem faixa de outra missão (a chave é por missão)',
    (await page.getByTestId('checklist-other-mission').count()) === 0,
  )
  await voltar()
  await nameInput.fill('corta-norte')
  await abrir()
  check(
    'checklist: ao voltar à primeira missão os itens marcados voltam',
    (await page.locator('button.chk-item:visible').first().getAttribute('aria-checked')) === 'true',
  )
  await voltar()
  // a checklist antiga (versão anterior, sem chave de missão) é anunciada
  await page.evaluate(() =>
    localStorage.setItem(
      'dji-mission-planner:checklist:v1',
      JSON.stringify({
        missao: { missao: 'antiga-2026', data: '2026-10-14' },
        checked: { x: true },
      }),
    ),
  )
  await mudarNome('corta-este')
  await abrir()
  const faixa = page.getByTestId('checklist-other-mission')
  check(
    'checklist: a checklist antiga de outra missão é anunciada',
    (await faixa.count()) === 1 && /antiga-2026/.test(await faixa.innerText()),
  )
  await faixa.getByRole('button', { name: /Começar uma nova|Start a new one/ }).click()
  check(
    'checklist: começar uma nova tira a pergunta',
    (await page.getByTestId('checklist-other-mission').count()) === 0,
  )
  await voltar()
  await nameInput.fill('antiga-2026')
  const guardada = await page.evaluate(() =>
    ['', ':antiga-2026'].map(
      (k) => JSON.parse(localStorage.getItem(`dji-mission-planner:checklist:v1${k}`))?.checked,
    ),
  )
  check(
    'checklist: a antiga fica guardada, e na missão dela',
    guardada.every((c) => c?.x === true),
    JSON.stringify(guardada),
  )
  await abrir()
  check(
    'checklist: a missão antiga abre a sua, sem perguntar',
    (await page.getByTestId('checklist-other-mission').count()) === 0 &&
      (await campoMissao().inputValue()) === 'antiga-2026',
  )
  check('checklist: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

/* ---- o registo de voos com dois escritores ------------------------------
 * O planeador («Operação do dia») marca um voo feito escrevendo a «Hora fim»
 * na linha dele, na chave da checklist da missão. Com a checklist aberta
 * noutro separador, a gravação seguinte dela escrevia por cima das marcas;
 * voltar ao planeador logo a seguir a uma edição perdia-a; e importar os
 * blocos do plano depois de marcar repetia as linhas. */
scenario('checklist-registo-partilhado', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false, separadores: true })
  await abrirNoPainel(page, 'missao')
  await page.getByPlaceholder(/nome-da-missao|mission-name/).fill('registo-duplo')
  await configure(page, { split: 'Bateria' })
  const CHAVE = 'dji-mission-planner:checklist:v1:registo-duplo'
  const gravado = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), CHAVE)
  const abrir = async () => {
    await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
    await page.waitForTimeout(500)
  }
  const celula = (col, voo) => page.getByLabel(`${col} do voo ${voo}`, { exact: true })
  const espera = async (loc, valor) => {
    for (let i = 0; i < 30 && (await loc.inputValue()) !== valor; i++)
      await page.waitForTimeout(100)
    return (await loc.inputValue()) === valor
  }
  const importar = page.getByRole('button', { name: /Importar blocos do plano/ })
  await abrir()
  await importar.click()
  await page.waitForTimeout(700) // gravação
  const rotulos = ((await gravado())?.voos ?? []).map((l) => l.n)
  check(
    'registo partilhado: importar os blocos escreve uma linha por voo',
    rotulos.length >= 2 && new Set(rotulos).size === rotulos.length && rotulos.every(Boolean),
    rotulos.join(),
  )
  const [v1, v2] = rotulos

  // outro separador (o planeador) marca o 2.º voo: a hora entra logo aqui
  const outro = await page.context().newPage()
  await outro.route('**/*', (route) =>
    route.request().url().startsWith(`http://127.0.0.1:${PORT}/`)
      ? route.continue()
      : route.abort(),
  )
  await outro.goto(`${URL}schema/project-v3.schema.json`)
  const marcarNoOutro = (voo, hora) =>
    outro.evaluate(
      ([k, v, h]) => {
        const g = JSON.parse(localStorage.getItem(k))
        g.voos = g.voos.map((l) => (l.n === v ? { ...l, fim: h } : l))
        localStorage.setItem(k, JSON.stringify(g))
      },
      [CHAVE, voo, hora],
    )
  await marcarNoOutro(v2, '10:42')
  check(
    'registo partilhado: a hora marcada noutro separador aparece na checklist aberta',
    await espera(celula('Hora fim', v2), '10:42'),
  )
  // a edição seguinte da checklist grava a marca de lá e a sua
  await celula('Bateria(s)', v1).fill('B1')
  await page.waitForTimeout(700)
  let g = await gravado()
  const linhaDe = (voo) => g.voos.find((l) => l.n === voo)
  check(
    'registo partilhado: a gravação da checklist guarda a marca do planeador e a sua edição',
    linhaDe(v2).fim === '10:42' && linhaDe(v1).baterias === 'B1',
    JSON.stringify(g.voos.slice(0, 2)),
  )
  // duas escritas do planeador antes de a checklist gravar (marcar e logo
  // desmarcar o mesmo voo: um duplo clique em «Marcar feito»): fica por fazer
  const v3 = rotulos[2]
  await marcarNoOutro(v3, '10:50')
  await page.waitForTimeout(120)
  await marcarNoOutro(v3, '')
  await page.waitForTimeout(900)
  g = await gravado()
  check(
    'registo partilhado: marcar e desmarcar no planeador em menos de 400 ms deixa o voo por fazer',
    linhaDe(v3).fim === '' && (await celula('Hora fim', v3).inputValue()) === '',
    JSON.stringify(linhaDe(v3)),
  )

  // uma marca escrita sem aviso (o evento perdido): a checklist relê antes de
  // gravar, junta-a e mostra-a
  await page.evaluate(
    ([k, v]) => {
      const s = JSON.parse(localStorage.getItem(k))
      s.voos = s.voos.map((l) => (l.n === v ? { ...l, fim: '11:05' } : l))
      localStorage.setItem(k, JSON.stringify(s))
    },
    [CHAVE, v1],
  )
  await celula('Meteo', v2).fill('sol')
  await page.waitForTimeout(700)
  g = await gravado()
  check(
    'registo partilhado: antes de gravar relê a chave e junta a marca que não ouviu',
    linhaDe(v1).fim === '11:05' &&
      linhaDe(v1).baterias === 'B1' &&
      linhaDe(v2).meteo === 'sol' &&
      linhaDe(v2).fim === '10:42' &&
      (await espera(celula('Hora fim', v1), '11:05')),
    JSON.stringify(g.voos.slice(0, 2)),
  )
  // apagar uma hora na checklist (para a reescrever) não a faz voltar
  await celula('Hora fim', v1).fill('')
  await page.waitForTimeout(900)
  g = await gravado()
  check(
    'registo partilhado: uma hora apagada na checklist fica apagada',
    linhaDe(v1).fim === '' && (await celula('Hora fim', v1).inputValue()) === '',
  )
  // a chave tem as mesmas chaves, pela mesma ordem, e nenhuma linha repetida
  await importar.click()
  await page.waitForTimeout(700)
  g = await gravado()
  const depois = g.voos.map((l) => l.n)
  check(
    'registo partilhado: importar depois de marcar não repete as linhas',
    depois.join() === rotulos.join() && linhaDe(v2).fim === '10:42',
    depois.join(),
  )
  check(
    'registo partilhado: o registo gravado tem a forma de sempre',
    Object.keys(g).join() === 'missionName,savedAt,checked,missao,voos,gcps,notas' &&
      g.voos.every(
        (l) =>
          Object.keys(l).join() ===
          '_id,n,inicio,fim,previsto,duracao,baterias,area,imagens,sensor,meteo,obs',
      ),
  )

  // voltar ao planeador logo a seguir a uma edição (antes dos 400 ms) não a
  // perde: a página sai e a gravação por fazer faz-se logo (antes, sair
  // cancelava-a; a espera abaixo não a salvaria). O clique vai pelo DOM: o
  // do Playwright rola até ao botão e espera que pare, e isso pode passar
  // dos 400 ms
  await celula('Bateria(s)', v2).fill('B7')
  await page
    .getByRole('button', { name: /Voltar ao planeador|Back to planner/ })
    .evaluate((b) => b.click())
  await page.waitForTimeout(300)
  g = await gravado()
  check(
    'registo partilhado: voltar ao planeador logo a seguir grava a edição',
    linhaDe(v2).baterias === 'B7',
    JSON.stringify(linhaDe(v2)),
  )
  // nem recarregar o separador (pagehide)
  await abrir()
  await celula('Sensor', v2).fill('P1')
  await page.reload({ waitUntil: 'domcontentloaded' })
  g = await gravado()
  check(
    'registo partilhado: recarregar logo a seguir grava a edição',
    linhaDe(v2).sensor === 'P1' && linhaDe(v2).baterias === 'B7' && linhaDe(v2).fim === '10:42',
    JSON.stringify(linhaDe(v2)),
  )
  check('registo partilhado: sem erros de página', errors.length === 0, errors.join(' | '))
  await outro.close()
  await page.close()
  await page.context().close()
  return { page }
})
