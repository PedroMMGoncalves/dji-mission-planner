import {
  basePin,
  baseRows,
  panelViews,
  proposeAndWait,
  savedBase,
  zonesReady,
} from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { afastar, clickMap, dragMarker, HILL_M, mapProjector } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  abrirNotas,
  configure,
  label,
  marcarBase,
  TF,
  undo,
} from '../apoio/painel.mjs'
import { MESAS, toLL, toM } from '../fixtures.mjs'

// «Propor bases» com relevo: um sítio plano ou alto com o rádio livre, nunca
// um baixo — a prática da equipa (Mata de Vilar, Lousada: sinal perdido com
// o drone atrás de um monte com árvores). Relevo MESAS: o alto de oeste é o
// mais alto e vê os dois blocos dentro do VLOS, mas a cumeada entre ele e a
// área corta o rádio; o de leste, mais baixo e plano, tem o rádio livre.
// Uma base do operador no alto de oeste nunca é mexida (a proposta diz que
// todos os blocos têm base; o preflight avisa do rádio). Sem ela, a proposta
// vai para o alto de leste, com e sem seguir terreno, e o preflight não tem
// aviso de rádio nem de relevo para essa disposição.
scenario('propor-bases-sitio-alto', async () => {
  const { page, errors } = await openMission({ area: fx.hill, demFile: fx.demMesas })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { split: 'Quadrícula' })
  check('alto: dois blocos de 250 m', (await page.getByTestId('block-row').count()) === 2)
  const preflightText = async () => {
    await page.getByTestId('preflight-pill').click()
    await abrirNotas(page)
    const text = await page.getByTestId('preflight-list').innerText()
    await page.getByTestId('preflight-pill').click()
    return text
  }
  const viewsReady = () =>
    page.waitForFunction(
      () =>
        document.querySelector('[data-testid="base-view"]')?.dataset.view?.split(',').length >= 2,
      null,
      { timeout: 20000 },
    )

  // 1) a base do operador no alto de oeste: arrastada para lá com o mapa
  // calibrado pela base e pela pega do centro da área
  await afastar(page)
  await abrirNoPainel(page, 'bases')
  await marcarBase(page).click()
  await clickMap(page, 785, 1125, HILL_M)
  await page.waitForTimeout(1200)
  const proj = await mapProjector(
    page,
    { locator: basePin(page, 'A'), lonlat: (await savedBase(page, 'A')).point },
    { locator: page.locator('.anchor-handle'), lonlat: toLL(1250, 1125) },
  )
  const box = await basePin(page, 'A').boundingBox()
  const [tx, ty] = proj(toLL(MESAS.west.x + 40, MESAS.west.y))
  await dragMarker(
    page,
    basePin(page, 'A'),
    tx - box.x - box.width / 2,
    ty - box.y - box.height / 2,
  )
  const mine = (await savedBase(page, 'A')).point
  const [mx, my] = toM(...mine)
  check(
    'alto: base A do operador no alto de oeste (o sítio mais alto)',
    Math.hypot(mx - MESAS.west.x, my - MESAS.west.y) < 70,
    `(${mx.toFixed(0)}, ${my.toFixed(0)}) m`,
  )
  await proposeAndWait(page)
  let rows = await baseRows(page)
  const said = await page.getByTestId('bases-proposal').innerText()
  check(
    'alto: a proposta nunca mexe na base do operador (todos os blocos já têm base)',
    rows.length === 1 &&
      rows[0].label === 'A' &&
      rows[0].blocks.length === 2 &&
      (await savedBase(page, 'A')).point.join() === mine.join() &&
      /já têm uma base/.test(said),
    `${rows.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' ')}; ${said}`,
  )
  await viewsReady()
  let lista = await preflightText()
  check(
    'alto: com a base A no alto de oeste o preflight avisa que a cumeada corta o rádio',
    /visto da base A/.test(lista) && /rádio em risco|atrás do relevo/.test(lista),
    lista
      .split('\n')
      .filter((l) => /visto da base/.test(l))
      .join(' | ')
      .slice(0, 300),
  )

  // 2) sem a base do operador: a proposta vai para o alto plano de leste
  await page.getByRole('button', { name: /Retirar a base A|Remove base A/ }).click()
  await page.waitForTimeout(800)
  check('alto: base A retirada', (await baseRows(page)).length === 0)
  // a proposta corre em fatias: «A propor bases… 0 %» e «Cancelar». O React
  // desenha o clique numa microtarefa e a primeira fatia vem num setTimeout:
  // entre as duas, cancelar não deixa mudar nada
  const started = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="propose-bases"]')
    btn.click()
    for (let i = 0; i < 5; i++) await Promise.resolve()
    const running = { state: btn.dataset.state, text: btn.textContent, disabled: btn.disabled }
    document.querySelector('[data-testid="propose-cancel"]').click()
    return running
  })
  await page.waitForTimeout(1500)
  check(
    'alto: «A propor bases… 0 %» com o botão desactivado enquanto corre',
    started.state === 'running' && /A propor bases… 0 %/.test(started.text) && started.disabled,
    JSON.stringify(started),
  )
  check(
    'alto: «Cancelar» pára a proposta e as bases ficam como estavam',
    (await baseRows(page)).length === 0 &&
      (await page.getByTestId('propose-bases').getAttribute('data-state')) === 'idle' &&
      (await page.getByTestId('propose-cancel').count()) === 0 &&
      /Proposta cancelada/.test(await page.getByTestId('bases-proposal').innerText()),
  )
  for (const tf of [false, true]) {
    const tag = tf ? 'com seguir terreno' : 'sem seguir terreno'
    if (tf) {
      await abrirNoPainel(page, 'voo')
      await label(page, TF).check()
      await page.waitForTimeout(1200)
    }
    await proposeAndWait(page)
    await zonesReady(page)
    rows = await baseRows(page)
    const at = toM(...(await savedBase(page, 'A')).point)
    check(
      `alto: ${tag}, uma base no alto plano de leste — nem na planície, nem no alto de oeste atrás da cumeada`,
      rows.length === 1 &&
        rows[0].blocks.length === 2 &&
        rows[0].ref >= MESAS.east.top - 10.5 &&
        rows[0].ref <= MESAS.east.top + 0.5 &&
        Math.hypot(at[0] - MESAS.east.x, at[1] - MESAS.east.y) <= 100,
      `${rows.map((r) => `${r.label}:${r.ref}`).join(' ')} em (${at[0].toFixed(0)}, ${at[1].toFixed(0)}) m`,
    )
    check(
      `alto: ${tag}, a proposta não diz que ficou sem sítio com rádio`,
      (await page.getByTestId('bases-proposal-radio').count()) === 0,
    )
    await viewsReady()
    const views = await panelViews(page)
    const radio = await panelViews(page, 'data-radio')
    check(
      `alto: ${tag}, os dois voos todos à vista e sem rádio em risco no painel`,
      Object.keys(views).length === 2 &&
        Object.values(views).every((v) => v === 100) &&
        Object.values(radio).every((v) => v === 0),
      `${JSON.stringify(views)} ${JSON.stringify(radio)}`,
    )
    lista = await preflightText()
    check(
      `alto: ${tag}, o preflight não tem aviso de rádio nem de relevo para a disposição proposta`,
      !/rádio em risco/.test(lista) && !/atrás do relevo/.test(lista),
      lista
        .split('\n')
        .filter((l) => /visto da base/.test(l))
        .join(' | ')
        .slice(0, 300),
    )
    if (!tf) {
      await undo(page)
      check('alto: Ctrl+Z retira a proposta', (await baseRows(page)).length === 0)
    }
  }
  check('alto: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
