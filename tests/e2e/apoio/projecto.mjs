/** O projecto gravado no browser: lê-lo e abrir a missão com ele mudado. */
import { comDisposicao } from '../../lib/disposicao.mjs'
import { toLL } from '../fixtures.mjs'
import { openMission } from './pagina.mjs'

// O campo de ficheiro do projecto do cartão 1; o menu do projecto do
// cabeçalho tem outro igual (header-project-file).
export const projectFile = (page) =>
  page.getByTestId('card-missao').locator('input[accept=".json"]')

/**
 * Abre um projecto de um ficheiro; por cima de trabalho que não está em nenhum, a
 * aplicação pergunta antes, e aqui responde-se «Abrir sem guardar».
 */
export async function abrirProjecto(page, ficheiro, campo = projectFile(page)) {
  await campo.setInputFiles(ficheiro)
  const abrir = page.getByTestId('open-project-confirm')
  await abrir.waitFor({ timeout: 1500 }).then(
    () => abrir.click(),
    () => {},
  )
}

/**
 * O projecto gravado no browser, depois de a gravação pendente acabar: a
 * aplicação marca-a no documento (`data-autosave`), e com a máquina carregada
 * ela pode demorar mais do que qualquer espera fixa. Vem sem o número da revisão e a hora
 * (`autosave`), que são da gravação e não do projecto.
 */
export const savedProject = async (page) => {
  await page
    .waitForFunction(() => document.documentElement.dataset.autosave !== 'pending', null, {
      timeout: 15000,
    })
    .catch(() => {})
  const p = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('dji-mission-planner:project:v1') ?? 'null'),
  )
  delete p?.autosave
  return p
}

export const gravarProjecto = (page, p) =>
  page.evaluate(
    (texto) => localStorage.setItem('dji-mission-planner:project:v1', texto),
    JSON.stringify(p),
  )

/**
 * Abre a missão, muda o projecto gravado (os objectos fundem-se com os que lá
 * estão, o resto substitui) e recarrega. As escolhas de blocos gravam-se com a
 * divisão a que pertencem, como a aplicação faz; com `semDivisao`, só os
 * números, como antes do #201.
 */
export async function comProjecto(opts, muda, { semDivisao = false } = {}) {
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
  const p = await savedProject(page)
  for (const [key, v] of Object.entries(muda))
    p[key] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(p[key] ?? {}), ...v } : v
  const comEscolhas = Boolean(muda.disabledTiles || muda.blockBase) && !semDivisao
  await gravarProjecto(page, comEscolhas ? comDisposicao(p) : p)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('preflight-pill').waitFor({ state: 'attached', timeout: 20000 })
  return { page, errors }
}

export const BASE_A = { id: 'imp-a', label: 'A', point: toLL(700, 700), radiusM: null }
