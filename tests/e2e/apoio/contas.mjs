/**
 * Os cenários e as contas de cada um (PASS, FAIL e as linhas do registo).
 *
 * Correm vários ao mesmo tempo no mesmo processo: cada um tem o seu contexto
 * (AsyncLocalStorage), e o `check` e o `openMission` escrevem no do cenário
 * que os chamou, sem o receberem por parâmetro.
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { join } from 'node:path'
import { OUT, TOL_M } from './ambiente.mjs'

const emCurso = new AsyncLocalStorage()

/** O contexto do cenário em curso: browser, última página aberta e contas. */
export function contexto() {
  const c = emCurso.getStore()
  if (!c) throw new Error('chamado fora de um cenário')
  return c
}

/** Os cenários registados pelos ficheiros de cenarios/: {nome, fn, sozinho}. */
export const cenarios = []
/**
 * Regista um cenário; quem o corre é o run.mjs. Os cenários partilham a pasta
 * OUT: os ficheiros que cada um lá escreve têm de ter nomes só dele. Com
 * `sozinho` corre no fim, sem outros ao mesmo tempo: é para os que lêem o ecrã
 * a uma hora certa e chegam tarde com a máquina ocupada.
 */
export function scenario(nome, fn, { sozinho = false } = {}) {
  if (cenarios.some((c) => c.nome === nome)) throw new Error(`cenário repetido: ${nome}`)
  cenarios.push({ nome, fn, sozinho })
}

export const check = (label, ok, detail = '') => {
  const c = contexto()
  if (ok) c.passes += 1
  else c.fails += 1
  c.escreve(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  [${detail}]` : ''}`)
}
// Toda a rota exportada tem de ser executável pelo comando: waypoints
// consecutivos a mais de 2 m (em 3D), que mais perto a aeronave salta um.
export const executavel = (r) =>
  check(
    'rota executável: waypoints consecutivos a mais de 2 m',
    Number.isFinite(r.minStep3DM) && r.minStep3DM > 2,
    `passo mínimo ${Number.isFinite(r.minStep3DM) ? r.minStep3DM.toFixed(2) : '?'} m`,
  )

export const clearanceOk = (r) => r.minClearance >= r.agl - TOL_M - 1

/**
 * Corre um cenário no `browser` e devolve as contas dele. `escreve` recebe
 * cada linha do registo.
 */
export async function correr({ nome, fn }, browser, escreve) {
  // currentPage: a última página aberta por openMission; quando um cenário
  // lança, a página que ele devolveria nunca chega a existir e a captura em
  // falha não acontecia (M3-T14)
  const c = { browser, escreve, currentPage: null, passes: 0, fails: 0 }
  const t0 = performance.now()
  escreve(`\n## ${nome}`)
  try {
    await emCurso.run(c, fn)
  } catch (err) {
    c.fails += 1
    escreve(`FAIL  ${nome}: ${err.message.split('\n')[0]}`)
    const page = c.currentPage
    if (page && !page.isClosed()) {
      await page.screenshot({ path: join(OUT, `${nome}.png`) }).catch(() => {})
      await page.close().catch(() => {})
    }
  }
  if (c.rola) {
    c.fails += 1
    escreve(`FAIL  ${nome}: a página ficou a poder rolar  [${c.rola}]`)
  }
  if (c.csp) {
    c.fails += 1
    escreve(`FAIL  ${nome}: a página carregou o que a CSP não deixa (scripts/csp.mjs)  [${c.csp}]`)
  }
  return { nome, passes: c.passes, fails: c.fails, s: (performance.now() - t0) / 1000 }
}
