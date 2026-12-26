import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { baseRows, proposeAndWait } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, coresDoSimbolo, revelar, undo } from '../apoio/painel.mjs'

// «Juntar blocos a esta base», à mão: o botão da base entra no modo de juntar
// sem mexer em nada; cada clique num bloco passa-o para a base, e só esse;
// «Terminar» sai, e o Ctrl+Z desfaz um clique de cada vez.
scenario('juntar-a-esta-base', async () => {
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
  check('juntar: a proposta dá pelo menos duas bases', rows0.length >= 2, layout0)
  const A = rows0[0]
  // «Juntar blocos a esta base» na linha de A: entra no modo de juntar à mão
  // (não mexe em nada sozinho)
  const rowA = page.locator(`[data-testid="base-row"][data-base-label="${A.label}"]`)
  // no detalhe da base, que se abre na linha da tabela
  await revelar(page, rowA.getByTestId('base-gather'))
  await rowA.getByTestId('base-gather').click()
  await page.waitForTimeout(400)
  check(
    'juntar: o botão entra no modo de juntar à mão e não mexe em nada sozinho',
    (await rowA.getByTestId('base-gather-on').count()) === 1 &&
      (await page.getByTestId('bases-click-hint').getAttribute('data-assign')) === 'on' &&
      (await baseRows(page)).map((r) => `${r.label}:${r.blocks.join('.')}`).join(' ') === layout0,
  )
  // clicar em blocos de outras bases: o rótulo de um, a célula de outro
  const others = rows0.filter((r) => r.label !== A.label && r.blocks.length)
  const pick1 = others[0].blocks[0]
  const pick2 = (others[1] ?? others[0]).blocks.at(-1)
  await page.locator(`.block-label [data-block-id="${pick1}"]`).click()
  await page.waitForTimeout(600)
  if (pick2 !== pick1) {
    const cell = await page.locator(`path.block-cell-${pick2}`).boundingBox()
    await page.mouse.click(cell.x + cell.width * 0.25, cell.y + cell.height * 0.75)
    await page.waitForTimeout(600)
  }
  const rows = await baseRows(page)
  const mine = rows.find((r) => r.label === A.label)
  const moved = new Set([pick1, pick2])
  check(
    'juntar: os blocos clicados passam para a base, e só esses',
    [...moved].every((b) => mine.blocks.includes(b)) &&
      mine.blocks.length === A.blocks.length + moved.size &&
      rows0.every((r) =>
        r.blocks
          .filter((b) => !moved.has(b))
          .every((b) => rows.find((x) => x.label === r.label)?.blocks.includes(b)),
      ),
    rows.map((r) => `${r.label}:${r.blocks.join('.')}`).join(' '),
  )
  // «Terminar» sai do modo
  await rowA.getByTestId('base-gather-done').click()
  await page.waitForTimeout(300)
  check(
    'juntar: «Terminar» sai do modo de juntar',
    (await page.getByTestId('bases-click-hint').getAttribute('data-assign')) === 'off' &&
      (await rowA.getByTestId('base-gather-on').count()) === 0,
  )
  // Ctrl+Z desfaz um bloco de cada vez
  for (let i = 0; i < moved.size; i++) await undo(page)
  const back = (await baseRows(page)).map((r) => `${r.label}:${r.blocks.join('.')}`).join(' ')
  check('juntar: Ctrl+Z repõe os blocos, um passo por clique', back === layout0, back)
  // vista 3D com bases: cada voo na cor da sua base, sem erros
  await page.getByRole('button', { name: /Vista 3D|3D View/ }).click()
  await page.waitForSelector('canvas', { timeout: 15000 })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: join(OUT, 'juntar-3d.png') })
  check('juntar: a vista 3D com bases abre sem erros', errors.length === 0, errors.join(' | '))
  // a legenda nas cores da cena: a rota e os waypoints nas cores das bases
  // (as dos pinos do mapa, por baixo da vista)
  const l3d = page.getByTestId('map3d-legend')
  const abrir3d = l3d.getByTestId('map3d-legend-toggle')
  if ((await abrir3d.getAttribute('aria-expanded')) !== 'true') await abrir3d.click()
  const rgb = (cores) =>
    page.evaluate(
      (cs) =>
        cs.map((c) => {
          const e = document.createElement('i')
          e.style.color = c
          document.body.append(e)
          const v = getComputedStyle(e).color
          e.remove()
          return v
        }),
      cores,
    )
  const pinos = new Set(
    await rgb(
      await page.locator('.base-pin').evaluateAll((els) => els.map((e) => e.style.background)),
    ),
  )
  const rota3d = await rgb(await coresDoSimbolo(l3d.getByTestId('map3d-legend-route')))
  const pontos3d = await rgb(await coresDoSimbolo(l3d.getByTestId('map3d-legend-waypoints')))
  check(
    'juntar: na legenda 3D, a rota e os waypoints nas cores das bases',
    rota3d.length >= 1 &&
      [...rota3d, ...pontos3d].every((c) => pinos.has(c)) &&
      /Cor da base/.test(await l3d.getByTestId('map3d-legend-route').innerText()),
    `${rota3d} / ${pontos3d} · pinos ${[...pinos]}`,
  )
  await page.keyboard.press('Escape')
  check('juntar: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
