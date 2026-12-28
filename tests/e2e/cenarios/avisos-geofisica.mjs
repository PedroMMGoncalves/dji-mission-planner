import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { basePin } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel, abrirNotas, marcarBase, openDrawer, undo } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// O que a aplicação diz a quem planeia um voo magnético baixo: avisos que se aplicam, o
// remédio que resolve, o porquê de um botão apagado e o que o Ctrl+Z acabou de desfazer.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]
const codigos = async (page) => {
  const lista = page.getByTestId('preflight-list')
  if ((await lista.count()) === 0) await page.getByTestId('preflight-pill').click()
  await lista.waitFor({ state: 'visible', timeout: 5000 })
  await abrirNotas(page)
  const ditos = await page
    .locator('[data-testid="preflight-list"] [data-code]')
    .evaluateAll((els) => [...new Set(els.map((e) => e.dataset.code))])
  await page.getByTestId('preflight-pill').click()
  return ditos
}

scenario('avisos-geofisica', async () => {
  const [magCalLon, magCalLat] = toLL(1100, 300)
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: caixa(0, 0, 900, 600),
      areaOrigin: 'draw',
      drone: { aircraftId: 'M400', payloadId: 'R3' },
      params: {
        altitude: 12,
        manualSpacing: 50,
        angle: 0,
        magCalibration: true,
        magCalPlaced: true,
        magCalLon,
        magCalLat,
      },
      split: {
        mode: 'lines',
        noFlyZones: [],
        outsideZones: [caixa(1080, 280, 1120, 320)],
        noFlyMarginM: 10,
      },
      bases: [{ id: 'a', label: 'A', point: toLL(450, -60), radiusM: null }],
      terrainFollow: { enabled: true, tolerance: 2 },
    },
  )
  await page.waitForFunction(
    () => !/relevo/.test(document.querySelector('[data-testid="preflight-pill"]')?.textContent),
    null,
    { timeout: 20000 },
  )
  await page.waitForTimeout(1500)
  const ditos = await codigos(page)
  check(
    'avisos: a figura em cima da zona manda mudar o ponto, e só isso bloqueia por ela',
    ditos.includes('nofly-crossed-cal') && !ditos.includes('nofly-crossed'),
    ditos.join(' '),
  )
  check(
    'avisos: a 12 m não se queixa de voar baixo, nem manda ligar o que já está ligado',
    !ditos.includes('clearance-low') && !ditos.includes('clearance-low-follow'),
    ditos.filter((c) => /clear/.test(c)).join(' '),
  )
  await openDrawer(page, 'voo')
  const avulso = page.getByTestId('mag-cal-export')
  await avulso.scrollIntoViewIfNeeded()
  const porque = await avulso.getAttribute('title')
  const descrito = await avulso.evaluate((el) =>
    (el.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' '),
  )
  await page.screenshot({ path: join(OUT, 'avisos-geofisica-botao.png') })
  check(
    'avisos: o botão da calibração avulsa está apagado e diz porquê',
    (await avulso.isDisabled()) && /figura de calibração/.test(porque) && descrito.includes(porque),
    porque,
  )
  await page.keyboard.press('Escape')

  // um parâmetro que não perde voos não entra no histórico: o Ctrl+Z diz o que desfez
  await abrirNoPainel(page, 'voo')
  const altura = page
    .getByTestId('card-voo')
    .locator('label', { hasText: /Altura/ })
    .locator('input')
    .first()
  await altura.fill('14')
  await altura.press('Tab')
  await page.waitForTimeout(600)
  // uma base posta à mão, e depois outro parâmetro
  await marcarBase(page, 'mapa').click()
  await page.mouse.click(760, 640)
  await page.waitForTimeout(700)
  const comB = await basePin(page, 'B').count()
  await abrirNoPainel(page, 'voo')
  await altura.fill('16')
  await altura.press('Tab')
  await page.waitForTimeout(600)
  await undo(page)
  await page.waitForTimeout(400)
  const nota = (await page.getByTestId('zone-note').innerText()).trim()
  await page.screenshot({ path: join(OUT, 'avisos-geofisica-desfazer.png') })
  check(
    'avisos: o Ctrl+Z diz que desfez a base, e não o parâmetro',
    comB === 1 && (await basePin(page, 'B').count()) === 0 && /^Anulado: base B posta/.test(nota),
    nota,
  )
  await page.keyboard.press('Control+y')
  await page.waitForTimeout(400)
  const refeito = (await page.getByTestId('zone-note').innerText()).trim()
  check(
    'avisos: e o Ctrl+Y diz o que refez',
    (await basePin(page, 'B').count()) === 1 && /^Refeito: base B posta/.test(refeito),
    refeito,
  )
  check('avisos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
})
