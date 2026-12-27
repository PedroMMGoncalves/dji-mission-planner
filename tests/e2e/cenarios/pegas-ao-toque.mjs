import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { rectRing, toLL } from '../fixtures.mjs'

// A zona sensível das pegas do mapa (#280): centrada no vértice, com 24 px ou mais, maior
// com o dedo, e sem uma pega apanhar os toques da vizinha.

const quadrado = (x, y, l) => [toLL(x, y), toLL(x + l, y), toLL(x + l, y + l), toLL(x, y + l)]
const ficheiro = () => {
  const file = join(OUT, 'pat-zonas.geojson')
  const aneis = [rectRing.slice(0, -1), quadrado(700, 700, 400), quadrado(1900, 1500, 70)]
  const coordinates = aneis.map((r) => [...r, r[0]])
  writeFileSync(
    file,
    JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } }),
  )
  return file
}
const centro = async (loc) => {
  const b = await loc.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}
/** Até onde, em píxeis, uma pega apanha o toque para cada lado do centro. */
const alcance = (page, loc) =>
  loc.evaluate((el) => {
    const b = el.getBoundingClientRect()
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]
    return [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].map(([u, v]) => {
      let r = 0
      while (r < 60 && el.contains(document.elementFromPoint(x + u * (r + 1), y + v * (r + 1))))
        r += 1
      return r
    })
  })
/** O vértice escolhido, pelo nome da pega. */
const escolhido = (page) =>
  page
    .locator('.vertex-selected')
    .first()
    .getAttribute('aria-label', { timeout: 2000 })
    .catch(() => null)
const inteiro = (r, min) => r.every((v) => v >= min)
const centrado = (r) => Math.max(...r) - Math.min(...r) <= 1

scenario('pegas-ao-toque', async () => {
  const { page, errors } = await openMission({ area: ficheiro(), dem: false })
  const area = page.locator('.vertex-handle')
  const zona = page.locator('.zone-vertex-handle.zone-of-1')
  const largar = async () => {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(250)
  }
  const medidas = {
    vertice: await alcance(page, area.nth(2)),
    zona: await alcance(page, zona.nth(2)),
    intermedio: await alcance(page, page.locator('.midpoint-handle').nth(1)),
    mover: await alcance(page, page.locator('.anchor-handle')),
    rodar: await alcance(page, page.locator('.rotate-handle')),
  }
  check(
    'pegas: 24 px ou mais, centradas no vértice, com o rato',
    Object.values(medidas).every((r) => inteiro(r, 11) && centrado(r)),
    JSON.stringify(medidas),
  )
  // o ponto que se vê está no vértice: a pega e o canto do contorno coincidem
  const canto = await page.locator('path.area-ring').evaluate((p) => {
    const [b, m] = [p.getBBox(), p.getScreenCTM()]
    return [m.a * (b.x + b.width) + m.e, m.d * b.y + m.f]
  })
  const centros = await Promise.all([0, 1, 2, 3].map((i) => centro(area.nth(i))))
  check(
    'pegas: a do canto está em cima do canto',
    centros.some(([x, y]) => Math.hypot(x - canto[0], y - canto[1]) < 1.5),
    JSON.stringify([canto, centros]),
  )

  const erradas = []
  for (const loc of [area.nth(2), zona.nth(1)]) {
    const nome = await loc.getAttribute('aria-label')
    for (const [dx, dy] of [
      [10, 0],
      [-10, 0],
      [0, 10],
      [0, -10],
    ]) {
      const [x, y] = await centro(loc)
      await page.mouse.click(x + dx, y + dy)
      await page.waitForTimeout(250)
      const veio = await escolhido(page)
      if (veio !== nome) erradas.push(`${nome} (${dx}, ${dy}): ${veio}`)
      await largar()
    }
  }
  check('pegas: um clique a 10 px do centro escolhe o vértice', !erradas.length, erradas.join('; '))
  await page.screenshot({ path: join(OUT, 'pegas-rato.png') })

  // com o dedo: o Chromium passa a dizer «pointer: coarse»
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const grosso = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches)
  const toque = {
    vertice: await alcance(page, area.nth(2)),
    zona: await alcance(page, zona.nth(2)),
    intermedio: await alcance(page, page.locator('.midpoint-handle').nth(1)),
    mover: await alcance(page, page.locator('.anchor-handle')),
  }
  check(
    'pegas: com o dedo, 32 a 44 px, e o que se vê fica do mesmo tamanho',
    grosso &&
      Object.values(toque).every((r) => inteiro(r, 15) && centrado(r)) &&
      (await area.nth(2).evaluate((e) => getComputedStyle(e, '::after').width)) === '12px',
    `coarse ${grosso} ${JSON.stringify(toque)}`,
  )
  await page.screenshot({ path: join(OUT, 'pegas-dedo.png') })

  // a zona pequena: os vértices estão a menos de dois raios uns dos outros
  const pequena = page.locator('.zone-vertex-handle.zone-of-2')
  const n = await pequena.count()
  const trocadas = []
  for (let i = 0; i < n; i += 1) {
    const nome = await pequena.nth(i).getAttribute('aria-label')
    const [x, y] = await centro(pequena.nth(i))
    await page.mouse.click(x, y)
    await page.waitForTimeout(250)
    const veio = await escolhido(page)
    if (veio !== nome) trocadas.push(`${nome}: ${veio}`)
    await largar()
  }
  const [p, q] = [await centro(pequena.nth(0)), await centro(pequena.nth(1))]
  check(
    'pegas: numa zona pequena, cada vértice apanha o seu toque',
    n >= 2 && Math.hypot(p[0] - q[0], p[1] - q[1]) < 40 && trocadas.length === 0,
    `${n} pegas a ${Math.hypot(p[0] - q[0], p[1] - q[1]).toFixed(0)} px; ${trocadas.join('; ')}`,
  )
  check('pegas: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
