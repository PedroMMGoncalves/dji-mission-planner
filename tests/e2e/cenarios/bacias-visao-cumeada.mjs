import { URL } from '../apoio/ambiente.mjs'
import { basePin, panelViews, savedBase } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { afastar, clickMap, dragMarker, HILL_M, mapProjector } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  abrirTabelas,
  closeDrawer,
  configure,
  marcarBase,
  revelar,
  undo,
} from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { RIDGE, toLL, toM } from '../fixtures.mjs'

const VIEWSHED_LAYER_KEY = 'dji-mission-planner:viewshedLayer'

scenario('bacias-visao-cumeada', async () => {
  const { page, errors } = await openMission({ area: fx.hill, demFile: fx.demRidge })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { split: 'Quadrícula' })
  const nBlocks = await page.getByTestId('block-row').count()
  check('cumeada: dois blocos de 250 m', nBlocks === 2, `${nBlocks} blocos`)
  check(
    'cumeada: a camada «Bacias de visão» começa desligada',
    (await page.evaluate((k) => localStorage.getItem(k), VIEWSHED_LAYER_KEY)) !== '1' &&
      (await page.locator('.viewshed-hidden').count()) === 0,
  )

  // a base: um clique no mapa, e depois arrastada para a planície a oeste
  // da cumeada (mapa calibrado com a base e a pega do centro da área)
  await afastar(page)
  await abrirNoPainel(page, 'bases')
  await marcarBase(page).click()
  await clickMap(page, 785, 1125, HILL_M)
  await page.waitForTimeout(1200)
  const centreLL = toLL(1250, 1125)
  const project = async () =>
    mapProjector(
      page,
      { locator: basePin(page, 'A'), lonlat: (await savedBase(page, 'A')).point },
      { locator: page.locator('.anchor-handle'), lonlat: centreLL },
    )
  const moveBaseTo = async (x) => {
    // uma gaveta aberta fica por cima do mapa (e da base)
    await closeDrawer(page)
    const proj = await project()
    const box = await basePin(page, 'A').boundingBox()
    const [tx, ty] = proj(toLL(x, 1125))
    await dragMarker(
      page,
      basePin(page, 'A'),
      tx - box.x - box.width / 2,
      ty - box.y - box.height / 2,
    )
    return toM(...(await savedBase(page, 'A')).point)
  }
  const at = await moveBaseTo(RIDGE.baseX)
  check(
    'cumeada: base A na planície a oeste da cumeada',
    Math.abs(at[0] - RIDGE.baseX) < 15 && Math.abs(at[1] - 1125) < 15,
    `(${at[0].toFixed(0)}, ${at[1].toFixed(0)}) m`,
  )

  // painel: percentagem visível por voo, depois da pausa e do cálculo
  await page.waitForFunction(
    () => document.querySelector('[data-testid="base-view"]')?.dataset.view?.split(',').length >= 2,
    null,
    { timeout: 15000 },
  )
  const views = await panelViews(page)
  const flights = Object.keys(views)
  const hiddenFlights = flights.filter((f) => views[f] < 95)
  check(
    'cumeada: o painel dá a vista de cada voo; um bloco tapado em parte, o outro visível',
    flights.length === 2 && hiddenFlights.length === 1 && flights.some((f) => views[f] === 100),
    JSON.stringify(views),
  )
  const hf = hiddenFlights[0]
  const vf = flights.find((f) => views[f] === 100)
  const radio = await panelViews(page, 'data-radio')
  check(
    `cumeada: o voo ${vf} vê-se todo mas tem parte com o rádio em risco (zona de Fresnel)`,
    views[vf] === 100 && radio[vf] >= 5,
    `rádio em risco à vista: ${JSON.stringify(radio)}`,
  )
  // a lista das bases na secção, com a vista de cada voo no detalhe da base
  // A (abre-se na linha), e as bacias de visão (relevo usado) na mesma secção
  await revelar(
    page,
    page.locator('[data-testid="base-row"][data-base-label="A"] [data-testid="base-view"]'),
  )
  await revelar(page, page.getByTestId('viewshed-terrain'))
  const panelText = `${await page.getByTestId('bases-panel').innerText()}\n${await page
    .getByTestId('viewshed-box')
    .innerText()}`
  check(
    'cumeada: o painel diz a distância a que fica tapado e o relevo usado (com a ressalva do MDT)',
    new RegExp(`${hf} \\d+ % \\(tapado a ~\\d+ m do piloto\\)`).test(panelText) &&
      /Relevo: MDT importado «cumeada\.tif»/.test(panelText) &&
      /MDS/.test(panelText),
    panelText.replace(/\s+/g, ' ').slice(0, 400),
  )

  // preflight: aviso com o voo e a base. Um voo com o aviso tem a frase; com
  // mais voos do mesmo código, a lista junta-os numa tabela, uma linha por
  // voo: voo, base, percentagem e distância (src/mission/preflightGroups.js)
  await page.getByTestId('preflight-pill').click()
  await abrirTabelas(page)
  let lista = await page.getByTestId('preflight-list').innerText()
  /** Os avisos `codes` do voo: a frase dele, ou «célula | célula» da sua linha na tabela. */
  const avisosDoVoo = (voo, codes) =>
    page.getByTestId('preflight-list').evaluate(
      (el, [v, cs]) =>
        [...el.querySelectorAll('li[data-level="warn"]')]
          .filter((li) => cs.includes(li.dataset.code))
          .flatMap((li) => {
            if (!li.dataset.group)
              return new RegExp(`voo ${v}[:,]`).test(li.innerText) ? [li.innerText] : []
            const tr = [...li.querySelectorAll('tbody tr')].find(
              (r) => r.cells[0]?.innerText.trim() === v,
            )
            return tr ? [[...tr.cells].map((td) => td.innerText.trim()).join(' | ')] : []
          }),
      [voo, codes],
    )
  // a distância («a cerca de 250 m», ou «~250 m» na tabela), com a base A
  const aviso = (texto, frase) => {
    const m = /(?:~|cerca de )(\d+) m/.exec(texto ?? '')
    return texto && (frase.test(texto) || /\bBase A\b/.test(texto)) && m ? Number(m[1]) : null
  }
  const hidden = await avisosDoVoo(hf, ['block-viewshed'])
  const warn = aviso(hidden[0], /O relevo tapa .* da base A\./)
  // a cumeada está a 250 m da base: o raio tapado (mediana) passa-a. A
  // distância conta dos olhos, no melhor ponto da zona: se recuaram, a
  // cumeada fica mais longe deles, no máximo o recuo
  const eyeShift = (await panelViews(page, 'data-eye'))[hf] ?? 0
  check(
    `cumeada: o preflight avisa que o relevo tapa N % do voo ${hf}, visto da base A`,
    hidden.length === 1 && warn >= 200 && warn <= 300 + eyeShift,
    hidden.join(' || ').slice(0, 300),
  )
  check(
    'cumeada: é um aviso (não bloqueia)',
    (await page
      .getByTestId('preflight-list')
      .locator('li[data-level="warn"]', { hasText: 'O relevo tapa' })
      .count()) === 1,
  )
  // o voo à vista: só o aviso do rádio (nem atrás do relevo, nem outro)
  const doVf = await avisosDoVoo(vf, ['block-viewshed', 'block-radio', 'battery-block'])
  const radioWarn = aviso(
    (await avisosDoVoo(vf, ['block-radio']))[0],
    /enfraquecer o sinal de rádio .* da base A\./,
  )
  check(
    `cumeada: o preflight avisa do sinal de rádio no voo ${vf} (à vista, causa rádio)`,
    radioWarn >= 200 &&
      radioWarn <= 300 &&
      (await avisosDoVoo(vf, ['block-viewshed'])).length === 0 &&
      doVf.length === 1,
    `${doVf.join(' || ')} | ${lista
      .split('\n')
      .filter((l) => /rádio/.test(l))
      .join(' | ')}`.slice(0, 300),
  )
  await page.getByTestId('preflight-pill').click()

  // camada do mapa: ligada no painel, pinta os quadrados tapados e a
  // percentagem de cada bloco, e fica lembrada neste aparelho
  await revelar(page, page.getByTestId('viewshed-toggle'))
  await page.getByTestId('viewshed-toggle').check()
  await page.waitForTimeout(500)
  const squares = await page.locator('.viewshed-hidden').count()
  const labels = await page.locator('.viewshed-label span').allInnerTexts()
  check(
    'cumeada: a camada pinta os quadrados tapados e a percentagem de cada bloco',
    squares > 0 &&
      labels.length === nBlocks &&
      labels.every((l) => /^\d+ %( · rádio −\d+ %)?$/.test(l)),
    `${squares} faixas; ${labels.join(' / ')}`,
  )
  const proj = await project()
  const shadowX = proj(toLL(1150, 1125))[0]
  const boxes = await page
    .locator('.viewshed-hidden')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().left))
  check(
    'cumeada: os quadrados tapados ficam só na sombra da cumeada (a mais de ~500 m da base)',
    boxes.every((x) => x > shadowX),
    `mais a oeste ${Math.min(...boxes).toFixed(0)} px, limite ${shadowX.toFixed(0)} px`,
  )
  // rádio em risco à vista: faixas mais claras, na orla da sombra (a
  // oeste dela, até um quadrado de 25 m)
  const radioBoxes = await page
    .locator('.viewshed-radio')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right))
  const pxPerM = Math.abs(proj(toLL(1250, 1125))[0] - proj(toLL(1150, 1125))[0]) / 100
  check(
    'cumeada: a camada pinta à parte o rádio em risco, junto da sombra da cumeada',
    radioBoxes.length > 0 &&
      Math.max(...radioBoxes) <= Math.min(...boxes) + 25 * pxPerM + 2 &&
      Math.min(...radioBoxes) > shadowX,
    `${radioBoxes.length} faixas de rádio; até ${Math.max(...radioBoxes).toFixed(0)} px, sombra desde ${Math.min(...boxes).toFixed(0)} px`,
  )
  check(
    'cumeada: a camada fica ligada neste aparelho, também no controlo de camadas',
    (await page.evaluate((k) => localStorage.getItem(k), VIEWSHED_LAYER_KEY)) === '1' &&
      (await page
        .locator('.leaflet-control-layers-overlays label', { hasText: 'Bacias de visão' })
        .locator('input')
        .isChecked()),
  )

  // vegetação e obstáculos (por missão): 10 m somados ao MDT alargam a
  // sombra ao bloco de oeste; marcado o ficheiro como MDS, não se somam
  await revelar(page, page.getByTestId('viewshed-obstacle'))
  await page.getByTestId('viewshed-obstacle').fill('10')
  await page.waitForFunction(
    (f) =>
      document
        .querySelector('[data-testid="base-view"]')
        ?.dataset.view?.split(',')
        .some((x) => x.startsWith(`${f}:`) && Number(x.split(':')[1]) < 100),
    vf,
    { timeout: 15000 },
  )
  const veg = await panelViews(page)
  const vegText = await page.getByTestId('viewshed-terrain').innerText()
  check(
    `cumeada: com 10 m de vegetação o voo ${vf} fica em parte atrás do relevo, e o painel di-lo`,
    veg[vf] < 100 &&
      veg[hf] <= views[hf] &&
      /MDT importado «cumeada\.tif» \(\d+\.\d m\) \+ 10 m de vegetação e obstáculos/.test(vegText),
    `${JSON.stringify(veg)}; ${vegText.slice(0, 160)}`,
  )
  await page.waitForTimeout(800)
  check(
    'cumeada: a vegetação fica no projecto (por missão)',
    (await savedProject(page))?.obstacleHeightM === 10,
  )
  // MDT ou MDS na secção «Área e relevo»; o relevo usado lê-se de novo nas bases
  await abrirNoPainel(page, 'area')
  await page.getByTestId('dem-surface-dsm').click()
  await page.waitForFunction(
    (f) =>
      document
        .querySelector('[data-testid="base-view"]')
        ?.dataset.view?.split(',')
        .includes(`${f}:100`),
    vf,
    { timeout: 15000 },
  )
  await revelar(page, page.getByTestId('viewshed-terrain'))
  const dsmText = await page.getByTestId('viewshed-terrain').innerText()
  check(
    'cumeada: marcado como MDS, a vegetação não se soma (o campo fica desligado) e o painel diz MDS',
    (await page.getByTestId('viewshed-obstacle').isDisabled()) &&
      /MDS importado «cumeada\.tif»/.test(dsmText) &&
      !/vegetação e obstáculos/.test(dsmText.split('.')[0]),
    dsmText.slice(0, 200),
  )
  await abrirNoPainel(page, 'area')
  await page.getByTestId('dem-surface-dtm').click()
  await revelar(page, page.getByTestId('viewshed-obstacle'))
  await page.getByTestId('viewshed-obstacle').fill('0')
  await page.waitForFunction(
    (f) =>
      document
        .querySelector('[data-testid="base-view"]')
        ?.dataset.view?.split(',')
        .includes(`${f}:100`),
    vf,
    { timeout: 15000 },
  )

  // a base no alto da cumeada: tudo à vista
  const top = await moveBaseTo(RIDGE.x)
  check(
    'cumeada: base A no alto da cumeada',
    Math.abs(top[0] - RIDGE.x) < 8,
    `x = ${top[0].toFixed(1)} m`,
  )
  await page.waitForFunction(
    () => {
      const v = document.querySelector('[data-testid="base-view"]')?.dataset.view ?? ''
      return v.split(',').length >= 2 && v.split(',').every((x) => x.endsWith(':100'))
    },
    null,
    { timeout: 15000 },
  )
  await page.getByTestId('preflight-pill').click()
  await abrirTabelas(page)
  lista = await page.getByTestId('preflight-list').innerText()
  check(
    'cumeada: do alto da cumeada os avisos desaparecem (relevo e rádio)',
    !/relevo tapa|tapados pelo relevo/.test(lista) && !/sinal de rádio/.test(lista),
    lista
      .split('\n')
      .filter((l) => /relevo tapa|tapados|rádio/.test(l))
      .join(' | '),
  )
  await page.getByTestId('preflight-pill').click()
  check(
    'cumeada: … e a camada fica sem quadrados tapados, com 100 % em cada bloco',
    (await page.locator('.viewshed-hidden').count()) === 0 &&
      (await page.locator('.viewshed-radio').count()) === 0 &&
      (await page.locator('.viewshed-label span').allInnerTexts()).every((l) => l === '100 %'),
  )
  // Ctrl+Z: a base volta à planície, e a bacia já calculada volta logo
  await undo(page)
  check(
    'cumeada: Ctrl+Z repõe a base na planície e o bloco tapado',
    Math.abs(toM(...(await savedBase(page, 'A')).point)[0] - RIDGE.baseX) < 15 &&
      (await panelViews(page))[hf] === views[hf],
    JSON.stringify(await panelViews(page)),
  )

  // ficha de campo da base A (a folha A4, aberta no cartão): percentagem por
  // voo e o relevo usado
  await page.getByRole('button', { name: /Checklist de campo|Field checklist/ }).click()
  await page.getByTestId('checklist-bases').getByTestId('base-sheet-card').first().click()
  const sheet = page.getByTestId('sheet-view').getByTestId('base-sheet')
  await sheet.waitFor({ timeout: 10000 })
  const sheetText = await sheet.innerText()
  const cellText = await sheet
    .locator(`[data-testid="base-sheet-view"][data-flight="${hf}"]`)
    .innerText()
  check(
    `cumeada: a ficha da base A dá «N % visível — olhos a … — tapado a ~X m do operador» no voo ${hf}`,
    new RegExp(
      `^${views[hf]} % visível( — olhos a \\d+ m [NSEO]{1,2} da base \\(-?\\d+\\.\\d{5}, -?\\d+\\.\\d{5}\\))? — tapado a ~\\d+ m do piloto( — rádio em risco em \\d+ % \\(Fresnel a ~\\d+ m\\))?$`,
    ).test(cellText.trim()),
    cellText,
  )
  const vfCell = await sheet
    .locator(`[data-testid="base-sheet-view"][data-flight="${vf}"]`)
    .innerText()
  check(
    `cumeada: e no voo ${vf} «100 % visível — rádio em risco em N % (Fresnel a ~X m)»`,
    /^100 % visível( — olhos a \d+ m [NSEO]{1,2} da base \(-?\d+\.\d{5}, -?\d+\.\d{5}\))? — rádio em risco em \d+ % \(Fresnel a ~\d+ m\)$/.test(
      vfCell.trim(),
    ),
    vfCell,
  )
  // o rodapé da folha: a vista da base com o relevo das bacias de visão
  check(
    'cumeada: a ficha diz o relevo usado e a ressalva do MDT',
    /Vista da base: MDT importado «cumeada\.tif»/.test(sheetText) &&
      /árvores, edifícios nem escombreiras/.test(sheetText),
    sheetText.replace(/\s+/g, ' ').slice(-400),
  )

  // MDT/MDS no projecto: o ficheiro não vai no projecto, mas o nome e a
  // escolha sim; ao reabrir, o painel lembra qual reimportar, e o mesmo
  // ficheiro volta com a escolha gravada
  const demInput = page.locator('input[accept=".tif,.tiff"]').first()
  const reopenAndReimport = async () => {
    await page.goto(URL, { waitUntil: 'domcontentloaded' })
    // o lembrete e a escolha MDT/MDS estão na secção «Área e relevo»
    await abrirNoPainel(page, 'area')
    const note = page.getByTestId('dem-remembered')
    await note.waitFor({ timeout: 20000 })
    const noteText = await note.innerText()
    await demInput.setInputFiles(fx.demRidge)
    await page.getByTestId('dem-surface-dsm').waitFor({ timeout: 20000 })
    return {
      noteText,
      dsm: (await page.getByTestId('dem-surface-dsm').getAttribute('aria-pressed')) === 'true',
    }
  }
  await page.waitForTimeout(800) // autosave com debounce
  check(
    'cumeada: o projecto grava o nome do MDT e a escolha MDT',
    JSON.stringify((await savedProject(page))?.demFile) ===
      JSON.stringify({ label: 'cumeada.tif', surface: 'dtm' }),
    JSON.stringify((await savedProject(page))?.demFile),
  )
  let back = await reopenAndReimport()
  check(
    'cumeada: reaberto, o painel lembra o MDT a reimportar, e volta como MDT',
    /MDT «cumeada\.tif»/.test(back.noteText) && !back.dsm,
    back.noteText,
  )
  await page.getByTestId('dem-surface-dsm').click()
  // a gravação automática espera 500 ms depois da última mudança, e num
  // runner ocupado chegava depois dos 800 ms fixos de antes
  await page
    .waitForFunction(
      () =>
        JSON.parse(localStorage.getItem('dji-mission-planner:project:v1') ?? 'null')?.demFile
          ?.surface === 'dsm',
      null,
      { timeout: 10000 },
    )
    .catch(() => {})
  check(
    'cumeada: marcado como MDS, o projecto grava-o',
    (await savedProject(page))?.demFile?.surface === 'dsm',
  )
  back = await reopenAndReimport()
  check(
    'cumeada: reaberto, o painel lembra o MDS, e o mesmo ficheiro volta como MDS',
    /MDS «cumeada\.tif»/.test(back.noteText) && back.dsm,
    back.noteText,
  )
  check(
    'cumeada: com o ficheiro reimportado o lembrete desaparece',
    (await page.getByTestId('dem-remembered').count()) === 0,
  )

  check('cumeada: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
