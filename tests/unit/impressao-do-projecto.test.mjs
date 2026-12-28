/**
 * A impressão (SHA-256) do relatório é a do ficheiro que «Guardar projecto» grava: era
 * a do JSON sem indentação, e nenhum ficheiro dava aquele valor.
 */
import { createHash } from 'node:crypto'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { useProject } from '../../src/hooks/useProject.js'
import { checklistOf, storeChecklist } from '../../src/hooks/useFlightLog.js'
import { projectFileText } from '../../src/mission/project.js'
import { sha256Hex } from '../../src/utils/sha256.js'

const state = { missionName: 'Lagoa — área 1', ring: [[-8, 38]], params: { altitude: 15 } }

describe('impressão do projecto', () => {
  afterEach(() => vi.unstubAllGlobals())

  const voo = { n: 'A-1', fim: '10:20', bloco: { id: 1, voo: 'A-1', contorno: [[-8, 38]] } }
  test.each([
    ['sem checklist', null],
    ['com voos feitos e itens marcados', { checked: { 'pre.0.0': true }, voos: [voo] }],
  ])('a do relatório é a do ficheiro descarregado, %s', async (_, checklist) => {
    vi.stubGlobal('window', new EventTarget())
    if (checklist) storeChecklist('Lagoa', checklist)
    let blob = null
    vi.stubGlobal('document', {
      createElement: () => ({ click() {} }),
      body: { appendChild() {}, removeChild() {} },
    })
    vi.stubGlobal('URL', {
      createObjectURL: (b) => ((blob = b), 'blob:x'),
      revokeObjectURL() {},
    })
    let project = null
    const Probe = () => ((project = useProject({ state, missionName: 'Lagoa', t: (k) => k })), null)
    renderToString(createElement(Probe))
    project.exportProject()
    const ficheiro = Buffer.from(await blob.arrayBuffer())
    const impressao = createHash('sha256').update(ficheiro).digest('hex')
    const noFicheiro = JSON.parse(ficheiro.toString('utf8')).checklist
    expect(noFicheiro?.voos).toEqual(checklist?.voos)
    expect(await sha256Hex(projectFileText(state, checklistOf('Lagoa')))).toBe(impressao)
  })
})
