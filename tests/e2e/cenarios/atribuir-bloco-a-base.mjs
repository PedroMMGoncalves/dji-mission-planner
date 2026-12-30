import { basePin, baseRows, proposeAndWait, zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import {
  abrirNoPainel,
  closeDrawer,
  configure,
  marcarBase,
  marcarPontos,
  openDrawer,
  revelar,
} from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'

// Passar um bloco a uma base: o pino selecciona a base, o clique no bloco
// (rótulo ou célula) passa-o para ela; um segundo clique não o dá a outra
// base; Esc desselecciona e o clique volta a activar/desactivar; «Marcar
// base» dentro de uma célula cria a base (antes desactivava a célula).
scenario('atribuir-bloco-a-base', async () => {
  for (const split of ['Bateria', 'Faixas']) {
    const { page, errors } = await openMission({ area: fx.rect })
    await abrirNoPainel(page, 'missao')
    await page
      .locator('select')
      .filter({ has: page.locator('option[value="M300RTK"]') })
      .first()
      .selectOption('M300RTK')
    await configure(page, { tf: true, split })
    // as faixas são maiores do que a distância VLOS: não se propõem bases para elas
    if (split === 'Faixas') {
      await abrirNoPainel(page, 'bases')
      for (const x of [700, 2200]) {
        await marcarBase(page).click()
        await clickMap(page, x, 700)
      }
      await zonesReady(page)
      // a última marcada fica seleccionada
      await page.keyboard.press('Escape')
    } else await proposeAndWait(page)
    const rows0 = await baseRows(page)
    const [A, B] = rows0
    const hint = page.getByTestId('bases-click-hint')
    // sem base escolhida, está atrás do «?» da lista das bases (#164)
    await revelar(page, hint)
    check(
      `${split}: sem base seleccionada, o painel diz como passar blocos`,
      (await hint.isVisible()) &&
        (await hint.getAttribute('data-assign')) === 'off' &&
        /Atribuir blocos a esta base/.test(await hint.innerText()),
    )
    await basePin(page, B.label).click()
    check(
      `${split}: o pino selecciona a base e o painel diz que os cliques vão para ela`,
      (await hint.getAttribute('data-assign')) === 'on' &&
        new RegExp(`Base ${B.label} seleccionada`).test(await hint.innerText()),
    )
    // o rótulo do bloco de A, mesmo debaixo de um pino
    const blk = A.blocks[0]
    await page.locator(`.block-label [data-block-id="${blk}"]`).click()
    await page.waitForTimeout(800)
    let owner = (await baseRows(page)).find((r) => r.blocks.includes(blk))
    check(
      `${split}: o clique no bloco de ${A.label} passa-o para ${B.label}`,
      owner?.label === B.label,
      `bloco ${blk} -> ${owner?.label}`,
    )
    // segundo clique: fica em B (não roda para a base seguinte)
    await page.locator(`.block-label [data-block-id="${blk}"]`).click()
    await page.waitForTimeout(800)
    owner = (await baseRows(page)).find((r) => r.blocks.includes(blk))
    check(
      `${split}: um segundo clique deixa o bloco em ${B.label}`,
      owner?.label === B.label,
      `bloco ${blk} -> ${owner?.label}`,
    )
    // a célula (fora do rótulo) também serve: um ponto dentro dela, longe
    // do centro (onde a proposta costuma pôr os pinos)
    // (um bloco de outra base que não B; nas faixas, o contorno do bloco)
    const blk2 = (await baseRows(page))
      .filter((r) => r.label !== B.label)
      .flatMap((r) => r.blocks)
      .find((x) => x !== blk)
    if (blk2 != null) {
      const cell = await page.locator(`path.block-cell-${blk2}`).boundingBox()
      await page.mouse.click(cell.x + cell.width * 0.25, cell.y + cell.height * 0.75)
      await page.waitForTimeout(800)
      owner = (await baseRows(page)).find((r) => r.blocks.includes(blk2))
      check(
        `${split}: clicar dentro da célula do bloco (fora do rótulo) também o passa`,
        owner?.label === B.label,
        `bloco ${blk2} -> ${owner?.label}`,
      )
    }
    // com uma gaveta aberta, o Esc fecha a gaveta e a base continua
    // seleccionada (as bacias de visão, sozinhas na gaveta das bases, foram
    // para a secção: a gaveta é a da área)
    await openDrawer(page, 'area')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check(
      `${split}: com uma gaveta aberta, o Esc fecha a gaveta e a base fica seleccionada`,
      (await page.locator('[data-testid="drawer-area"]:visible').count()) === 0 &&
        (await hint.getAttribute('data-assign')) === 'on',
    )
    // Esc desselecciona
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    check(`${split}: Esc desselecciona a base`, (await hint.getAttribute('data-assign')) === 'off')
    if (split === 'Bateria') {
      // «Marcar base» com o clique dentro de uma célula: cria a base (o botão
      // da secção «Bases e segurança»; a gaveta da área abriu a dela)
      const n0 = (await baseRows(page)).length
      await abrirNoPainel(page, 'bases')
      await marcarBase(page).click()
      const lbl = await page.locator(`.block-label [data-block-id="${blk}"]`).boundingBox()
      await page.mouse.click(lbl.x + lbl.width / 2 + 30, lbl.y + lbl.height / 2 + 30)
      await page.waitForTimeout(800)
      check(
        'Bateria: «Marcar base» dentro de uma célula cria a base (não desactiva a célula)',
        (await baseRows(page)).length === n0 + 1,
        `${n0} -> ${(await baseRows(page)).length}`,
      )
      // ponto de inspecção dentro de uma célula: cria o ponto (antes
      // desactivava a célula)
      const blocks0 = (await baseRows(page)).reduce((n, r) => n + r.blocks.length, 0)
      const ip0 = (await savedProject(page))?.inspectPoints?.length ?? 0
      await openDrawer(page, 'extras')
      await marcarPontos(page).click()
      await closeDrawer(page)
      const cellI = await page.locator(`path.block-cell-${blk}`).boundingBox()
      await page.mouse.click(cellI.x + cellI.width * 0.7, cellI.y + cellI.height * 0.3)
      await page.waitForTimeout(1000)
      const ip1 = (await savedProject(page))?.inspectPoints?.length ?? 0
      const blocks1 = (await baseRows(page)).reduce((n, r) => n + r.blocks.length, 0)
      check(
        'Bateria: um ponto de inspecção dentro de uma célula cria o ponto (não desactiva a célula)',
        ip1 === ip0 + 1 && blocks1 === blocks0,
        `pontos ${ip0} -> ${ip1}; blocos ${blocks0} -> ${blocks1}`,
      )
      // «Marcar base» em cima da pega de mover a área (no centro dela)
      await openDrawer(page, 'extras')
      await marcarPontos(page).click()
      await closeDrawer(page)
      const nb0 = (await baseRows(page)).length
      await abrirNoPainel(page, 'bases')
      await marcarBase(page).click()
      await page.locator('.anchor-handle').first().click()
      await page.waitForTimeout(800)
      check(
        'Bateria: «Marcar base» com o clique na pega do centro da área cria a base',
        (await baseRows(page)).length === nb0 + 1,
        `${nb0} -> ${(await baseRows(page)).length}`,
      )
    }
    check(`${split}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
  }
  return {}
})
