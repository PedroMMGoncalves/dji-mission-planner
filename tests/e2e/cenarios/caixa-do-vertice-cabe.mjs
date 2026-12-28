import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { tapados } from '../apoio/janelas.mjs'
import { openMission } from '../apoio/pagina.mjs'

// As coordenadas do vértice lêem-se inteiras em qualquer ecrã: a 1000 × 600 (ou com o zoom do
// browser a 150 %) a caixa ficava com metade da largura e os campos mostravam «-7.9» e «38.49».

const ECRAS = [
  [1000, 600],
  [1024, 768],
  [1366, 768],
  [1500, 900],
]

/** Os campos e a lista da caixa em que o texto não cabe, e a caixa fora do mapa. */
const cortados = (page) =>
  page.getByTestId('vertex-box').evaluate((box) => {
    const out = []
    const regua = document.createElement('canvas').getContext('2d')
    for (const e of box.querySelectorAll('input, select')) {
      const s = getComputedStyle(e)
      regua.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
      const texto = e.matches('select') ? e.selectedOptions[0].textContent : e.value
      // numa lista, também a seta dela
      const cabe =
        e.clientWidth -
        parseFloat(s.paddingLeft) -
        parseFloat(s.paddingRight) -
        (e.matches('select') ? 16 : 0)
      const largura = regua.measureText(texto).width
      if (largura > cabe + 0.5)
        out.push(`«${texto}» ${largura.toFixed(0)} px em ${cabe.toFixed(0)}`)
    }
    const r = box.getBoundingClientRect()
    const m = document.querySelector('.leaflet-container').getBoundingClientRect()
    if (r.top < m.top || r.left < m.left || r.right > m.right || r.bottom > m.bottom)
      out.push('a caixa sai do mapa')
    if (box.scrollWidth > box.clientWidth) out.push('a caixa transborda')
    return out
  })

for (const lingua of ['pt', 'en'])
  scenario(`caixa-do-vertice-cabe-${lingua}`, async () => {
    const { page, errors } = await openMission({ area: fx.rect, dem: false })
    if (lingua === 'en') {
      await page.waitForTimeout(1500)
      await page.evaluate(() => localStorage.setItem('dji-mission-planner:lang', 'en'))
      await page.reload({ waitUntil: 'domcontentloaded' })
    }
    await page.locator('.vertex-handle').first().waitFor({ state: 'attached', timeout: 20000 })
    for (const [width, height] of ECRAS) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(400)
      await page.locator('.vertex-handle').nth(3).focus()
      await page.keyboard.press('Enter')
      const lista = page.getByTestId('vertex-box').getByTestId('coord-system')
      const falta = []
      for (const sistema of ['pttm06', 'wgs84']) {
        await lista.selectOption(sistema)
        await page.waitForTimeout(100)
        falta.push(...(await cortados(page)))
      }
      await page.screenshot({ path: `tests/e2e/out/caixa-vertice-${lingua}-${width}.png` })
      const debaixo = await tapados(page)
      check(
        `caixa do vértice a ${width} × ${height} (${lingua}): tudo se lê, e não tapa nada`,
        falta.length === 0 && debaixo.length === 0,
        [...falta, ...debaixo].join(' | '),
      )
      await page.keyboard.press('Escape')
    }
    // com o cartão das métricas aberto num ecrã pequeno, a caixa fica com 280 px
    await page.setViewportSize({ width: 1000, height: 600 })
    const metricas = page.getByRole('button', { name: /^(Métricas|Metrics)/ })
    if ((await metricas.getAttribute('aria-expanded')) !== 'true') await metricas.click()
    await page.locator('.vertex-handle').nth(3).focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(300)
    const estreita = (await page.getByTestId('vertex-box').boundingBox()).width
    const falta = await cortados(page)
    await page.screenshot({ path: `tests/e2e/out/caixa-vertice-${lingua}-estreita.png` })
    check(
      `caixa do vértice estreita (${lingua}): os rótulos passam para cima dos campos`,
      estreita < 320 && falta.length === 0,
      `${estreita} px ${falta.join(' | ')}`,
    )
    check(`caixa do vértice (${lingua}): sem erros`, errors.length === 0, errors.join(' | '))
    await page.close()
    return { page }
  })
