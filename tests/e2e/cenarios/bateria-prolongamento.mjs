import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { exportKmz } from '../apoio/exportar.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, closeDrawer, configure, label, openDrawer } from '../apoio/painel.mjs'
import { toM } from '../fixtures.mjs'
import { readRoutes } from '../kmz.mjs'

// divisão por bateria com prolongamento de 30 m, fiada de amarração e margem
// de 10 %: o que cada célula voa além do quadrado conta no lado (M2-G1) — a
// duração de cada KMZ, com o trânsito de uma base no canto, cabe no tempo
// útil, e há mais blocos do que sem estes extras
scenario('bateria-com-prolongamento-fiada-e-margem', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await configure(page, { tf: true, split: 'Bateria' })
  // 12 min de tempo útil: o lado fica pela bateria, abaixo do tecto de 500 m
  // (só assim os extras encolhem os quadrados; a margem do bloco, 5 % do
  // lado para cada lado, cabia nos 25 min sem mexer no lado)
  await page.getByTestId('mission-useful').fill('12')
  await page.getByTestId('mission-useful').press('Tab')
  await page.waitForTimeout(800)
  const useful = Number(await page.getByTestId('mission-useful').inputValue())
  await exportReady(page)
  const base = await readRoutes(await exportKmz(page, join(OUT, 'bateria-simples.zip')))
  await abrirNoPainel(page, 'voo')
  const over = page
    .locator('label', { hasText: /Prolongamento por linha|Per-line overshoot/ })
    .locator('input')
  await over.fill('30')
  await over.press('Tab')
  await page.getByRole('button', { name: '10%', exact: true }).click()
  await openDrawer(page, 'voo')
  await label(page, /Linha transversal de amarração|Perpendicular tie line/).check()
  // a margem lê-se pelo bloco: metade de 10 % do lado para cada lado, e os
  // vizinhos voam em comum o dobro (cellBuffersM)
  const dica = page.getByTestId('buffer-metres')
  await page.waitForFunction(
    () => /cada bloco/.test(document.querySelector('[data-testid="buffer-metres"]')?.textContent),
    null,
    { timeout: 10000 },
  )
  const m =
    /= (\d+) m para cada lado de cada bloco \(10 % do lado (?:de|do quadrado de uma bateria,) (\d+) m,? ÷ 2\): dois blocos vizinhos voam (\d+) m em comum/.exec(
      await dica.innerText(),
    )
  check(
    'bateria: a margem é a do bloco, 5 % do lado para cada lado, e os vizinhos voam 10 % em comum',
    Boolean(m) &&
      Math.abs(Number(m[1]) - 0.05 * Number(m[2])) <= 0.5 &&
      Math.abs(Number(m[3]) - 0.1 * Number(m[2])) <= 1,
    await dica.innerText(),
  )
  await closeDrawer(page)
  await page.waitForTimeout(1500)
  await exportReady(page)
  const routes = await readRoutes(await exportKmz(page, join(OUT, 'bateria-extras.zip')))
  check(
    'bateria: com prolongamento, fiada e margem há mais blocos do que sem',
    routes.length > base.length && base.length >= 2,
    `${routes.length} vs ${base.length}`,
  )
  // o modelo do lado (squareSideWithBaseTransit): uma base num canto da célula
  // com a zona de 100 m, trânsito (2·100 + (1+√2)·L)/v; o lado L do mosaico é
  // a extensão através das faixas sem a margem, que é a do bloco: 10 % do
  // lado, metade de cada lado (cellBuffersM), logo a extensão é 1,1·L
  const medidas = routes.map((r) => {
    const wps = [...r.wpml.matchAll(/<coordinates>\s*([-\d.]+),([-\d.]+)/g)].map((m) =>
      toM(Number(m[1]), Number(m[2])),
    )
    const xs = wps.map((w) => w[0])
    const ys = wps.map((w) => w[1])
    const ext = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const v = Number(/<wpml:autoFlightSpeed>([\d.]+)</.exec(r.wpml)?.[1])
    const dur = Number(/<wpml:duration>([\d.]+)</.exec(r.wpml)?.[1])
    const L = Math.max(0, ext / 1.1)
    return { name: r.name, dur, transit: (2 * 100 + (1 + Math.SQRT2) * L) / v, L }
  })
  const pior = medidas.reduce((a, b) => (a.dur + a.transit > b.dur + b.transit ? a : b))
  check(
    'bateria: a duração de cada KMZ, com o trânsito do canto, cabe no tempo útil',
    medidas.every((m) => Number.isFinite(m.dur) && m.dur + m.transit <= useful * 60),
    `pior ${pior.name}: ${pior.dur.toFixed(0)} s + ${pior.transit.toFixed(0)} s de trânsito, útil ${useful * 60} s (L ≈ ${pior.L.toFixed(0)} m)`,
  )
  // e os blocos não são minúsculos: o maior usa pelo menos metade do útil
  check(
    'bateria: o bloco mais longo usa pelo menos metade do tempo útil',
    pior.dur + pior.transit >= useful * 30,
    `${(pior.dur + pior.transit).toFixed(0)} s de ${useful * 60}`,
  )
  check(
    'bateria: no painel o voo mais longo não fica a vermelho',
    (await page.getByTestId('stats-longest').locator('[data-tone]').getAttribute('data-tone')) !==
      'over',
    await page.getByTestId('stats-longest').innerText(),
  )
  check('bateria: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
