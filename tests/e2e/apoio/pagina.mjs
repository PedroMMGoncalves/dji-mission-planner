/** A página da aplicação: abri-la, com a área e o relevo, e esperar por ela. */
import zlib from 'node:zlib'
import { cobertura, PORT, URL } from './ambiente.mjs'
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
  // num contexto próprio, onde se podem abrir outros separadores (fecha-se com a página)
  separadores = false,
}) {
  const page = separadores
    ? await (await contexto().browser.newContext({ viewport, acceptDownloads: true })).newPage()
    : await contexto().browser.newPage({ viewport, acceptDownloads: true })
  contexto().currentPage = page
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
    if (url.startsWith(`http://127.0.0.1:${PORT}/`)) return route.continue()
    if (globalTerrain && /elevation-tiles-prod\/terrarium\//.test(url))
      return route.fulfill({ status: 200, contentType: 'image/png', body: FLAT_TILE })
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
          /Seguir terreno|Follow terrain/.test(l.textContent),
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
