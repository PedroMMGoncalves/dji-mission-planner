import { basePin, baseRows, proposeAndWait, savedBase } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { dragMarker } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, revelar, undo } from '../apoio/painel.mjs'

// Ctrl+Z desfaz a última edição de qualquer tipo, pela ordem: o raio
// escrito numa base (um passo, tecla a tecla), a base arrastada, a
// atribuição manual de um bloco e a própria proposta de bases.
scenario('bases-desfazer', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { tf: true, split: 'Bateria' })
  await proposeAndWait(page)
  const rows0 = await baseRows(page)
  const layout0 = rows0.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' ')
  check('desfazer: a proposta dá pelo menos duas bases', rows0.length >= 2, layout0)

  // 1) atribuição manual: seleccionada a base B (o pino), o bloco de A passa para ela
  const A = rows0[0]
  const blk = A.blocks[0]
  await basePin(page, rows0[1].label).click()
  await page.locator(`.block-label [data-block-id="${blk}"]`).click()
  await page.waitForTimeout(1200)
  let rows = await baseRows(page)
  const owner = rows.find((r) => r.blocks.includes(blk))
  check(
    'desfazer: com a base B seleccionada, o clique no bloco passa-o para B',
    owner && owner.label === rows0[1].label,
    `bloco ${blk}: ${A.label} -> ${owner?.label}`,
  )
  // 2) a base A arrastada (sem base seleccionada: Esc)
  await page.keyboard.press('Escape')
  const ptA0 = (await savedBase(page, 'A'))?.point
  await dragMarker(page, basePin(page, 'A'), 90, 60)
  const ptA1 = (await savedBase(page, 'A'))?.point
  check('desfazer: a base A foi arrastada', ptA0 && ptA1 && ptA0.join() !== ptA1.join())
  // 3) o raio da base B escrito tecla a tecla
  const radius = page.locator(
    `[data-testid="base-row"][data-base-label="${rows0[1].label}"] [data-testid="base-radius"]`,
  )
  // no detalhe da base, que se abre na linha da tabela
  await revelar(page, radius)
  await radius.click()
  await page.keyboard.type('150')
  await page.evaluate(() => document.activeElement?.blur?.())
  await page.waitForTimeout(1200)
  check(
    'desfazer: raio da base B em 150 m',
    (await savedBase(page, rows0[1].label))?.radiusM === 150,
  )

  // Ctrl+Z: o raio inteiro num passo; a base A fica onde foi arrastada
  await undo(page)
  const B1 = await savedBase(page, rows0[1].label)
  check(
    'desfazer: um Ctrl+Z repõe o raio escrito (as três teclas são um passo)',
    B1 && B1.radiusM == null && (await savedBase(page, 'A'))?.point.join() === ptA1.join(),
    `raio ${B1?.radiusM}`,
  )
  // Ctrl+Z: a base A volta onde estava
  await undo(page)
  check(
    'desfazer: o Ctrl+Z seguinte repõe a base arrastada',
    (await savedBase(page, 'A'))?.point.join() === ptA0.join(),
  )
  rows = await baseRows(page)
  check(
    'desfazer: … sem desfazer ainda a atribuição',
    rows.find((r) => r.blocks.includes(blk))?.label === owner?.label,
  )
  // Ctrl+Z: o bloco volta à base A
  await undo(page)
  rows = await baseRows(page)
  check(
    'desfazer: o Ctrl+Z seguinte repõe a atribuição manual',
    rows.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' ') === layout0,
    rows.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' '),
  )
  // Ctrl+Z: a proposta inteira sai
  await undo(page)
  check('desfazer: e depois a proposta de bases', (await baseRows(page)).length === 0)
  check('desfazer: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
