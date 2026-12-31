/** A página da aplicação: abri-la, com a área e o relevo, e esperar por ela. */
import zlib from 'node:zlib'
import { cobertura, CPU_LENTA, PORT, URL } from './ambiente.mjs'
import { contexto } from './contas.mjs'
import { fx } from './dados.mjs'

/**
 * Tile Terrarium de 256 x 256 todo à mesma cota: R*256 + G + B/256 - 32768,
 * logo (128, 0, 0) é 0 m. PNG RGB sem filtro, feito à mão com o zlib.
 */
export function solidTerrariumPng([r, g, b]) {
  const W = 256
  const row = Buffer.alloc(1 + W * 3)
  for (let x = 0; x < W; x++) row.set([r, g, b], 1 + x * 3)
  const raw = Buffer.concat(Array.from({ length: W }, () => row))
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(zlib.crc32(td) >>> 0)
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0)
  ihdr.writeUInt32BE(W, 4)
  ihdr.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
export const FLAT_TILE = solidTerrariumPng([128, 0, 0])

/** Uma cópia das zonas da ANAC sem zonas: as que um cenário queira vão em `anac`. */
export const copiaAnac = (zones = [], at = new Date().toISOString()) => ({ v: 1, at, zones })

/** A lista das interdições da AAN, vazia ou com as que um cenário queira. */
export const copiaAan = (zones = [], unread = []) => ({
  v: 1,
  at: new Date().toISOString(),
  zones,
  unread,
})

export async function openMission({
  viewport = { width: 1500, height: 950 },
  area = null,
  dem = true,
  demFile = null,
  globalTerrain = true,
  disclaimer = true,
  // corre antes da página (p. ex. um localStorage que recusa, um projecto gravado)
  initScript = null,
  // pedidos locais a abortar (um bloco sob demanda que «não chega»)
  abort = null,
  // a cópia das zonas da ANAC que a página lê; null: não chega
  anac = copiaAnac(),
  // a lista das interdições da AAN; null: não chega
  aan = copiaAan(),
  // as áreas das capitanias: a área de teste fica no Tejo, e o aviso dela aparecia em
  // todos os cenários
  capitanias = false,
  // num contexto próprio, onde se podem abrir outros separadores (fecha-se com a página)
  separadores = false,
}) {
  const page = separadores
    ? await (await contexto().browser.newContext({ viewport, acceptDownloads: true })).newPage()
    : await contexto().browser.newPage({ viewport, acceptDownloads: true })
  contexto().currentPage = page
  if (CPU_LENTA > 1) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_LENTA })
  }
  await vigiarPagina(page, contexto())
  // antes da navegação; o page.close() passa a recolhê-la (cobertura.mjs)
  if (cobertura) await cobertura.iniciar(page)
  if (initScript) await page.addInitScript(initScript)
  // aviso antes de usar já aceite neste "aparelho" (o cenário do aviso testa-o)
  if (disclaimer)
    await page.addInitScript(() => {
      try {
        localStorage.setItem('dji-mission-planner:disclaimer', '2')
      } catch {
        /* armazenamento recusado: o cenário trata do aviso */
      }
    })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)))
  // só a build local: mapas e fontes externas ficam de fora; o relevo global
  // é um chão plano a 0 m servido aqui (não há exportação sem relevo)
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (abort && abort.test(url)) return route.abort()
    if (!capitanias && url.endsWith('/capitanias.json'))
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    if (url.startsWith(`http://127.0.0.1:${PORT}/`)) return route.continue()
    if (globalTerrain && /elevation-tiles-prod\/terrarium\//.test(url))
      return route.fulfill({ status: 200, contentType: 'image/png', body: FLAT_TILE })
    const copia = /\/dados\/anac\.json$/.test(url)
      ? anac
      : /\/dados-aan\/aan\.json$/.test(url) && aan
    if (copia)
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(copia),
      })
    return route.abort()
  })
  await page.goto(URL, { waitUntil: 'domcontentloaded' })
  // o painel da área como abre (uma secção de cada vez: a da área e, quando
  // a área chega, a dos parâmetros de voo): os passos abrem a secção do que
  // vão usar (abrirNoPainel)
  if (!area) return { page, errors }
  const areaInput = page.locator('input[accept=".kml,.geojson,.json,.zip,.kmz"]')
  await areaInput.waitFor({ state: 'attached', timeout: 20000 })
  await areaInput.setInputFiles(area)
  // a área lê-se depois, e quando chega o painel passa sozinho da secção da área
  // para a dos parâmetros de voo. Sem esperar, numa máquina lenta o cenário via a
  // secção da área ainda aberta, não a abria, e ela fechava-se-lhe a meio.
  // Um ficheiro sem sistema de coordenadas pára antes, a perguntar qual é.
  await page
    .locator('path.area-ring, #crs-select')
    .first()
    .waitFor({ state: 'attached', timeout: 20000 })
  if (dem) {
    await page.waitForFunction(
      () => {
        const b = [...document.querySelectorAll('button')].find((b) =>
          /Importar MDT|Import DTM/.test(b.textContent),
        )
        return b && !b.disabled
      },
      null,
      { timeout: 15000 },
    )
    await page.locator('input[accept=".tif,.tiff"]').setInputFiles(demFile ?? fx.dem)
    await page.waitForFunction(
      () => {
        const l = [...document.querySelectorAll('label')].find((l) =>
          /Seguir o terreno|Follow the terrain/.test(l.textContent),
        )
        const i = l?.querySelector('input')
        return i && !i.disabled
      },
      null,
      { timeout: 20000 },
    )
  }
  return { page, errors }
}

