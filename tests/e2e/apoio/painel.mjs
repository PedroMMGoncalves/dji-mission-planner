/** Passos de operador nos painéis: secções, gavetas, botões e a pastilha do preflight. */
export const label = (page, re) =>
  page.locator('label', { hasText: re }).locator('input[type=checkbox]')
// com o magnetómetro, «Seguir o terreno»
export const TF = /Seguir (o )?terreno|Follow (the )?terrain/
export const CROSS = /crosshatch/i
export const NADIR = /Passagem nadir|nadir pass/i

export const DOWNLOAD_GLOBAL = /Descarregar relevo global|Download global terrain/

/**
 * Abre um grupo que fecha dentro de um cartão («voo-calcular», «voo-orientacao»), se está
 * fechado, e devolve-o; a secção do cartão tem de estar aberta.
 */
export async function abrirGrupo(page, id) {
  const grupo = page.getByTestId(`box-${id}`)
  const botao = grupo.locator('h4 > button')
  if ((await botao.getAttribute('aria-expanded')) !== 'true') await botao.click()
  return grupo
}

/**
 * Abre a secção `card-<card>` de um painel, se está fechada, antes de mexer
 * no que tem dentro. Os painéis (o da área e os dos outros modos) abrem uma
 * secção de cada vez, e a fechada esconde os campos: como o operador,
 * abre-se a secção do que se vai usar (e a que estava aberta fecha-se).
 */
export async function abrirNoPainel(page, card) {
  const botao = page.getByTestId(`card-${card}`).locator(':scope > h3 > button')
  if ((await botao.getAttribute('aria-expanded')) !== 'true') await botao.click()
}

/** As divisões atrás de «Outra» (cartão 4): o nome curto e o da lista. */
const NA_LISTA = {
  Blocos: 'Blocos personalizados',
  Linhas: 'Linhas inteiras',
  Faixas: 'Faixas',
  Quadrícula: 'Quadrícula',
}
/** O botão «Outra» do cartão 4, que com uma delas em uso diz qual («Outra: Linhas inteiras»). */
export const outraDivisao = (page) => page.getByTestId('split-other')
/** A opção de uma divisão pelo nome curto: um dos botões, ou a escolha na lista de «Outra». */
export const opcaoDivisao = (page, nome) => {
  const cartao = page.getByTestId('card-divisao')
  return NA_LISTA[nome]
    ? cartao.getByRole('radio', { name: NA_LISTA[nome], exact: true, includeHidden: true })
    : cartao.getByRole('button', { name: nome, exact: true, includeHidden: true })
}
/** Escolhe a divisão pelo nome curto, com o cartão 4 aberto; abre «Outra» se for lá. */
export async function escolherDivisao(page, nome) {
  const opcao = opcaoDivisao(page, nome)
  if (NA_LISTA[nome] && (await outraDivisao(page).getAttribute('aria-expanded')) !== 'true')
    await outraDivisao(page).click()
  await opcao.click()
}
/** Abre o cartão 4 e, nele, a «Lista de voos», que vem fechada. */
export async function abrirListaDeVoos(page) {
  await abrirNoPainel(page, 'divisao')
  const botao = page.getByTestId('split-flights').locator('h4 > button')
  await botao.waitFor({ timeout: 20000 })
  if ((await botao.getAttribute('aria-expanded')) !== 'true') await botao.click()
}

export async function configure(page, { cross = false, nadir = false, tf = false, split = null }) {
  // dupla grelha e passagem nadir: na gaveta do cartão «Parâmetros de voo»
  if (cross || nadir) await openDrawer(page, 'voo')
  if (cross) await label(page, CROSS).check()
  if (nadir) await label(page, NADIR).check()
  await closeDrawer(page)
  // seguir terreno na secção dos parâmetros de voo; a divisão, na dela
  if (tf) {
    await abrirNoPainel(page, 'voo')
    await label(page, TF).check()
  }
  if (split) {
    await abrirNoPainel(page, 'divisao')
    await escolherDivisao(page, split)
  }
  await page.waitForTimeout(800)
}

