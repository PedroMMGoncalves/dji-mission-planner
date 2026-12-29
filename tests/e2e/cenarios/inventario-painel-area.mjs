import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { clickMap } from '../apoio/mapa.mjs'
import { openMission } from '../apoio/pagina.mjs'
import { closeDrawer, DOWNLOAD_GLOBAL, inv, reach } from '../apoio/painel.mjs'

/*
 * Inventário: todos os controlos do painel da área antes dos cartões (Missão,
 * Drone / Sensor, Parâmetros de voo, Orientação das linhas, Expansão, Área de
 * levantamento, Bases, Divisão em blocos, Terreno, GCPs, Pontos de inspecção),
 * levantado do painel antigo antes da mudança (e verificado contra ele), com
 * o cartão onde ficaram: a exportação por voo e por base passou do painel
 * das bases para o cartão «Resumo e exportar», e as formas da área
 * (polígono, rectângulo, quadrado) do cartão «Área e relevo» para a barra de
 * desenho sobre o mapa ('mapa'), que tem também «Marcar base» e «Marcar
 * pontos de inspecção» (os dos cartões 5 e 6). Agrupados pelo estado que os
 * mostra. Os cartões são secções que fecham, uma aberta de cada vez: o
 * inventário parte delas como abrem e reach() abre a secção (fechando a
 * outra), a gaveta, o grupo da gaveta ou o detalhe da base de cada
 * controlo. «Seleccionar a base A» (o rótulo da base) e «Atribuir blocos a
 * esta base» eram a mesma acção com dois nomes: fica o segundo, no detalhe
 * da base; «Disparo por», «Paragem nos waypoints» e o tipo do sensor
 * próprio passaram de listas e botões de rádio a controlos segmentados
 * (grupos de botões).
 */
