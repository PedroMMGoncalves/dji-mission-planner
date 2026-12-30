/**
 * Ler o conteúdo de um ZIP com um limite: um arquivo pequeno pode descompactar-se em muitos
 * GB e bloquear o separador. O tamanho conta-se à medida que se lê, porque o que o arquivo
 * declara pode ser falso.
 */
import { UNZIPPED_MB } from '../mission/limits/imports.js'
import { AppError } from './appError.js'

/**
 * O que um arquivo, com os que estão dentro dele, ainda pode ocupar.
 * @param {number} [bytes]
 */
export const unzipBudget = (bytes = UNZIPPED_MB * 1024 * 1024) => ({ left: bytes })

/**
 * @param {import('jszip').JSZipObject} entry
 * @param {{left: number}} budget gasta-se com o que se lê
 * @returns {Promise<Uint8Array>}
 */
export function readEntry(entry, budget) {
  return new Promise((resolve, reject) => {
    /** @type {Uint8Array[]} */
    const chunks = []
    let size = 0
    // internalStream: o único do JSZip que se pode parar a meio
    const stream = /** @type {any} */ (entry).internalStream('uint8array')
    stream
      .on('data', (/** @type {Uint8Array} */ chunk) => {
        size += chunk.length
        budget.left -= chunk.length
        if (budget.left < 0) {
          stream.pause()
          chunks.length = 0
          reject(new AppError('import.zip-too-large', { max: UNZIPPED_MB }))
        } else chunks.push(chunk)
      })
      .on('error', reject)
      .on('end', () => {
        const out = new Uint8Array(size)
        let at = 0
        for (const c of chunks) {
          out.set(c, at)
          at += c.length
        }
        resolve(out)
      })
      .resume()
  })
}
