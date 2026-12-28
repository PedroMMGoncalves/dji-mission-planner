import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { tapados } from '../apoio/janelas.mjs'
import { caixaM, noEcra } from '../apoio/mapa.mjs'
import { abrirNoPainel, naBarra } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// O que flutua por cima do mapa não se tapa: a legenda aberta e a barra das medidas, o aviso
// de uma zona e a coluna da direita. Nas duas línguas, dos ecrãs pequenos aos grandes.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
const AREA = caixa(0, 0, 700, 500)
const ECRAS = [
  [1024, 768],
  [1366, 768],
  [1500, 900],
]

/** O que está por cima da escala do mapa, ou fora do ecrã; vazio se nada. */
const escalaLivre = (page) =>
  page
    .locator('.leaflet-control-scale-line')
    .first()
    .evaluate((e) => {
      const r = e.getBoundingClientRect()
      if (!/^\d+ k?m$/.test(e.textContent)) return `«${e.textContent}»`
      if (r.width < 20 || r.right > innerWidth || r.bottom > innerHeight) return 'fora do ecrã'
      const [x0, x1, y] = [r.left + 1, r.right - 1, r.top + r.height / 2]
      // o Leaflet deixa passar os cliques: conta o que está nos quatro cantos do mapa
      const out = []
      for (const b of document.querySelectorAll(
        'main [data-testid], .leaflet-control-attribution',
      )) {
        const q = b.getBoundingClientRect()
        const meets = q.width && q.left < x1 && q.right > x0 && q.top < y + 6 && q.bottom > y - 6
        if (meets && getComputedStyle(b).position === 'absolute') out.push(b.dataset.testid)
        else if (meets && b.classList.contains('leaflet-control-attribution'))
          out.push('atribuição')
      }
      return out.join()
    })

for (const lingua of ['pt', 'en'])
  scenario(`mapa-sem-tapar-${lingua}`, async () => {
    for (const [width, height] of ECRAS) {
      const onde = `${width} × ${height} (${lingua})`
      const { page, errors } = await comProjecto(
        { area: fx.rect, dem: false, viewport: { width, height } },
        {
          ring: AREA,
          areaOrigin: 'draw',
          split: { mode: 'tiles', tileSize: 350 },
          bases: [{ id: 'a', label: 'A', point: toLL(100, -60), radiusM: null }],
        },
      )
      if (lingua === 'en') {
        await page.evaluate(() => localStorage.setItem('dji-mission-planner:lang', 'en'))
        await page.reload({ waitUntil: 'domcontentloaded' })
      }
      await page.getByTestId('day-open').waitFor({ timeout: 20000 })
      const clicar = async (x, y) => {
        const [px, py] = await noEcra(page, x, y, caixaM(AREA))
        await page.mouse.click(px, py)
        await page.waitForTimeout(250)
      }
      const zona = naBarra(page).getByRole('button', { name: /^(Desenhar zona|Draw zone)/ })
      await zona.click()
      await page.getByTestId('map-legend-toggle').click()
      await page.waitForTimeout(300)
      const antes = await tapados(page)
      const comLegenda = await escalaLivre(page)
      const inicio = page.getByTestId('draw-start')
      check(
        `${onde}: a legenda aberta não tapa a barra do desenho`,
        (await inicio.isVisible()) && antes.length === 0,
        antes.join(' | '),
      )
      // fechada para desenhar, e outra vez aberta com as medidas à vista
      await page.getByTestId('map-legend-toggle').click()
      await clicar(300, 200)
      await page.getByTestId('map-legend-toggle').click()
      await page.waitForTimeout(300)
      const medidas = await tapados(page)
      await page.screenshot({ path: `tests/e2e/out/legenda-${lingua}-${width}.png` })
      const cabe = await page.getByTestId('map-legend').evaluate((e) => {
        const r = e.getBoundingClientRect()
        const m = document.querySelector('main').getBoundingClientRect()
        return r.top >= m.top && r.bottom <= m.bottom && r.height > 120
      })
      check(
        `${onde}: nem os campos da distância e do azimute`,
        (await page.getByTestId('draw-distance').isVisible()) && medidas.length === 0 && cabe,
        `${medidas.join(' | ')} · cabe ${cabe}`,
      )
      await page.getByTestId('map-legend-toggle').click()
      await clicar(400, 200)
      await clicar(350, 300)
      await page.keyboard.press('Enter')
      const nota = page.getByTestId('zone-note')
      await page.waitForTimeout(700)
      const comNota = await tapados(page)
      await page.screenshot({ path: `tests/e2e/out/nota-${lingua}-${width}.png` })
      const texto = await nota.innerText()
      check(
        `${onde}: o aviso da zona não tapa a coluna da direita`,
        texto.length > 20 && comNota.length === 0,
        `${comNota.join(' | ')} · «${texto.slice(0, 50)}»`,
      )
      check(
        `${onde}: a escala vê-se inteira, em metros, com a legenda aberta e com o aviso`,
        comLegenda === '' && (await escalaLivre(page)) === '',
        comLegenda || (await escalaLivre(page)),
      )
      // com as métricas abertas também não
      const metricas = page.getByTestId('stats-toggle')
      if ((await metricas.getAttribute('aria-expanded')) !== 'true') await metricas.click()
      await page.waitForTimeout(400)
      const abertas = await tapados(page)
      check(`${onde}: nem com as métricas abertas`, abertas.length === 0, abertas.join(' | '))
      // no cartão da divisão, o texto da bateria escolhida cabe na lista
      await abrirNoPainel(page, 'divisao')
      await page.getByRole('button', { name: /^(Bateria|Battery)$/ }).click()
      const [bateria, largura, espaco] = await page.getByTestId('mission-battery').evaluate((e) => {
        const c = document.createElement('canvas').getContext('2d')
        const css = getComputedStyle(e)
        c.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
        const nome = e.selectedOptions[0].text
        const dentro = e.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
        return [nome, c.measureText(nome).width, dentro]
      })
      check(
        `${onde}: a bateria lê-se inteira, com os minutos`,
        / min$/.test(bateria) && largura <= espaco,
        `«${bateria}» ${Math.round(largura)} px em ${Math.round(espaco)}`,
      )
      check(`${onde}: sem erros de página`, errors.length === 0, errors.join(' | '))
      await page.close()
    }
  })