/** Desliga «Seguir o terreno», que vem ligado numa missão nova: a rota fica plana. */
export async function semSeguirTerreno(page) {
  await abrirNoPainel(page, 'voo')
  await label(page.getByTestId('card-voo'), TF).uncheck()
}

/** Abre as notas da lista do preflight, que vêm fechadas (a lista já aberta). */
export async function abrirNotas(page) {
  const notas = page.getByTestId('preflight-notes')
  if ((await notas.count()) > 0 && (await notas.getAttribute('aria-expanded')) !== 'true')
    await notas.click()
}
/** Abre as tabelas («Ver voos») dos avisos com vários voos, que vêm fechadas. */
export async function abrirTabelas(page) {
  const fechadas = page.getByTestId('preflight-rows').and(page.locator('[aria-expanded="false"]'))
  while ((await fechadas.count()) > 0) await fechadas.first().click()
}
export const pillText = async (page) =>
  (await page.getByTestId('preflight-pill').innerText()).trim()
// sem bloqueios a pastilha diz «Pronto a exportar» ou só os avisos («3 avisos»,
// sem «0 bloqueios» à frente); nunca um «N bloqueio(s)»
export const semBloqueio = (txt) =>
  /Pronto a exportar|Ready to export|\d+ avisos?\b|\d+ warnings?\b/.test(txt) &&
  !/[1-9]\d* bloqueios?|[1-9]\d* blockers?/.test(txt)

// «Marcar base» e «Marcar pontos de inspecção» são a mesma acção no cartão
// (o 5, e a gaveta do 6) e na barra de desenho sobre o mapa, com o mesmo
// nome: cada uma procura-se no seu sítio
export const MARCAR_BASE = /^(Marcar base|Set base)$/
export const MARCAR_PONTOS = /^(Marcar pontos de inspecção|Place inspection points)$/
export const naBarra = (page) => page.getByTestId('map-draw-tools')
/** «Marcar base» do cartão 5, ou da barra sobre o mapa (`onde` 'mapa'). */
export const marcarBase = (page, onde = 'cartão') =>
  (onde === 'mapa' ? naBarra(page) : page.getByTestId('card-bases')).getByRole('button', {
    name: MARCAR_BASE,
  })
/** «Marcar pontos de inspecção» da gaveta do cartão 6 (aberta), ou da barra sobre o mapa. */
export const marcarPontos = (page, onde = 'gaveta') =>
  (onde === 'mapa' ? naBarra(page) : page.getByTestId('drawer-extras')).getByRole('button', {
    name: MARCAR_PONTOS,
  })
export const modo = (page, re) => page.getByRole('button', { name: re, exact: true }).click()
// o botão de desenhar o eixo do corredor diz o que desenha
export const DESENHAR_EIXO = /^Desenhar o eixo$|^Draw the centreline$/

export const undo = async (page) => {
  await page.evaluate(() => document.activeElement?.blur?.())
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(1200)
}

/* ---- secções e gavetas do painel da área ------------------------------- */
// O painel da área é uma coluna de secções numeradas pela ordem do trabalho,
// uma aberta de cada vez (fechadas, o resumo numa linha); o resto dos
// controlos de cada secção está na sua gaveta («Mais opções ›»), ao lado do
// painel e por cima do mapa, uma de cada vez, em grupos que também fecham.
export async function openDrawer(page, card) {
  const more = page.getByTestId(`card-more-${card}`)
  if ((await more.count()) === 0) return false
  // o botão está na secção: aberta, se estiver fechada
  if (!(await more.isVisible())) await revelar(page, more)
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click()
  const gaveta = page.getByTestId(`drawer-${card}`)
  await gaveta.waitFor({ state: 'visible', timeout: 5000 })
  // os grupos da gaveta todos abertos, também os que fecham por omissão (um
  // a um: abrir um tira-o da lista dos fechados)
  const fechado = gaveta.locator('h3 > button[aria-expanded="false"]')
  for (let i = 0; i < 12 && (await fechado.count()) > 0; i += 1) await fechado.first().click()
  return true
}
/**
 * Põe à vista o controlo `loc`: abre, de fora para dentro, o que o esconde —
 * a secção, a gaveta (pelo seu «Mais opções ›»), um grupo da gaveta, o
 * detalhe de uma base —, carregando no botão que o controla (aria-controls).
 * Devolve se ficou à vista.
 */
