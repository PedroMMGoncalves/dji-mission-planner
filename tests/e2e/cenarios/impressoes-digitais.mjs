import { join } from 'node:path'
import { OUT } from '../apoio/ambiente.mjs'
import { proposeAndWait, zonesReady } from '../apoio/bases.mjs'
import { check, scenario } from '../apoio/contas.mjs'
import { fx } from '../apoio/dados.mjs'
import { download, headerExport, headerKml, panelExport, rotuloCondiz } from '../apoio/exportar.mjs'
import { exportReady, openMission } from '../apoio/pagina.mjs'
import {
  abrirListaDeVoos,
  abrirNoPainel,
  abrirNotas,
  abrirTabelas,
  configure,
  openDrawer,
  semSeguirTerreno,
} from '../apoio/painel.mjs'
import { BASE_A, comProjecto } from '../apoio/projecto.mjs'
import { toLL } from '../fixtures.mjs'
import { conferir, impressaoFicheiro } from '../impressoes.mjs'

/* ---- impressões digitais (repartição do App.jsx) ------------------------- */
// Um projecto fixo por modo; do que a interface mostra e exporta guarda-se
// uma impressão (tests/e2e/impressoes.mjs) que cada passo da repartição do
// App.jsx em hooks e componentes tem de reproduzir. Os projectos entram pelo
// armazenamento, em coordenadas exactas, para não dependerem de cliques no
// mapa; a área com bases segue o caminho do operador (mosaico por bateria,
// «Propor bases»), sobre o MDT do cenário.

const PENDENTE = /A carregar o relevo…|A propor bases…|a calcular…/

/** O que os painéis mostram: preflight, métricas, bases e blocos. */
const lerEcra = (page) =>
  page.evaluate((pend) => {
    const limpo = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
    const txt = (sel) => limpo(document.querySelector(sel)?.innerText)
    const todos = (sel) => [...document.querySelectorAll(sel)].map((e) => limpo(e.innerText))
    return {
      pendente: new RegExp(pend).test(document.body.innerText),
      preflight: txt('[data-testid="preflight-list"]'),
      metricas: txt('[data-testid="stats-panel"]'),
      bases: todos('[data-testid="base-row"]'),
      blocos: todos('[data-testid="block-row"]'),
    }
  }, PENDENTE.source)

/**
 * Os painéis estáveis durante 1,5 s, sem nada a meio (relevo, zonas, bacias
 * de visão). O painel da área abre uma secção de cada vez: as bases lêem-se
 * com a secção delas aberta e, no fim, os blocos com a da divisão (numa
 * secção fechada a linha não se lê como o operador a vê); enquanto se
 * espera, os blocos escondidos contam só para ver se mudam.
 */
async function ecraEstavel(page) {
  const area = (await page.getByTestId('card-bases').count()) > 0
  if (area) await abrirNoPainel(page, 'bases')
  // cada base com o detalhe aberto (abre-se na linha da tabela): o texto
  // inteiro da base, como o operador o lê (uma a uma: abrir uma tira-a da
  // lista das fechadas)
  const fechada = page.locator('[data-testid="base-row"] th button[aria-expanded="false"]:visible')
  for (let i = 0; i < 60 && (await fechada.count()) > 0; i += 1) await fechada.first().click()
  if ((await page.getByTestId('preflight-list').count()) === 0)
    await page.getByTestId('preflight-pill').click()
  await abrirNotas(page)
  await abrirTabelas(page)
  const toggle = page.getByTestId('stats-toggle')
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.click()
  const t0 = Date.now()
  let antes = null
  let desde = 0
  while (Date.now() - t0 < 45000) {
    const agora = await lerEcra(page)
    const chave = JSON.stringify(agora)
    if (agora.pendente || chave !== antes) {
      antes = chave
      desde = Date.now()
    } else if (Date.now() - desde >= 1500) {
      const { pendente: _p, ...resto } = agora
      if (area) {
        // (um voo só não tem lista)
        if (resto.blocos.length > 0) await abrirListaDeVoos(page)
        else await abrirNoPainel(page, 'divisao')
        resto.blocos = (await lerEcra(page)).blocos
      }
      return resto
    }
    await page.waitForTimeout(250)
  }
  throw new Error('os painéis não estabilizaram em 45 s')
}

/** Exporta pelo botão do cabeçalho e junta a impressão do ficheiro à do ecrã. */
async function impressaoModo(page, ficheiro) {
  await exportReady(page)
  const ecra = await ecraEstavel(page)
  const btn = headerExport(page)
  const [nome, f] = await download(page, btn, join(OUT, ficheiro))
  // o rótulo diz quantos voos saíram
  check(
    'cabeçalho: o rótulo condiz com o ficheiro que saiu (um voo num KMZ, vários num ZIP)',
    await rotuloCondiz(btn, nome),
    `${(await btn.innerText()).trim()} → ${nome}`,
  )
  return { ...ecra, kmz: await impressaoFicheiro(f) }
}