const INVENTARIO_INICIO = [
  ['missao', 'nome da missão', (r) => r.getByPlaceholder(/nome-da-missao/)],
  ['missao', 'Guardar projecto', inv.btn(/Guardar projecto/)],
  ['missao', 'Abrir projecto', inv.btn(/Abrir projecto/)],
  [
    'missao',
    'aeronave',
    (r, page) => r.locator('select').filter({ has: page.locator('option[value="M300RTK"]') }),
  ],
  ['missao', 'RTK', inv.field(/Posicionamento RTK/)],
  ['missao', 'preset de missão', inv.field(/Tipo de levantamento/)],
  ['voo', 'altitude', inv.field(/^Altura acima da descolagem|^Altura AGL|^Altitude/)],
  ['voo', 'GSD', inv.field(/^GSD/)],
  ['voo', 'velocidade', inv.field(/^Velocidade/)],
  ['voo', 'sobreposição frontal', inv.field(/Sobreposição frontal/)],
  ['voo', 'sobreposição lateral', inv.field(/Sobreposição lateral/)],
  ['voo', 'espaçamento manual', inv.field(/Espaçamento manual/)],
  ['voo', 'disparo por', inv.group(/Disparo por/)],
  ['voo', 'intervalo de disparo manual', inv.id('interval-manual')],
  ['voo', 'rumo da aeronave', inv.id('heading-mode')],
  ['voo', 'inclinação do gimbal', inv.field(/Inclinação do gimbal/)],
  ['voo', 'overshoot', inv.field(/Prolongamento por linha/)],
  ['voo', 'direcção das linhas (cursor)', (r) => r.locator('input[type=range][max="360"]')],
  [
    'voo',
    'direcção das linhas (graus)',
    (r) => r.locator('input[type=number][aria-label^="Direcção das linhas"]'),
  ],
  ['voo', '∥ Paralelas', inv.btn(/Paralelas/)],
  ['voo', '⊥ Perpendic.', inv.btn(/Perpendic/)],
  ['voo', '∠ Oblíquas 45°', inv.btn(/Oblíquas 45/)],
  ['voo', 'Menos linhas', inv.exact('Menos linhas')],
  ['voo', 'dupla grelha (crosshatch)', inv.field(/crosshatch/)],
  ['voo', 'fiada de amarração', inv.field(/Linha transversal de amarração/)],
  ['voo', 'expansão 0 %', inv.exact('0%')],
  ['voo', 'expansão 10 %', inv.exact('10%')],
  ['voo', 'expansão 20 %', inv.exact('20%')],
  ['voo', 'expansão 30 %', inv.exact('30%')],
  ['voo', 'seguir terreno', inv.field(/Seguir o terreno/)],
  ['mapa', 'Polígono', inv.btn(/Polígono/)],
  ['mapa', 'Rectângulo', inv.btn(/Rectângulo/)],
  ['mapa', 'Quadrado', inv.btn(/^Quadrado/)],
  // a mesma acção do cartão 5 e da gaveta do 6, com o mesmo nome («Base» e
  // «Inspecção» são os rótulos curtos)
  ['mapa', 'Marcar base (Base)', inv.btn(/^Marcar base$/)],
  ['mapa', 'Marcar pontos de inspecção (Inspecção)', inv.btn(/^Marcar pontos de inspecção$/)],
  ['area', 'Importar área', inv.btn(/Importar área/)],
  ['area', 'Descarregar relevo global', inv.btn(DOWNLOAD_GLOBAL)],
  ['area', 'Importar MDT', inv.btn(/Importar MDT/)],
  ['area', 'Perfil de elevação', inv.btn(/Perfil de elevação/)],
  ['divisao', 'divisão: Voo único', inv.exact('Voo único')],
  ['divisao', 'divisão: Linhas', inv.radio('Linhas inteiras')],
  ['divisao', 'divisão: Faixas', inv.radio('Faixas')],
  ['divisao', 'divisão: Bateria', inv.exact('Bateria')],
  ['divisao', 'divisão: Mosaico', inv.radio('Quadrícula')],
  ['bases', 'Marcar base', inv.btn(/Marcar base/)],
  ['bases', 'Remover base', inv.btn(/Remover base/)],
  ['extras', 'planear GCPs', inv.field(/Planear posições de GCPs/)],
  ['extras', 'marcar pontos de inspecção', inv.btn(/Marcar pontos de inspecção/)],
]
const INVENTARIO_DRONE = [
  [
    'missao',
    'payload / sensor',
    (r, page) => r.locator('select').filter({ has: page.locator('option[value="P1"]') }),
  ],
  ['missao', 'posição do payload', inv.field(/Posição do payload/)],
  ['missao', 'FOV de trabalho (LiDAR)', inv.field(/FOV de trabalho/)],
  ['missao', 'FOV nominal', inv.exact('Nominal')],
]
const INVENTARIO_CUSTOM = [
  ['missao', 'largura do sensor', inv.field(/Largura sensor/)],
  ['missao', 'altura do sensor', inv.field(/Altura sensor/)],
  ['missao', 'distância focal', inv.field(/Distância focal/)],
  ['missao', 'largura da imagem', inv.field(/Largura imagem/)],
  // o que o KMZ declara: escolhido pelo nome, sem omissão (eram dois campos
  // numéricos, com 60 e 50 escritos, num grupo fechado)
  ['missao', 'aeronave declarada', inv.id('declared-aircraft')],
  ['missao', 'câmara declarada', inv.id('declared-camera')],
]
const INVENTARIO_DESENHO = [
  ['area', 'Anular último', inv.btn(/Anular último/)],
  ['area', 'Concluir', inv.exact('Concluir')],
]
const INVENTARIO_RECTANGULO = [
  ['area', 'rectângulo: por um lado', inv.exact('Por um lado')],
  ['area', 'rectângulo: pelo centro', inv.exact('Pelo centro')],
  ['area', 'rectângulo por um lado: Anular último', inv.btn(/Anular último/)],
]
const INVENTARIO_ANCORA = [
  ['area', 'tamanho rápido 250²', inv.exact('250²')],
  ['area', 'tamanho rápido 500²', inv.exact('500²')],
  ['area', 'tamanho rápido 750²', inv.exact('750²')],
  ['area', 'tamanho rápido 1000²', inv.exact('1000²')],
  ['area', 'comprimento', inv.field(/^Comprimento/)],
  ['area', 'largura', inv.field(/^Larguram?$/)],
  ['area', 'orientação da forma', inv.field(/^Orientação°?$/)],
  ['area', 'grelha de réplicas: colunas', inv.field(/^Colunas/)],
  ['area', 'grelha de réplicas: linhas', inv.field(/^Filas \(/)],
]
const INVENTARIO_AREA = [
  ['area', 'Limpar área', inv.btn(/Limpar área/)],
  ['area', 'rodar a área (graus)', (r) => r.getByTestId('area-turn').locator('input')],
  ['area', 'Rodar a área', inv.exact('Rodar a área')],
  ['area', 'Importar zonas', inv.exact('Importar zonas')],
  ['area', 'camada de referência', inv.exact('Carregar camada de referência')],
  ['voo', 'alinhar com um lado', inv.id('side-select')],
  ['voo', 'linhas paralelas a um lado', inv.exact('Linhas paralelas a este lado')],
  ['area', 'o ficheiro é MDT', inv.id('dem-surface-dtm')],
  ['area', 'o ficheiro é MDS', inv.id('dem-surface-dsm')],
  ['area', 'reimportar MDT', inv.btn(/Importar MDT/)],
  ['area', 'relevo global (de novo)', inv.btn(DOWNLOAD_GLOBAL)],
  // a sugestão de gimbal caiu (M2-T9): fica só a do ângulo das linhas
  ['area', 'declive: linhas', inv.btn(/^Linhas a \d+°$/)],
  ['voo', 'tolerância vertical', inv.field(/Tolerância vertical/)],
  ['voo', 'paragem nos waypoints', inv.group(/Paragem nos waypoints/)],
  ['voo', 'distância entre linhas', inv.id('manual-spacing')],
  ['voo', 'voltar à sobreposição lateral', inv.exact('Voltar à sobreposição lateral')],
  ['voo', 'passagem nadir extra', inv.field(/Passagem nadir extra/)],
]
const INVENTARIO_MOSAICO = [
  ['divisao', 'quadrado de 250 m', inv.exact('250 m')],
  ['divisao', 'quadrado de 500 m', inv.exact('500 m')],
  ['divisao', 'quadrado de 750 m', inv.exact('750 m')],
  ['divisao', 'quadrado de 1000 m', inv.exact('1000 m')],
  ['divisao', 'lado personalizado', inv.field(/Lado personalizado/)],
  ['divisao', 'orientação: segue as faixas', inv.id('tile-orientation-auto')],
  ['divisao', 'Anular (Ctrl+Z)', inv.btn(/Anular \(Ctrl\+Z\)/)],
  ['divisao', 'Refazer (Ctrl+Y)', inv.btn(/Refazer \(Ctrl\+Y\)/)],
  ['divisao', 'Reactivar todas', inv.btn(/Reactivar todas/)],
]
const INVENTARIO_BATERIA = [
  ['divisao', 'tipo de bateria', inv.id('mission-battery')],
  ['divisao', 'tempo útil', inv.id('mission-useful')],
  ['divisao', 'repor o tempo útil', inv.id('mission-useful-reset')],
  ['divisao', 'ligação à Configuração', (r) => r.locator('button', { hasText: 'Configuração' })],
  ['divisao', 'lado máximo (VLOS)', inv.field(/Lado máx\. \(VLOS\)/)],
  ['divisao', 'lista de blocos', inv.id('block-row')],
  ['bases', 'Propor bases', inv.id('propose-bases')],
  // a base marcada fica seleccionada: «Terminar» no lugar de «Atribuir…»
  [
    'bases',
    'seleccionar a base (Atribuir blocos a esta base / Terminar)',
    (r) => r.locator('[data-testid="base-gather"], [data-testid="base-gather-done"]'),
  ],
  ['bases', 'raio da zona', inv.id('base-radius')],
  ['bases', 'retirar a base', inv.btn(/Retirar a base A/)],
  ['bases', 'clique num bloco (activar ou passar à base)', inv.id('bases-click-hint')],
  ['bases', 'camada das bacias de visão', inv.id('viewshed-toggle')],
  ['bases', 'vegetação e obstáculos', inv.id('viewshed-obstacle')],
  ['resumo', 'exportar todos os voos', inv.id('export-all-flights')],
  ['resumo', 'exportar todos os voos por base', inv.id('export-by-base')],
  ['resumo', 'escolher um voo', inv.id('export-flight-select')],
  ['resumo', 'exportar um voo', inv.id('export-one-flight')],
  ['resumo', 'KML de todos os blocos', inv.id('export-kml-all')],
  ['resumo', 'KML das bases e blocos', inv.id('export-bases-kml')],
  ['resumo', 'KML dos blocos por base', inv.id('export-kml-by-base')],
]
const INVENTARIO_EXTRAS = [
  ['extras', 'número de GCPs', inv.field(/Número de GCPs/)],
  ['extras', 'GCPs: Auto', inv.exact('Auto')],
  ['extras', 'exportar GCPs', inv.btn(/Exportar GCPs/)],
  ['extras', 'nome do ponto', (r) => r.locator('[draggable=true] input[type=text]')],
  // com aria-label (M3-U23): o nome acessível diz o que a seta faz
  ['extras', 'ponto: subir', inv.btn(/Subir o ponto 1|Move point 1 up/)],
  ['extras', 'ponto: descer', inv.btn(/Descer o ponto 1|Move point 1 down/)],
  [
    'extras',
    'ponto: retirar',
    (r) =>
      r
        .locator('[draggable=true]')
        .getByRole('button', { name: /Retirar o ponto 1|Remove point 1/, includeHidden: true }),
  ],
  [
    'extras',
    'ponto: altura',
    (r) => r.locator('[draggable=true] label', { hasText: 'alt' }).locator('input'),
  ],
  [
    'extras',
    'ponto: rumo',
    (r) => r.locator('[draggable=true] label', { hasText: 'rumo' }).locator('input'),
  ],
  [
    'extras',
    'ponto: pitch',
    (r) => r.locator('[draggable=true] label', { hasText: 'pitch' }).locator('input'),
  ],
  ['extras', 'ponto: fotografar', inv.field(/Fotografar neste ponto/)],
  ['extras', 'sugerir ordem', inv.btn(/Sugerir ordem/)],
  ['extras', 'exportar a inspecção', inv.exact('Exportar KMZ')],
]
const INVENTARIO_IMPORTACAO = [['area', 'usar todas as partes', inv.btn(/Usar todas as partes/)]]
const INVENTARIO_CRS = [
  ['area', 'sistema de coordenadas', (r) => r.locator('#crs-select')],
  ['area', 'Converter', inv.exact('Converter')],
  ['area', 'Cancelar a importação', inv.exact('Cancelar')],
]

scenario('inventario-painel-area', async () => {
  let total = 0
  const falta = []
  const onde = { cartão: 0, gaveta: 0, mapa: 0 }
  const verifica = async (page, lista) => {
    for (const [card, nome, loc] of lista) {
      total += 1
      const { where } = await reach(page, card, loc)
      if (where) onde[where] += 1
      else falta.push(`${card}: ${nome}`)
    }
    await closeDrawer(page)
  }
  /** O controlo à vista (abre a gaveta do cartão se for preciso). */
  const usa = async (page, card, loc) => {
    const { el, where } = await reach(page, card, loc)
    if (!where) throw new Error(`inventário: não se alcança um controlo de ${card}`)
    return el
  }

  // sem área: o painel inteiro tal como abre, com as secções como abrem
  const { page, errors } = await openMission({})
  await page.getByPlaceholder(/nome-da-missao/).waitFor({ state: 'attached', timeout: 20000 })
  await verifica(page, INVENTARIO_INICIO)
  // aeronave com vários payloads e um LiDAR (FOV de trabalho)
  const aeronave = (r, p) =>
    r.locator('select').filter({ has: p.locator('option[value="M300RTK"]') })
  await (await usa(page, 'missao', aeronave)).selectOption('M300RTK')
  await (
    await usa(page, 'missao', (r, p) =>
      r.locator('select').filter({ has: p.locator('option[value="P1"]') }),
    )
  ).selectOption('MAPPER_PLUS')
  // o valor escrito chega ao plano ao acabar (Enter), e só então aparece «Nominal»
  const fov = await usa(page, 'missao', inv.field(/FOV de trabalho/))
  await fov.fill('50')
  await fov.press('Enter')
  await closeDrawer(page)
  await verifica(page, INVENTARIO_DRONE)
  // aeronave própria: o editor do sensor e os enums WPML
  await (await usa(page, 'missao', aeronave)).selectOption('CUSTOM')
  await verifica(page, INVENTARIO_CUSTOM)
  // com ele como LiDAR, só num projecto antigo (l3-fotografias.mjs)
  check(
    'inventário: o sensor próprio não oferece LiDAR',
    (await inv.btn(/LiDAR/)(page.getByTestId('drawer-missao'), page).count()) === 0,
  )
  await closeDrawer(page)
  // desenho livre e formas ancoradas: o desenho abre a secção da área,
  // mesmo fechada, onde estão os seus botões e campos
  const area2 = page.getByTestId('card-area').locator('h3 > button')
  if ((await area2.getAttribute('aria-expanded')) === 'true') await area2.click()
  await (await usa(page, 'mapa', inv.btn(/Polígono/))).click()
  check(
    'inventário: desenhar na barra do mapa abre a secção «Área e relevo» fechada',
    (await area2.getAttribute('aria-expanded')) === 'true' &&
      (await page
        .getByTestId('card-area')
        .getByRole('button', { name: /Anular último/ })
        .isVisible()),
  )
  await verifica(page, INVENTARIO_DESENHO)
  await (await usa(page, 'mapa', inv.btn(/Rectângulo/))).click()
  // por omissão desenha-se por um lado; os tamanhos são os de «Pelo centro»
  await verifica(page, INVENTARIO_RECTANGULO)
  await (await usa(page, 'area', inv.exact('Pelo centro'))).click()
  await verifica(page, INVENTARIO_ANCORA)
  await (await usa(page, 'mapa', inv.btn(/^Quadrado/))).click()
  await verifica(page, [['area', 'lado do quadrado', inv.field(/^Lado°?m?$/)]])
  check('inventário: sem erros de página sem área', errors.length === 0, errors.join(' | '))
  await page.close()

  // com área e um MDT inclinado (sugestão de declive), divisões e bases
  const b = await openMission({ area: fx.rect, demFile: fx.demSteep })
  const p2 = b.page
  await (await usa(p2, 'voo', inv.field(/Seguir o terreno/))).check()
  await (await usa(p2, 'voo', inv.field(/Espaçamento manual/))).check()
  await (await usa(p2, 'voo', inv.field(/crosshatch/))).check()
  await closeDrawer(p2)
  await p2.waitForTimeout(800)
  await verifica(p2, INVENTARIO_AREA)
  await (await usa(p2, 'voo', inv.field(/Espaçamento manual/))).uncheck()
  await (await usa(p2, 'voo', inv.field(/crosshatch/))).uncheck()
  // pontos de inspecção e GCPs, antes da divisão
  await (await usa(p2, 'extras', inv.btn(/Marcar pontos de inspecção/))).click()
  await closeDrawer(p2)
  for (const [x, y] of [
    [1670, 1200],
    [1895, 980],
    [1745, 830],
  ])
    await clickMap(p2, x, y)
  await (await usa(p2, 'extras', inv.btn(/Marcar pontos de inspecção/))).click()
  await (await usa(p2, 'extras', inv.field(/Planear posições de GCPs/))).check()
  await closeDrawer(p2)
  await verifica(p2, INVENTARIO_EXTRAS)
  // base A marcada no mapa
  await (await usa(p2, 'bases', inv.btn(/Marcar base/))).click()
  await closeDrawer(p2)
  await clickMap(p2, 2195, 1495)
  await (await usa(p2, 'bases', inv.btn(/Marcar base/))).click()
  await closeDrawer(p2)
  await (await usa(p2, 'divisao', inv.radio('Quadrícula'))).click()
  await closeDrawer(p2)
  await p2.waitForTimeout(800)
  await verifica(p2, INVENTARIO_MOSAICO)
  await (await usa(p2, 'divisao', inv.id('tile-orientation-auto'))).uncheck()
  await verifica(p2, [['divisao', 'orientação da malha', inv.field(/Orientação da quadrícula/)]])
  await (await usa(p2, 'divisao', inv.radio('Faixas'))).click()
  await closeDrawer(p2)
  await verifica(p2, [['divisao', 'área máxima por bloco', inv.field(/Área máx\. por bloco/)]])
  await (await usa(p2, 'divisao', inv.exact('Bateria'))).click()
  await (await usa(p2, 'divisao', inv.id('mission-useful'))).fill('20')
  await closeDrawer(p2)
  await p2.waitForTimeout(1500)
  await verifica(p2, INVENTARIO_BATERIA)
  check('inventário: sem erros de página com área', b.errors.length === 0, b.errors.join(' | '))
  await p2.close()

  // importações: várias partes e coordenadas projectadas sem CRS
  const c = await openMission({ area: fx.multi, dem: false })
  await c.page.waitForTimeout(800)
  await verifica(c.page, INVENTARIO_IMPORTACAO)
  await c.page.close()
  const d = await openMission({ area: fx.projected, dem: false })
  await d.page.waitForTimeout(800)
  await verifica(d.page, INVENTARIO_CRS)
  await d.page.close()

  check(
    `inventário: os ${total} controlos do painel da área alcançam-se (cartão, gaveta ou barra do mapa)`,
    falta.length === 0,
    falta.length
      ? `faltam: ${falta.join('; ')}`
      : `${onde['cartão']} no cartão, ${onde.gaveta} na gaveta, ${onde.mapa} na barra do mapa`,
  )
  return { page: p2 }
})
