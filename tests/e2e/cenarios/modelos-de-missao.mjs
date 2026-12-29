import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { panelExport } from '../apoio/exportar.mjs'
import { caixaM, clickMap } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { abrirNoPainel, configure, label, modo, TF, undo } from '../apoio/painel.mjs'
import { savedProject } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'

// Modelos de missão (#163): uma configuração gravada numa área aplica-se
// noutra sem mexer no que é do local (contorno, ângulo, zonas, bases, células
// desactivadas), desfaz-se num só passo, também a partir de outro modo, e vai
// e volta por um ficheiro. Tudo num ecrã de 1024 x 768, pelo teclado onde se
// pode.
scenario('modelos-de-missao', async () => {
  const { page, errors } = await openMission({
    area: fx.rect,
    dem: false,
    viewport: { width: 1024, height: 768 },
  })
  const cartao = page.getByTestId('mission-templates')
  const id = (x) => page.getByTestId(x)
  const guardado = async () => {
    await page.waitForTimeout(1300)
    return savedProject(page)
  }
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  /** As chaves do projecto em que `a` e `b` diferem. */
  const difere = (a, b) => Object.keys({ ...a, ...b }).filter((k) => !igual(a[k], b[k]))
  const captura = (n) => page.screenshot({ path: join(OUT, `modelos-${n}.png`) })
  const aeronave = async (valor) => {
    await abrirNoPainel(page, 'missao')
    await id('card-missao')
      .locator('select')
      .filter({ has: page.locator('option[value="M300RTK"]') })
      .first()
      .selectOption(valor)
  }
  const altura = async (m) => {
    await abrirNoPainel(page, 'voo')
    const campo = id('card-voo')
      .locator('label', { hasText: /Altura acima da descolagem|Altura AGL|Altitude/ })
      .locator('input')
      .first()
    await campo.fill(String(m))
    await campo.press('Tab')
  }
  const uteis = async (min) => {
    await abrirNoPainel(page, 'divisao')
    await id('mission-useful').fill(String(min))
    await id('mission-useful').press('Tab')
  }
  const aplicar = async (nome) => {
    await abrirNoPainel(page, 'missao')
    await id('template-menu').click()
    await id('template-apply').filter({ hasText: nome }).first().click()
  }

  /* ---- gravar, na primeira área ---- */
  await aeronave('M300RTK')
  await altura(62)
  await configure(page, { tf: true, split: 'Bateria' })
  await uteis(21)
  const origem = await guardado()
  await abrirNoPainel(page, 'missao')
  await cartao.scrollIntoViewIfNeeded()
  await id('template-menu').click()
  await captura('vazio')
  check(
    'modelos: sem nenhum, o menu di-lo',
    /Ainda não há modelos/.test(await page.getByRole('menu').innerText()),
  )
  await page.keyboard.press('Escape')
  await id('template-save').click()
  await captura('gravar')
  check(
    'modelos: o nome proposto fica seleccionado, pronto a substituir',
    await page.evaluate(
      () =>
        document.activeElement?.tagName === 'INPUT' &&
        document.activeElement.selectionEnd - document.activeElement.selectionStart > 5,
    ),
  )
  await page.keyboard.type('Ortofoto 62')
  await page.keyboard.press('Enter')
  await id('template-saved').waitFor({ timeout: 5000 })
  // o mesmo nome com a mesma configuração não pergunta; com outra, pergunta
  await altura(80)
  await abrirNoPainel(page, 'missao')
  await id('template-save').click()
  await page.keyboard.type('ORTOFOTO 62')
  await page.keyboard.press('Enter')
  const pergunta = await id('template-save-form').innerText()
  await captura('substituir')
  check(
    'modelos: um nome que já existe pergunta antes de substituir',
    /Já existe/.test(pergunta) && /Substituir/.test(pergunta),
  )
  await page.keyboard.press('Escape')

  /* ---- outra área, com outra configuração e coisas do local ---- */
  const outra = join(OUT, 'modelos-outra.geojson')
  const anel = [toLL(0, 0), toLL(2200, 300), toLL(2000, 1500), toLL(-200, 1200)]
  const zona = [toLL(900, 700), toLL(1050, 700), toLL(1050, 850), toLL(900, 850)]
  writeFileSync(
    outra,
    JSON.stringify({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [
          [...anel, anel[0]],
          [...zona, zona[0]],
        ],
      },
    }),
  )
  await page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]').setInputFiles(outra)
  await page.waitForTimeout(1500)
  await abrirNoPainel(page, 'area')
  await id('zone-kind-1')
    .getByRole('button', { name: /Não sobrevoar/ })
    .click()
  await aeronave('M3E')
  await altura(100)
  await abrirNoPainel(page, 'voo')
  await label(page, TF).uncheck()
  await configure(page, { split: 'Quadrícula' })
  await page.waitForTimeout(1000)
  await clickMap(page, 400, 500, caixaM([...anel, anel[0]]))
  const antes = await guardado()
  check(
    'modelos: a segunda área tem a sua zona e uma célula desactivada',
    antes.split.noFlyZones.length === 1 && antes.disabledTiles.length === 1,
    `zonas ${antes.split.noFlyZones}, células ${antes.disabledTiles}`,
  )

  /* ---- aplicar, pelo teclado ---- */
  await abrirNoPainel(page, 'missao')
  await id('template-menu').focus()
  await page.keyboard.press('ArrowDown')
  await captura('menu')
  await page.keyboard.press('Enter')
  await id('template-applied').waitFor({ timeout: 5000 })
  const depois = await guardado()
  await captura('aplicado')
  check(
    'modelos: noutra área, a mesma aeronave, bateria, segurança e seguimento de terreno',
    // o RTK desligado pode vir escrito ou em falta
    igual(difere({ rtk: false, ...depois.drone }, { rtk: false, ...origem.drone }), []) &&
      ['battery', 'safety', 'terrainFollow'].every((k) => igual(depois[k], origem[k])),
    difere(depois, origem).join(','),
  )
  check(
    'modelos: os mesmos parâmetros de voo e a mesma divisão, salvo o que é do local',
    difere(depois.params, origem.params).every((k) => k === 'angle') &&
      depois.params.altitude === 62 &&
      depois.split.mode === 'battery' &&
      depois.battery.usefulMin === 21,
    `${difere(depois.params, origem.params)} | ${difere(depois.split, origem.split)}`,
  )
  check(
    'modelos: a área, os buracos, as zonas, o ângulo e as bases ficam como estavam',
    ['ring', 'holes', 'anchor', 'bases', 'missionName', 'areaOrigin', 'inspectPoints'].every((k) =>
      igual(depois[k], antes[k]),
    ) &&
      depois.params.angle === antes.params.angle &&
      igual(depois.split.noFlyZones, antes.split.noFlyZones) &&
      depois.split.noFlyMarginM === antes.split.noFlyMarginM,
  )
  // o foco voltou ao botão do menu: o Ctrl+Z chega à página
  await page.keyboard.press('Control+z')
  const desfeito = await guardado()
  check(
    'modelos: um só Ctrl+Z repõe o projecto inteiro, com a célula desactivada',
    igual(desfeito, antes) && (await id('template-applied').count()) === 0,
    difere(desfeito, antes).join(','),
  )
  await aplicar('Ortofoto 62')
  await id('template-applied').getByRole('button', { name: 'Desfazer' }).click()
  const botao = await guardado()
  check('modelos: «Desfazer» faz o mesmo', igual(botao, antes), difere(botao, antes).join(','))

  /* ---- cada modo mostra os seus; desfazer a partir do outro ---- */
  await aplicar('Ortofoto 62')
  await modo(page, /^Geofísica$/)
  await abrirNoPainel(page, 'missao')
  await id('template-menu').click()
  check('modelos: a Geofísica não mostra os da Área', (await id('template-apply').count()) === 0)
  await page.keyboard.press('Escape')
  await id('template-save').click()
  await page.keyboard.type('Magnetómetro')
  await page.keyboard.press('Enter')
  await id('template-saved').waitFor({ timeout: 5000 })
  const geo = await guardado()
  await altura(90)
  await configure(page, { split: 'Linhas' })
  const geoMudado = await guardado()
  await aplicar('Magnetómetro')
  await captura('geofisica')
  const geoAplicado = await guardado()
  check(
    'modelos: na Geofísica, o modelo repõe a altura e a divisão por bateria',
    geoMudado.params.altitude === 90 &&
      geoMudado.split.mode === 'lines' &&
      geoAplicado.split.mode === 'battery' &&
      igual(geoAplicado.params, geo.params),
    difere(geoAplicado.params, geo.params).join(','),
  )
  await undo(page)
  check('modelos: e um Ctrl+Z desfá-lo', igual(await guardado(), geoMudado))
  await undo(page)
  const doOutro = await guardado()
  // a Geofísica fica na memória como se deixou (#263)
  const { modeMemory } = doOutro
  check(
    'modelos: desfeito a partir da Geofísica, volta à Área com o que ela tinha',
    difere(doOutro, antes).join() === 'modeMemory' && (await id('area-payload').count()) === 0,
    difere(doOutro, antes).join(','),
  )
  check(
    'modelos: e a Geofísica guarda a altura e a divisão que lá se escolheram',
    modeMemory?.params.altitude === 90 && modeMemory.splitMode === 'lines',
    JSON.stringify(modeMemory),
  )

  /* ---- exportar, apagar e importar ---- */
  await abrirNoPainel(page, 'missao')
  await id('template-menu').click()
  await id('template-manage').click()
  const gestor = id('template-manager')
  await gestor.scrollIntoViewIfNeeded()
  await captura('gerir')
  const ficheiro = await panelExport(
    page,
    gestor.getByRole('button', { name: /^Exportar todos/ }),
    join(OUT, 'modelos.json'),
  )
  const json = JSON.parse(readFileSync(ficheiro, 'utf8'))
  check(
    'modelos: o ficheiro leva os dos dois modos e nenhuma coordenada',
    json.templates.length === 2 &&
      !/ring|bases|noFlyZones|magCalLon|"angle"|missionName/.test(JSON.stringify(json)),
    json.templates.map((x) => x.name).join(', '),
  )
  await gestor.getByRole('button', { name: 'Apagar o modelo Ortofoto 62' }).click()
  await captura('apagar')
  check(
    'modelos: apagar pergunta antes',
    /Apagar «Ortofoto 62» deste browser\?/.test(await gestor.innerText()) &&
      (await page.evaluate(() => document.activeElement?.textContent)) === 'Cancelar',
    'com o foco em «Cancelar»',
  )
  await gestor.getByRole('button', { name: 'Apagar', exact: true }).click()
  check('modelos: apagado, sai da lista', (await id('template-row').count()) === 0)
  await id('template-file').setInputFiles(ficheiro)
  await id('template-imported').waitFor({ timeout: 5000 })
  await captura('importado')
  check(
    'modelos: importado, volta à lista; o da Geofísica já cá estava igual e não se repete',
    (await id('template-row').count()) === 1 &&
      /importados: 1\. Já existiam, iguais: 1/.test(await id('template-imported').innerText()) &&
      /Exportar todos \(2\)/.test(await gestor.innerText()),
    await id('template-imported').innerText(),
  )

  const escreve = (nome, dados) => {
    const f = join(OUT, nome)
    writeFileSync(f, typeof dados === 'string' ? dados : JSON.stringify(dados))
    return f
  }
  const recusa = async (f) => {
    await id('template-file').setInputFiles(f)
    await id('template-error').waitFor({ timeout: 5000 })
    return id('template-error').innerText()
  }
  const lixo = await recusa(escreve('modelos-lixo.json', '{ isto não é JSON'))
  await captura('invalido')
  const projecto = await recusa(escreve('modelos-projecto.json', antes))
  const orto = json.templates.find((x) => x.name === 'Ortofoto 62')
  const futuro = await recusa(
    escreve('modelos-futuro.json', {
      ...json,
      templates: [{ ...orto, drone: { ...orto.drone, aircraftId: 'M999' } }],
    }),
  )
  check(
    'modelos: um ficheiro inválido, um projecto e uma aeronave desconhecida dizem o que são',
    /não é JSON/.test(lixo) && /Abrir projecto/.test(projecto) && /aeronave «M999»/.test(futuro),
    [lixo, projecto, futuro].join(' | '),
  )
  check('modelos: e não mudam nada', igual(await guardado(), doOutro))

  // o mesmo nome com outra configuração e uma bateria que não há aqui
  const outraBateria = {
    ...orto,
    battery: { batteryId: 'bateria-9', label: 'TB65 velhas', usefulMin: 19 },
  }
  await id('template-file').setInputFiles(
    escreve('modelos-conflito.json', { ...json, templates: [outraBateria] }),
  )
  await id('template-conflict').waitFor({ timeout: 5000 })
  await captura('conflito')
  await id('template-conflict').getByRole('button', { name: 'Ficar com os dois' }).click()
  await aplicar('Ortofoto 62 (2)')
  const aviso = await id('template-applied').innerText()
  await captura('bateria')
  const semBateria = await guardado()
  check(
    'modelos: a bateria que falta neste browser diz-se, e não herda o tempo útil dela',
    /TB65 velhas/.test(aviso) && semBateria.battery.usefulMin !== 19,
    `${aviso.split('\n')[1]} | ${semBateria.battery.usefulMin} min`,
  )
  await undo(page)

  // armazenamento cheio: diz que não gravou, e a lista fica como estava
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError')
    }
  })
  await abrirNoPainel(page, 'missao')
  await id('template-save').click()
  await page.keyboard.type('Sem espaço')
  await page.keyboard.press('Enter')
  check(
    'modelos: com o armazenamento cheio, diz que não gravou',
    /recusou gravar/.test(await id('template-error').innerText()) &&
      (await id('template-saved').count()) === 0,
  )
  check('modelos: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
