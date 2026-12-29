import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { modo } from '../apoio/painel.mjs'
import { BASE_A, comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Na Órbita, na Face e no Circular, como no Corredor, o trânsito entre a base e a rota
// que atravessa uma zona «não sobrevoar» tem de se dizer: neles ninguém o contorna.

scenario('transito-nos-outros-modos', async () => {
  // um muro a poente da área, entre a base e tudo o que se voa
  const muro = [
    [80, 0],
    [140, 0],
    [140, 2100],
    [80, 2100],
  ]
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      split: { outsideZones: [muro.map((p) => toLL(...p))] },
      bases: [{ ...BASE_A, point: toLL(-60, 1050) }],
      orbitConfig: { poi: toLL(420, 1050) },
      circularConfig: { radiusM: 150, overlapPct: 25 },
      faceConfig: { baseline: [toLL(400, 900), toLL(400, 1150)] },
    },
  )
  for (const [nome, re] of [
    ['Órbita', /^Órbita$/],
    ['Face', /^Face$/],
    ['Circular', /^Circular$/],
  ]) {
    await modo(page, re)
    await page.waitForTimeout(1500)
    const lista = page.getByTestId('preflight-list')
    if ((await lista.count()) === 0) await page.getByTestId('preflight-pill').click()
    const aviso = lista.locator('[data-code="nofly-transit-mode"]')
    const dito = (await aviso.count()) > 0 ? (await aviso.innerText()).replace(/\s+/g, ' ') : ''
    check(
      `trânsito, ${nome}: a zona entre a base e a rota avisa`,
      /atravessa uma zona a não sobrevoar em \d+ troço/.test(dito),
      dito.slice(0, 120) || (await lista.innerText()).replace(/\s+/g, ' ').slice(0, 900),
    )
    await page.keyboard.press('Escape')
  }
  check('trânsito nos outros modos: sem erros', errors.length === 0, errors.join(' | '))
})
