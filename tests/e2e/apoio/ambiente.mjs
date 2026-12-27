/** As variáveis de ambiente do E2E e as constantes que os cenários partilham. */
import { resolve } from 'node:path'

export const PORT = Number(process.env.E2E_PORT ?? 4173)
export const URL = `http://127.0.0.1:${PORT}/dji-mission-planner/`
export const OUT = resolve(process.env.E2E_OUT ?? 'tests/e2e/out')
/** Quantas vezes mais lento corre o processador de cada página (1: como é). */
export const CPU_LENTA = Number(process.env.E2E_CPU ?? 1)
export const AGL_M = 100 // altura AGL por omissao da interface, usada nos cenarios
export const TOL_M = 5 // tolerância vertical por omissão do terrain follow
// Cobertura (E2E_COBERTURA): a build com mapas de fontes em vez do dist/ e a
// cobertura JS de cada página; sem a variável o módulo nem carrega.
export const cobertura = ['', '0'].includes(process.env.E2E_COBERTURA ?? '')
  ? null
  : await import('../cobertura.mjs')
export const DIST = cobertura ? cobertura.DIST : 'dist'
