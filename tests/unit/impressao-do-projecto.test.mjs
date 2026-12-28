/**
 * A impressão (SHA-256) do relatório é a do ficheiro que «Guardar projecto» grava: era
 * a do JSON sem indentação, e nenhum ficheiro dava aquele valor.
 */
import { createHash } from 'node:crypto'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { useProject } from '../../src/hooks/useProject.js'
import { projectFileText } from '../../src/mission/project.js'
import { sha256Hex } from '../../src/utils/sha256.js'

const state = { missionName: 'Lagoa — área 1', ring: [[-8, 38]], params: { altitude: 15 } }

describe('impressão do projecto', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('a do relatório é a do ficheiro descarregado', async () => {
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
    expect(await sha256Hex(projectFileText(state))).toBe(impressao)
  })
})