/** Espera que o botão de exportação do cabeçalho fique activo (relevo carregado). */
export async function exportReady(page) {
  await page.waitForFunction(
    () => {
      const b = [...document.querySelectorAll('header button')].find((b) =>
        /Exportar para o Pilot 2|Export to Pilot 2/.test(b.textContent),
      )
      return b && !b.disabled
    },
    null,
    { timeout: 40000 },
  )
}

export const bodyText = (page) => page.evaluate(() => document.body.innerText)

/**
 * A página nunca rola: só rolam as colunas e as janelas. Um elemento que saia
 * da sua coluna estica o documento, e a partir daí qualquer foco ou clique
 * pode levar o cabeçalho para fora do ecrã. O cenário falha no fim, com o
 * elemento que o esticou.
 */
async function vigiarPagina(page, c) {
  await page.exposeBinding('__paginaRola', (_, texto) => {
    c.rola ??= texto
  })
  // o que a política de conteúdo do site recusa (scripts/csp.mjs) partia no site a sério
  await page.exposeBinding('__cspRecusou', (_, texto) => {
    c.csp ??= texto
  })
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      window.__cspRecusou(`${e.effectiveDirective}: ${e.blockedURI.slice(0, 120)}`),
    )
  })
  await page.addInitScript(() => {
    const ver = () => {
      const d = document.scrollingElement
      if (!d || !document.body || window.matchMedia('print').matches) return
      // a checklist é uma página inteira, que rola como um documento
      if (document.querySelector('.chk-root')) return
      if (d.scrollTop === 0 && d.scrollHeight <= d.clientHeight + 1) return
      // o que estica: chega ao fundo do documento sem que nada o corte (um
      // elemento absoluto só é cortado por quem o posiciona e pelos de cima)
      const corta = (e) => getComputedStyle(e).overflowY !== 'visible'
      let pior = null
      for (const e of document.querySelectorAll('body *')) {
        const r = e.getBoundingClientRect()
        if (r.height <= 0 || r.bottom + d.scrollTop < d.scrollHeight - 1) continue
        // quem o contém: o pai, ou quem posiciona um elemento absoluto
        let x = e
        let cortado = false
        while (x && x !== document.body && !cortado) {
          const pos = getComputedStyle(x).position
          if (pos === 'fixed') cortado = true
          x = pos === 'absolute' ? x.offsetParent : x.parentElement
          if (x && x !== document.body && corta(x)) cortado = true
        }
        if (!cortado) pior ??= e
      }
      clearInterval(id)
      window.__paginaRola(
        `documento ${d.scrollHeight} px para ${d.clientHeight}, rolado ${d.scrollTop}; ` +
          `${pior?.tagName} ${pior?.dataset?.testid ?? pior?.className?.toString().slice(0, 60)} ` +
          `«${(pior?.textContent ?? '').trim().slice(0, 50)}»`,
      )
    }
    const id = setInterval(ver, 200)
  })
}