scenario('impressao-area-bases', async () => {
  const { page, errors } = await openMission({ area: fx.rect })
  await abrirNoPainel(page, 'missao')
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="M300RTK"]') })
    .first()
    .selectOption('M300RTK')
  await configure(page, { tf: true, split: 'Bateria' })
  await proposeAndWait(page)
  await zonesReady(page)
  const agora = await impressaoModo(page, 'impressao-area-bases.zip')
  // as exportações por voo e por base, no «Resumo e exportar»
  await abrirNoPainel(page, 'resumo')
  const panel = page.getByTestId('flight-exports')
  const [, kml] = await download(
    page,
    panel.getByTestId('export-bases-kml'),
    join(OUT, 'impressao-bases.kml'),
  )
  const [, porBase] = await download(
    page,
    panel.getByTestId('export-kml-by-base'),
    join(OUT, 'impressao-kml-por-base.zip'),
  )
  const [, kmlTodos] = await download(
    page,
    panel.getByTestId('export-kml-all'),
    join(OUT, 'impressao-kml-todos.zip'),
  )
  agora.basesKml = await impressaoFicheiro(kml)
  agora.kmlPorBase = await impressaoFicheiro(porBase)
  agora.kmlTodos = await impressaoFicheiro(kmlTodos)
  conferir('area-bases', agora, check, OUT)
  check('impressão da área com bases: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('impressao-area-simples', async () => {
  const { page, errors } = await openMission({ area: fx.hill, dem: false })
  await semSeguirTerreno(page)
  const agora = await impressaoModo(page, 'impressao-area.kmz')
  agora.kml = await impressaoFicheiro(
    await panelExport(page, await headerKml(page), join(OUT, 'impressao-area.kml')),
  )
  conferir('area-simples', agora, check, OUT)
  check('impressão da área simples: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('impressao-corredor-partido', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      missionMode: 'corridor',
      terrainFollow: { enabled: false, tolerance: 5 },
      corridorConfig: {
        centreline: [toLL(300, 300), toLL(1500, 900), toLL(2600, 1700)],
        bufferM: 250,
        split: 'battery',
      },
      bases: [BASE_A, { id: 'imp-b', label: 'B', point: toLL(2650, 1800), radiusM: null }],
    },
  )
  conferir('corredor-partido', await impressaoModo(page, 'impressao-corredor.zip'), check, OUT)
  check('impressão do corredor: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('impressao-face', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.rect, dem: false },
    {
      missionMode: 'face',
      faceConfig: {
        baseline: [toLL(800, 800), toLL(880, 800), toLL(880, 860)],
        heightM: 20,
        standoffM: 15,
        side: 'left',
        capture: 'multi',
        takeoffBaseId: BASE_A.id,
      },
      bases: [BASE_A],
    },
  )
  conferir('face', await impressaoModo(page, 'impressao-face.kmz'), check, OUT)
  check('impressão da face: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

for (const [caso, orbita] of [
  ['orbita-video', { capture: 'video', levelCount: 2, levelStepM: 15 }],
  ['orbita-varias', { capture: 'multi', hoverS: 1, takeoffBaseId: BASE_A.id }],
])
  scenario(`impressao-${caso}`, async () => {
    const { page, errors } = await comProjecto(
      { area: fx.rect, dem: false },
      {
        missionMode: 'orbit',
        orbitConfig: { poi: toLL(1400, 1000), radiusM: 50, ...orbita },
        bases: [BASE_A],
      },
    )
    conferir(caso, await impressaoModo(page, `impressao-${caso}.kmz`), check, OUT)
    check(`impressão ${caso}: sem erros de página`, errors.length === 0, errors.join(' | '))
    await page.close()
    return { page }
  })

scenario('impressao-circular', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.hill, dem: false },
    {
      missionMode: 'circular',
      circularConfig: { enabled: true },
      terrainFollow: { enabled: false, tolerance: 5 },
    },
  )
  conferir('circular', await impressaoModo(page, 'impressao-circular.kmz'), check, OUT)
  check('impressão do circular: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})

scenario('impressao-inspeccao', async () => {
  const { page, errors } = await comProjecto(
    { area: fx.hill, dem: false },
    {
      inspectPoints: [
        { id: 1, point: toLL(1050, 1050), heightM: 30, photo: true },
        { id: 2, point: toLL(1250, 1150), heightM: 45, gimbalPitch: -30, photo: true },
        { id: 3, point: toLL(1450, 1200), heightM: 30, heading: 90, photo: true, hoverS: 2 },
      ],
    },
  )
  await openDrawer(page, 'extras')
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('button')].some(
        (b) => /^(Exportar KMZ|Export KMZ)$/.test(b.textContent.trim()) && !b.disabled,
      ),
    null,
    { timeout: 40000 },
  )
  const kmz = await impressaoFicheiro(
    await panelExport(page, /^Exportar KMZ$|^Export KMZ$/, join(OUT, 'impressao-inspeccao.kmz')),
  )
  conferir('inspeccao', { kmz }, check, OUT)
  check('impressão da inspecção: sem erros de página', errors.length === 0, errors.join(' | '))
  await page.close()
  return { page }
})
