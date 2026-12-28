import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { abrirNoPainel } from '../apoio/painel.mjs'
import { comProjecto, savedProject } from '../apoio/projecto.mjs'
import { toLL, toM } from '../fixtures.mjs'

// Com um vértice escolhido, o lado a âmbar no mapa, o da caixa e o da lista de alinhar são
// o mesmo: o que chega ao vértice, que é o que a caixa muda.

const caixa = (x0, y0, x1, y1) => [toLL(x0, y0), toLL(x1, y0), toLL(x1, y1), toLL(x0, y1)]

scenario('lado-do-vertice', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      ring: caixa(0, 0, 300, 200),
      holes: [caixa(60, 60, 160, 110)],
      areaOrigin: 'draw',
    },
  )
  await abrirNoPainel(page, 'voo')
  const lado = page.locator('path.area-side')
  const medida = async () => {
    const b = await lado.first().boundingBox()
    return b && (b.height > b.width ? 'vertical' : 'horizontal')
  }
  const caixaV = page.getByTestId('vertex-box')
  const campo = (id) => caixaV.getByTestId(id).inputValue()
  const lista = page.getByTestId('side-select')

  await page.getByRole('button', { name: 'Vértice 3 da área' }).click()
  await caixaV.waitFor({ timeout: 5000 })
  const da3 = [
    await campo('vertex-length'),
    await campo('vertex-azimuth'),
    await medida(),
    await lado.count(),
    await lista.inputValue(),
  ]
  check(
    'vértice 3: a caixa, o lado a âmbar e a lista são os do lado 2→3 (200 m, vertical)',
    Math.abs(Number(da3[0]) - 200) < 2 &&
      ['0.00', '360.00'].includes(da3[1]) &&
      da3[2] === 'vertical' &&
      da3[3] === 1 &&
      da3[4] === '1' &&
      /Lado 2→3/.test(await caixaV.innerText()),
    da3.join(' · '),
  )
  await caixaV.getByTestId('vertex-length').fill('250')
  await caixaV.getByTestId('vertex-length').press('Enter')
  await page.waitForTimeout(900)
  const [x, y] = toM(...(await savedProject(page)).ring[2])
  check(
    'vértice 3: escrever 250 alonga o lado a âmbar',
    Math.abs(x - 300) < 2 && Math.abs(y - 250) < 2 && (await medida()) === 'vertical',
    `${x.toFixed(1)}, ${y.toFixed(1)}`,
  )
  // o primeiro vértice: o lado que lhe chega é o último
  await page.getByRole('button', { name: 'Vértice 1 da área' }).click()
  await page.waitForTimeout(300)
  check(
    'vértice 1: é o lado 4→1',
    /Lado 4→1/.test(await caixaV.innerText()) && (await lista.inputValue()) === '3',
    await lista.inputValue(),
  )
  await page.getByRole('button', { name: 'Vértice 3 da zona Z1' }).click()
  await page.waitForTimeout(300)
  check(
    'vértice de uma zona: o lado dela que a caixa muda também fica a âmbar',
    /Lado 2→3/.test(await caixaV.innerText()) &&
      (await lado.count()) === 1 &&
      (await medida()) === 'vertical' &&
      (await lista.inputValue()) === '',
    `${await lado.count()} lado(s), ${await medida()}`,
  )
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  check('largado o vértice, não fica lado nenhum', (await lado.count()) === 0)
  check('lado do vértice: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
