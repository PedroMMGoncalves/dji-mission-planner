/** O projecto gravado no browser: lê-lo e abrir a missão com ele mudado. */
import { toLL } from '../fixtures.mjs'
import { openMission } from './pagina.mjs'

// O campo de ficheiro do projecto do cartão 1; o menu do projecto do
// cabeçalho tem outro igual (header-project-file).
export const projectFile = (page) =>
  page.getByTestId('card-missao').locator('input[accept=".json"]')

export const savedProject = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('dji-mission-planner:project:v1') ?? 'null'))

/**
 * Abre a missão, muda o projecto gravado (os objectos fundem-se com os que lá
 * estão, o resto substitui) e recarrega.
 */
export async function comProjecto(opts, muda) {
  const { page, errors } = await openMission(opts)
  // o projecto gravado já com a área e sem gravação por fazer (estável 1 s):
  // uma gravação automática atrasada (debounce de 500 ms) num runner lento
  // reescrevia a mudança antes do recarregamento
  await page.waitForFunction(
    () => {
      const raw = localStorage.getItem('dji-mission-planner:project:v1')
      const agora = performance.now()
      if (!raw || !JSON.parse(raw)?.ring || raw !== window.__projectoAntes) {
        window.__projectoAntes = raw
        window.__projectoDesde = agora
        return false
      }
      return agora - window.__projectoDesde >= 1000
    },
    null,
    { timeout: 20000, polling: 100 },
  )
  await page.evaluate((muda) => {
    const k = 'dji-mission-planner:project:v1'
    const p = JSON.parse(localStorage.getItem(k))
    for (const [key, v] of Object.entries(muda))
      p[key] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(p[key] ?? {}), ...v } : v
    localStorage.setItem(k, JSON.stringify(p))
  }, muda)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  return { page, errors }
}

export const BASE_A = { id: 'imp-a', label: 'A', point: toLL(700, 700), radiusM: null }
