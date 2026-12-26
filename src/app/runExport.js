import { MissionExportError } from '../utils/exporters.js'

/**
 * E4.1: nenhuma exportação escreve um ficheiro com valores inválidos. O
 * exportador valida na fronteira e lança MissionExportError; aqui a falha
 * vira uma mensagem no cabeçalho, em vez de uma promessa rejeitada sem
 * dono e de um KMZ que só falha no comando, no campo. Devolve se correu bem.
 */
export async function exportSafely({ fn, setExportError }) {
  setExportError(null)
  try {
    await fn()
    return true
  } catch (err) {
    // o código e o detalhe (M3-C10): um erro que não é da validação chega
    // ao operador com a mensagem, não com a chave `export.err.unknown` crua
    setExportError(
      err instanceof MissionExportError
        ? { code: err.code, detail: err.detail ?? '' }
        : { code: 'unknown', detail: String(err?.message ?? err ?? '') },
    )
    if (!(err instanceof MissionExportError)) console.error(err)
    return false
  }
}
