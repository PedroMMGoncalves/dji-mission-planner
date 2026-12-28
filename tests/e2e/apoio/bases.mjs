/** As bases de descolagem: propor, ler e esperar pelas zonas. */
import * as turf from '@turf/turf'
import { abrirNoPainel } from './painel.mjs'
import { savedProject } from './projecto.mjs'

export const baseRows = (page) =>
  page.getByTestId('base-row').evaluateAll((els) =>
    els.map((e) => ({
      id: e.dataset.baseId,
      label: e.dataset.baseLabel,
      blocks: e.dataset.blockIds ? e.dataset.blockIds.split(',').map(Number) : [],
      ref: e.dataset.refElev === '' ? null : Number(e.dataset.refElev),
      radius: Number(e.dataset.zoneRadius),
    })),
  )

/**
 * «Propor bases» (na secção «Bases e segurança») e esperar pelo fim: com
 * relevo a proposta corre em fatias («A propor bases… N %»), e só no fim
 * aparece o resumo da proposta.
 */
export async function proposeAndWait(page) {
  await abrirNoPainel(page, 'bases')
  await page.getByTestId('propose-bases').click()
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid="propose-bases"]')?.dataset.state === 'idle' &&
      document.querySelector('[data-testid="bases-proposal"]'),
    null,
    { timeout: 30000 },
  )
  await page.waitForTimeout(800)
}
/**
 * As zonas das bases com cota e o relevo sem recorte em curso, estável
 * durante 800 ms. Com bases novas (ou uma base arrastada) a caixa do MDT
 * importado muda e o ficheiro é recortado de novo 300 ms depois; enquanto se
 * relê, as zonas ficam sem cota. Lia-se a uma hora fixa, e num runner lento
 * a leitura caía nesse intervalo (A:null … no CI de 1d59144).
 */
export async function zonesReady(page) {
  await page.evaluate(() => {
    window.__zonasOkDesde = null
  })
  await page
    .waitForFunction(
      () => {
        const dem = [...document.querySelectorAll('button')].find((b) =>
          /Importar MDT|Import DTM/.test(b.textContent),
        )
        const ok =
          (!dem || !dem.disabled) &&
          [...document.querySelectorAll('[data-testid="base-row"]')].every(
            (r) => r.dataset.refElev !== '',
          )
        const now = performance.now()
        if (!ok) {
          window.__zonasOkDesde = null
          return false
        }
        if (window.__zonasOkDesde == null) window.__zonasOkDesde = now
        return now - window.__zonasOkDesde >= 800
      },
      null,
      { timeout: 20000, polling: 100 },
    )
    .catch(() => {})
}

// rótulo do voo no nome de um KMZ (…_B-3.kmz, …_B-03.kmz → "B-3")
export const flightOfFile = (name) => {
  const m = /_([A-Z]+)-(\d+)\.kmz$/.exec(name)
  return m ? `${m[1]}-${Number(m[2])}` : null
}
export const blockOfFlightMap = async (page) =>
  new Map(
    await page
      .getByTestId('block-row')
      .evaluateAll((els) => els.map((e) => [e.dataset.flight, Number(e.dataset.blockId)])),
  )

export const basePin = (page, label) =>
  page.locator('.base-marker-multi').filter({ has: page.locator(`[data-base-label="${label}"]`) })
export const savedBase = async (page, label) =>
  (await savedProject(page))?.bases?.find((b) => b.label === label) ?? null

/** Vista por voo no painel das bases: { "A-1": 100, "A-2": 34 } (percentagem visível). */
export const panelViews = async (page, attrName = 'data-view') => {
  const attr = await page
    .locator('[data-testid="base-row"][data-base-label="A"] [data-testid="base-view"]')
    .getAttribute(attrName, { timeout: 15000 })
  return Object.fromEntries(
    (attr ?? '').split(',').map((x) => {
      const [f, v] = x.split(':')
      return [f, Number(v)]
    }),
  )
}

/** Blocos do KML «Bases e blocos»: id, rótulo do voo e contorno. */
export const kmlBlocks = (kml) =>
  [...kml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)]
    .map((m) => m[1])
    .filter((p) => /<Polygon>/.test(p) && /bloco (\d+)/.test(p))
    .map((p) => {
      const coords = /<LinearRing><coordinates>([^<]*)<\/coordinates>/.exec(p)[1]
      const ring = coords
        .trim()
        .split(/\s+/)
        .map((c) => c.split(',').slice(0, 2).map(Number))
      return {
        id: Number(/bloco (\d+)/.exec(p)[1]),
        label: /<name>([^<]*)<\/name>/.exec(p)[1],
        poly: turf.polygon([ring]),
      }
    })
