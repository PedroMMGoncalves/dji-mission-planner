/** Um trabalhador da matriz: recebe um lote de [índice, combinação], devolve os resultados. */
import { parentPort } from 'node:worker_threads'
import { correr } from './modos.mjs'

parentPort.on('message', async (lote) => {
  const res = []
  for (const [i, c] of lote) res.push([i, await correr(c)])
  parentPort.postMessage(res)
})
