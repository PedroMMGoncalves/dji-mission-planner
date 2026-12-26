import { baseRows, savedBase, zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, marcarBase, marcarPontos, undo } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'

// A barra sobre o mapa e os cartões são a mesma acção, com o mesmo nome:
// «Base» é o rótulo curto de «Marcar base» (o nome e a dica do botão), e
// marca no mesmo ponto a mesma base que o botão do cartão 5; «Inspecção»
// (marcar pontos de inspecção) acrescenta o ponto, com o marcador no mapa,
// como o botão da gaveta do cartão 6.
scenario('barra-do-mapa-base-e-inspeccao', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  const base = marcarBase(page, 'mapa')
  const pontos = marcarPontos(page, 'mapa')
  check(
    'barra do mapa: «Base» e «Inspecção» com o nome e a dica das acções dos cartões',
    (await base.count()) === 1 &&
      (await base.innerText()).trim() === 'Base' &&
      (await base.getAttribute('title')) === 'Marcar base' &&
      (await pontos.count()) === 1 &&
      (await pontos.innerText()).trim() === 'Inspecção' &&
      (await pontos.getAttribute('title')) === 'Marcar pontos de inspecção',
    `${await base.getAttribute('title')} · ${await pontos.getAttribute('title')}`,
  )
  // a linha da base, estável durante 1,5 s (a zona, a cota e a vista
  // chegam depois do clique)
  const linhaA = async () => {
    await zonesReady(page)
    const ler = async () => {
      const [row] = await baseRows(page)
      const txt = (await page.getByTestId('base-row').first().innerText()).replace(/\s+/g, ' ')
      return JSON.stringify({ ...row, id: null, txt, ponto: (await savedBase(page, 'A'))?.point })
    }
    const t0 = Date.now()
    let antes = await ler()
    let desde = Date.now()
    while (Date.now() - t0 < 30000 && Date.now() - desde < 1500) {
      await page.waitForTimeout(250)
      const agora = await ler()
      if (agora !== antes) [antes, desde] = [agora, Date.now()]
    }
    return JSON.parse(antes)
  }
  // o botão do cartão, na secção «Bases e segurança»
  await abrirNoPainel(page, 'bases')
  await marcarBase(page).click()
  await clickMap(page, 900, 1400)
  const doCartao = await linhaA()
  await undo(page)
  const desfeita = (await baseRows(page)).length === 0
  await base.click()
  const premido = (await base.getAttribute('aria-pressed')) === 'true'
  await clickMap(page, 900, 1400)
  const daBarra = await linhaA()
  check(
    'barra do mapa: «Marcar base» da barra dá a mesma base que a do cartão 5, no mesmo ponto',
    desfeita &&
      premido &&
      doCartao.label === 'A' &&
      doCartao.ponto != null &&
      JSON.stringify(daBarra) === JSON.stringify(doCartao),
    `${doCartao.txt.slice(0, 80)} | ${daBarra.txt.slice(0, 80)}`,
  )
  const marcadores = page.locator('.inspect-marker')
  const n0 = await marcadores.count()
  await pontos.click()
  const marcar = (await pontos.getAttribute('aria-pressed')) === 'true'
  await clickMap(page, 1700, 700)
  await page.waitForTimeout(1200)
  const n1 = await marcadores.count()
  const guardados = (await savedProject(page))?.inspectPoints?.length ?? 0
  await pontos.click()
  check(
    'barra do mapa: «Inspecção» acrescenta um ponto de inspecção, com o marcador no mapa',
    marcar &&
      n1 === n0 + 1 &&
      guardados === n1 &&
      (await pontos.getAttribute('aria-pressed')) === 'false',
    `${n0} -> ${n1} marcadores, ${guardados} no projecto`,
  )
  check('barra do mapa: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
