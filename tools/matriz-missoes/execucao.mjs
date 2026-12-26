/** Reparte as combinações por trabalhadores (worker threads). */
import { Worker } from 'node:worker_threads'

const LOTE = 6

/**
 * @param {any[]} casos
 * @param {{trabalhadores: number, progresso?: (feitas: number) => void}} opcoes
 * @returns {Promise<any[]>} os resultados, pela ordem de `casos`
 */
export async function correrTodas(casos, { trabalhadores, progresso = () => {} }) {
  const resultados = new Array(casos.length)
  // baralhado, sempre da mesma maneira: as combinações caras vêm seguidas
  const baralho = (i) => (i * 7919) % 104729
  const fila = casos.map((_, i) => i).sort((a, b) => baralho(a) - baralho(b))
  let feitas = 0
  const lote = () => fila.splice(0, LOTE).map((i) => [i, casos[i]])

  const umTrabalhador = () =>
    new Promise((resolve, reject) => {
      const w = new Worker(new URL('./trabalhador.mjs', import.meta.url))
      const seguinte = () => {
        const l = lote()
        if (l.length) w.postMessage(l)
        else w.terminate().then(() => resolve(undefined), reject)
      }
      w.on('error', reject)
      w.on('message', (res) => {
        for (const [i, r] of res) resultados[i] = r
        feitas += res.length
        progresso(feitas)
        seguinte()
      })
      seguinte()
    })
  const n = Math.max(1, Math.min(trabalhadores, Math.ceil(casos.length / LOTE)))
  await Promise.all(Array.from({ length: n }, umTrabalhador))
  return resultados
}
