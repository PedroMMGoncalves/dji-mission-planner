import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { basePin, zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport } from '../apoio/exportar.mjs'
import { exportReady } from '../apoio/pagina.mjs'
import { abrirNotas, modo } from '../apoio/painel.mjs'
import { comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Duas bases marcadas e uma rota só: o ficheiro só vale da mais próxima, e a aplicação
// tem de dizer qual é — no painel das bases, no mapa, nas métricas, no preflight e no nome
// do ficheiro — e que da outra a recta até à rota atravessa uma zona a não sobrevoar.

const rect = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]

scenario('duas-bases-uma-rota', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect },
    {
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      ring: rect(400, 900, 750, 1200),
      terrainFollow: { enabled: true },
      split: { mode: 'none', outsideZones: [rect(150, 600, 900, 680)] },
      bases: [
        { id: 'b-a', label: 'A', point: toLL(330, 1000), radiusM: 20 },
        { id: 'b-b', label: 'B', point: toLL(330, 450), radiusM: 20 },
      ],
      corridorConfig: { centreline: [toLL(420, 950), toLL(720, 950)] },
    },
  )
  await zonesReady(page)
  await exportReady(page)

  const voos = async (l) =>
    (
      await page
        .locator(`[data-testid="base-row"][data-base-label="${l}"]`)
        .getByTestId('base-row-flights')
        .innerText()
    ).trim()
  const [a, b] = [await voos('A'), await voos('B')]
  check('painel das bases: a A tem o voo e a B nenhum', a === 'A-1' && b === '—', `${a} · ${b}`)

  const rotulos = await page.locator('.block-label').allInnerTexts()
  const dica = await basePin(page, 'B').getAttribute('title')
  check(
    'mapa: o voo diz a base, e o pino da outra diz que não tem voos',
    rotulos.includes('A-1') &&
      /sem voos/.test(dica ?? '') &&
      (await page.locator('.base-pin.idle').getAttribute('data-base-label')) === 'B',
    `${rotulos.join()} · ${dica}`,
  )
  await page.screenshot({ path: join(OUT, 'duas-bases-uma-rota.png') })

  const metrica = async () => (await page.getByTestId('stats-flights').innerText()).trim()
  check('métricas: o voo é da base A', /base A/.test(await metrica()), await metrica())

  const ditos = async () => {
    await page.getByTestId('preflight-pill').click()
    await abrirNotas(page)
    const texto = async (code) =>
      (await page.locator(`[data-code="${code}"]`).allInnerTexts()).join(' ')
    const out = {
      base: await texto('takeoff-base-one'),
      outra: await texto('takeoff-other-crosses'),
    }
    await page.keyboard.press('Escape')
    return out
  }
  const area = await ditos()
  check(
    'preflight: descola-se da A, e da B a recta atravessa a zona',
    /descola da base A/.test(area.base) && /Não descole da base B/.test(area.outra),
    JSON.stringify(area),
  )
  const [nome] = await download(page, headerExport(page), join(OUT, 'duas-bases.kmz'))
  check('o nome do ficheiro leva o voo da base', /_area.*_A-1\.kmz$/.test(nome), nome)

  // no Corredor, o mesmo
  await modo(page, /^Corredor$/)
  await exportReady(page)
  const corredor = await ditos()
  check(
    'corredor: o preflight e as métricas dizem a base',
    /descola da base A/.test(corredor.base) && /base A/.test(await metrica()),
    `${corredor.base} · ${await metrica()}`,
  )
  const [doCorredor] = await download(page, headerExport(page), join(OUT, 'duas-bases-co.kmz'))
  check('corredor: o nome do ficheiro também', /_corridor.*_A-1\.kmz$/.test(doCorredor), doCorredor)

  check('duas bases: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
