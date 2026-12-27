/** O que dizer quando o `vite preview` do E2E não arranca. Lógica pura. */
import { stripVTControlCharacters } from 'node:util'

/** O Vite (8.4) recusa um segundo preview da mesma pasta, em qualquer porta. */
const OUTRO_PREVIEW =
  /Found another Vite (\w+) process for this project(?: at (\S+))? \(PID (\d+)\)/

/**
 * @param {string} saida a saída e os erros do preview
 * @param {{url: string, codigo?: number|null}} o `codigo`: o de saída, se já terminou
 * @returns {string}
 */
export function falhaDoServidor(saida, { url, codigo = null }) {
  const texto = stripVTControlCharacters(saida).trim()
  const [, comando, onde, pid] = OUTRO_PREVIEW.exec(texto) ?? []
  const linhas = pid
    ? [
        `o servidor do E2E não arrancou: já há um «vite ${comando}» deste projecto aberto${onde ? ` em ${onde}` : ''} (PID ${pid}).`,
        'O Vite só deixa haver um por pasta, mesmo noutra porta (E2E_PORT não resolve).',
        `Feche-o (Ctrl+C no terminal onde corre) ou pare o processo ${pid}, e corra outra vez:`,
        `  Windows:      taskkill /PID ${pid} /T /F`,
        `  Linux, macOS: kill ${pid}`,
      ]
    : [
        codigo === null
          ? `o servidor do E2E não respondeu em ${url}.`
          : `o servidor do E2E terminou antes de responder em ${url} (código ${codigo}).`,
      ]
  return [...linhas, '', 'Saída do vite preview:', texto || '(nenhuma)'].join('\n')
}
