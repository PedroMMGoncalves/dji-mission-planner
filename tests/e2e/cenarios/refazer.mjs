import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap, dragMarker } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, naBarra, openDrawer, undo } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'

// Refazer (#280): Ctrl+Y, Ctrl+Shift+Z e o botão ao lado de «Anular».

const gravado = async (page) => {
  await page.waitForTimeout(700)
  const { ring, holes, split } = await savedProject(page)
  return JSON.stringify([ring, holes ?? [], split.noFlyZones ?? []])
}
const tecla = async (page, t) => {
  await page.keyboard.press(t)
  await page.waitForTimeout(900)
}

scenario('refazer', async () => {
  const { page, errors } = await openMission({ area: fx.rect, dem: false })
  await abrirNoPainel(page, 'area')
  const limpa = await gravado(page)
  await naBarra(page).getByRole('button', { name: 'Desenhar zona', exact: true }).click()
  await page.getByTestId('zone-shape').getByRole('button', { name: 'Polígono' }).click()
  for (const [x, y] of [
    [1200, 800],
    [1600, 800],
    [1600, 1200],
  ])
    await clickMap(page, x, y)
  // a meio do desenho, o Ctrl+Shift+Z não tira vértices
  await page.keyboard.press('Control+Shift+z')
  await page.getByRole('button', { name: 'Concluir', exact: true }).first().click()
  const comZona = await gravado(page)
  await undo(page)
  const semZona = await gravado(page)
  await tecla(page, 'Control+y')
  check(
    'refazer: a zona criada volta com o Ctrl+Y',
    JSON.parse(comZona)[1]?.[0]?.length === 3 &&
      semZona === limpa &&
      (await gravado(page)) === comZona,
    `${JSON.parse(comZona)[1].length} e ${JSON.parse(semZona)[1].length} zonas`,
  )

  await dragMarker(page, page.locator('.anchor-handle'), 50, -20)
  const movida = await gravado(page)
  await undo(page)
  const antes = await gravado(page)
  await tecla(page, 'Control+Shift+z')
  check(
    'refazer: a área movida volta com o Ctrl+Shift+Z',
    antes === comZona && movida !== comZona && (await gravado(page)) === movida,
  )

  // num campo em que se está a escrever as teclas são do browser
  await undo(page)
  const campo = page.getByTestId('area-turn').locator('input')
  await campo.focus()
  await page.keyboard.type('7')
  await tecla(page, 'Control+y')
  await tecla(page, 'Control+Shift+z')
  check('refazer: a escrever num campo não mexe na área', (await gravado(page)) === comZona)
  await campo.fill('')

  await configure(page, { split: 'Quadrícula' })
  await openDrawer(page, 'divisao')
  const botao = page.getByRole('button', { name: 'Refazer (Ctrl+Y)' })
  const activo = await botao.isEnabled()
  await page.screenshot({ path: join(OUT, 'refazer.png') })
  await botao.click()
  await page.waitForTimeout(900)
  check(
    'refazer: o botão, ao lado de «Anular», faz o mesmo e apaga-se',
    activo && (await gravado(page)) === movida && !(await botao.isEnabled()),
  )
  await page.getByRole('button', { name: 'Anular (Ctrl+Z)' }).click()
  await page.waitForTimeout(600)
  await page.keyboard.press('Escape')
  await page.locator('.anchor-handle').focus()
  await page.keyboard.press('ArrowRight')
  const nova = await gravado(page)
  await tecla(page, 'Control+y')
  check(
    'refazer: uma alteração nova deita fora o que havia por refazer',
    nova !== comZona && (await gravado(page)) === nova,
  )
  check('refazer: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