export async function revelar(page, loc) {
  const el = loc.first()
  for (let i = 0; i < 6; i += 1) {
    if (await el.isVisible().catch(() => false)) return true
    const id = await el
      .evaluate((e) => {
        let fora = null
        for (let x = e; x; x = x.parentElement) if (x.hidden && x.id) fora = x.id
        return fora
      })
      .catch(() => null)
    if (!id) return false
    const botao = page.locator(`[aria-controls="${id}"]`).first()
    if (!(await botao.isVisible()) && !(await revelar(page, botao))) return false
    await botao.click()
  }
  return el.isVisible()
}
export async function closeDrawer(page) {
  const open = page.locator('[data-testid^="drawer-"]:visible')
  if ((await open.count()) > 0) await open.getByRole('button', { name: /^(Fechar|Close)/ }).click()
}
/**
 * O controlo `loc` do cartão `card`, à vista: na secção (aberta, se estiver
 * fechada), ou depois de abrir a gaveta dela (e o grupo da gaveta, ou o
 * detalhe da base). Devolve onde estava ('cartão' | 'gaveta') e o locator,
 * ou null quando não se alcança. Sem cartões (painel antigo) procura na
 * página. Com `card` 'mapa', na barra de desenho sobre o mapa ('mapa').
 */
export async function reach(page, card, loc) {
  if (card === 'mapa') {
    const el = loc(page.getByTestId('map-draw-tools'), page).first()
    return { where: (await el.isVisible().catch(() => false)) ? 'mapa' : null, el }
  }
  const scope = page.locator(`[data-testid="card-${card}"], [data-testid="drawer-${card}"]`)
  const root = (await scope.count()) > 0 ? scope : page
  const el = loc(root, page).first()
  // no cartão ou numa gaveta já aberta (a do mesmo cartão: `root`)
  const where = () =>
    el.evaluate((e) => (e.closest('[data-testid^="drawer-"]') ? 'gaveta' : 'cartão'))
  if (await el.isVisible().catch(() => false)) return { where: await where(), el }
  if (await revelar(page, el)) return { where: await where(), el }
  return { where: null, el }
}

// escondidos também (includeHidden): numa secção fechada ou numa gaveta, o
// controlo existe e revelar() abre o que o esconde
export const inv = {
  btn: (re) => (r) => r.getByRole('button', { name: re, includeHidden: true }),
  exact: (name) => (r) => r.getByRole('button', { name, exact: true, includeHidden: true }),
  radio: (name) => (r) => r.getByRole('radio', { name, exact: true, includeHidden: true }),
  field: (re) => (r) => r.locator('label', { hasText: re }).locator('input, select'),
  group: (re) => (r) => r.getByRole('group', { name: re, includeHidden: true }),
  id: (id) => (r) => r.getByTestId(id),
}

export const CARTOES = ['missao', 'area', 'voo', 'divisao', 'bases', 'extras', 'resumo']
export const gavetasAbertas = (page) => page.locator('[data-testid^="drawer-"]:visible').count()

/**
 * As cores de um símbolo da legenda (traços e preenchimentos do SVG), sem
 * repetidos, pela ordem em que aparecem.
 * @param {import('playwright').Locator} loc
 */
export function coresDoSimbolo(loc) {
  return loc.locator('svg [stroke], svg [fill]').evaluateAll((els) => [
    ...new Set(
      els
        .flatMap((e) => [e.getAttribute('stroke'), e.getAttribute('fill')])
        .filter((c) => c && c !== 'none' && !c.startsWith('url'))
        .map((c) => c.toLowerCase()),
    ),
  ])
}
