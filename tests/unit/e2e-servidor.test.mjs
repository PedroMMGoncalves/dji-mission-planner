/** A mensagem do E2E quando o `vite preview` não arranca (#264). */
import { describe, expect, test } from 'vitest'
import { falhaDoServidor } from '../e2e/apoio/falha-do-servidor.mjs'

const url = 'http://127.0.0.1:4173/dji-mission-planner/'
const recusa = (onde) =>
  `\u001b[31merror when starting preview server:\nError: Found another Vite preview process for this project${onde} (PID 4321).\nPass --bypass-lock to bypass this check.\u001b[39m\n`

describe('o servidor do E2E que não arranca', () => {
  test('outro preview do projecto: diz qual, onde e como o parar', () => {
    const m = falhaDoServidor(recusa(' at http://localhost:4199/dji-mission-planner/'), {
      url,
      codigo: 1,
    })
    expect(m).toContain('já há um «vite preview» deste projecto aberto')
    expect(m).toContain('em http://localhost:4199/dji-mission-planner/ (PID 4321)')
    expect(m).toContain('taskkill /PID 4321 /T /F')
    expect(m).toContain('Error: Found another Vite preview process')
    expect(m).not.toContain('\u001b')
    expect(falhaDoServidor(recusa(''), { url })).toContain('deste projecto aberto (PID 4321)')
  })

  test('outra falha: o código e a saída do preview', () => {
    expect(falhaDoServidor('Error: Port 4173 is already in use\n', { url, codigo: 1 })).toBe(
      `o servidor do E2E terminou antes de responder em ${url} (código 1).\n\nSaída do vite preview:\nError: Port 4173 is already in use`,
    )
    expect(falhaDoServidor('', { url })).toBe(
      `o servidor do E2E não respondeu em ${url}.\n\nSaída do vite preview:\n(nenhuma)`,
    )
  })
})
