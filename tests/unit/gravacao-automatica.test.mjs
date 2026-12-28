/**
 * A gravação automática (mission/autosave.js e hooks/useAutosave.js): dois separadores no
 * mesmo projecto, o que se diz de cada estado, e a última alteração ao fechar a página.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  dropRejected,
  readSaved,
  rejectedCopies,
  saveStep,
  stampSaved,
} from '../../src/mission/autosave.js'
import { AUTOSAVE_DELAY_MS } from '../../src/mission/limits/interface.js'
import { PROJECT_STORAGE_KEY as KEY, normalizeProject } from '../../src/mission/project.js'
import { useProject } from '../../src/hooks/useProject.js'
import { browserVazio, emptyContainer } from '../lib/sessao.mjs'

const body = (missionName) => JSON.stringify({ version: 3, missionName })

describe('o que se grava', () => {
  test('leva a revisão e a hora, que saem ao ler', () => {
    const at = new Date('2026-05-04T10:20:30Z')
    const s = readSaved(stampSaved(body('a'), 7, at))
    expect(s).toMatchObject({ body: body('a'), rev: 7, at: at.toISOString() })
    // o projecto lê-se na mesma, sem o campo nem nota nenhuma
    const n = normalizeProject(JSON.parse(s.raw))
    expect(n.missionName).toBe('a')
    expect(n.autosave).toBeUndefined()
  })

  test('uma gravação anterior ao campo, nada, e um texto que não se lê', () => {
    expect(readSaved(body('a'))).toMatchObject({ body: body('a'), rev: 0, at: null })
    expect(readSaved(null)).toMatchObject({ raw: null, body: null })
    expect(readSaved('{')).toMatchObject({ raw: '{', body: null, rev: 0 })
    expect(readSaved(JSON.stringify({ autosave: { rev: 'x', at: 3 } }))).toMatchObject({
      rev: 0,
      at: null,
    })
  })

  test('só se escreve por cima do que este separador deixou', () => {
    const meu = stampSaved(body('a'), 1)
    const outro = readSaved(stampSaved(body('b'), 2))
    expect(saveStep(body('c'), meu, readSaved(meu))).toBe('write')
    expect(saveStep(body('a'), meu, readSaved(meu))).toBe('same')
    expect(saveStep(body('c'), meu, outro)).toBe('conflict')
    expect(saveStep(body('b'), meu, outro)).toBe('same')
    expect(saveStep(body('c'), meu, readSaved(null))).toBe('write')
    expect(saveStep(body('c'), meu, readSaved('{'))).toBe('conflict')
  })
})

describe('as cópias de projectos que não abriram', () => {
  test('acham-se e apagam-se, e o projecto fica', () => {
    // no browser as chaves são propriedades do armazenamento
    globalThis.localStorage = /** @type {any} */ ({
      [`${KEY}:recusado:2026`]: 'x',
      [KEY]: '{}',
      removeItem(k) {
        delete this[k]
      },
    })
    expect(rejectedCopies()).toEqual([`${KEY}:recusado:2026`])
    dropRejected(rejectedCopies())
    expect(rejectedCopies()).toEqual([])
    expect(localStorage[KEY]).toBe('{}')
    globalThis.localStorage = /** @type {any} */ (undefined)
    expect(rejectedCopies()).toEqual([])
    browserVazio()
  })
})

describe('na sessão', () => {
  const gravado = () => readSaved(localStorage.getItem(KEY))
  const nome = () => JSON.parse(localStorage.getItem(KEY)).missionName
  let raiz
  /** O projecto só com o nome: chega para gravar, ler e repor. */
  const abrir = async () => {
    const s = {}
    function App() {
      const [missionName, setName] = useState('')
      // o objecto muda só com o nome, como o projectState do App
      const [state, setState] = useState(() => ({ missionName: '' }))
      if (state.missionName !== missionName) setState({ missionName })
      Object.assign(
        s,
        useProject({
          state,
          missionName,
          applyNormalized: (n) => setName(n.missionName),
          onLoaded: () => {},
          setImportError: () => {},
          t: (k) => k,
        }),
        { setName, missionName },
      )
      return null
    }
    raiz = createRoot(emptyContainer())
    await act(async () => raiz.render(createElement(App)))
    return s
  }
  const espera = () => act(async () => vi.advanceTimersByTime(AUTOSAVE_DELAY_MS + 1))
  const muda = (s, n) => act(async () => s.setName(n))
  const avisar = (e) => window.dispatchEvent(Object.assign(new Event('storage'), e))
  /** O outro separador grava: o texto muda e chega o evento `storage`. */
  const outroGrava = (n, avisa = true) =>
    act(async () => {
      const newValue = stampSaved(body(n), gravado().rev + 1)
      localStorage.setItem(KEY, newValue)
      if (avisa) avisar({ key: KEY, newValue })
    })

  beforeEach(() => {
    vi.useFakeTimers()
    browserVazio()
    globalThis.document = /** @type {any} */ (
      Object.assign(new EventTarget(), { documentElement: { dataset: {} } })
    )
    localStorage.setItem(KEY, body('inicial'))
  })
  afterEach(async () => {
    await act(async () => raiz.unmount())
    delete globalThis.document
    vi.useRealTimers()
  })

  test('o mais antigo não passa por cima do que o outro gravou', async () => {
    const s = await abrir()
    await espera()
    await outroGrava('do outro', false)
    await muda(s, 'velha')
    await espera()
    expect(nome()).toBe('do outro')
    expect(s.autosave.saving).toBe('conflict')
    expect(s.autosave.conflict.at).toBe(gravado().at)
    // e assim fica, por mais que se mexa, até se escolher
    await muda(s, 'velha 2')
    await espera()
    expect(nome()).toBe('do outro')
  })

  test('vê-se logo, sem se mexer; carregar traz a do outro e a gravação segue', async () => {
    const s = await abrir()
    await espera()
    await outroGrava('do outro')
    expect(s.autosave.saving).toBe('conflict')
    await act(async () => expect(s.autosave.loadOther()).toBe(true))
    expect(s.missionName).toBe('do outro')
    expect(s.autosave.conflict).toBeNull()
    await espera()
    await muda(s, 'seguinte')
    await espera()
    expect(nome()).toBe('seguinte')
  })

  test('ficar com esta escreve-a por cima, com a revisão a seguir', async () => {
    const s = await abrir()
    await espera()
    await outroGrava('do outro')
    const { rev } = gravado()
    await muda(s, 'esta')
    await act(async () => s.autosave.keepThis())
    expect(nome()).toBe('esta')
    expect(gravado().rev).toBe(rev + 1)
    expect(s.autosave.saving).toBe('saved')
  })

  test.each(['pagehide', 'visibilitychange'])(
    'a última alteração grava-se logo com %s, uma só vez',
    async (evento) => {
      const s = await abrir()
      await espera()
      expect(s.autosave.saving).toBe('saved')
      await muda(s, 'à última hora')
      expect(s.autosave.saving).toBe('pending')
      const sair = () =>
        act(async () => {
          document.visibilityState = 'hidden'
          ;(evento === 'pagehide' ? window : document).dispatchEvent(new Event(evento))
        })
      await sair()
      expect(nome()).toBe('à última hora')
      expect(s.autosave.saving).toBe('saved')
      const { rev } = gravado()
      await sair()
      await espera()
      expect(gravado().rev).toBe(rev)
      // a página à vista não grava antes do tempo
      await muda(s, 'com tempo')
      document.visibilityState = 'visible'
      await act(async () => document.dispatchEvent(new Event('visibilitychange')))
      expect(nome()).toBe('à última hora')
    },
  )

  test('fechar com a gravação parada não escreve por cima do outro', async () => {
    const s = await abrir()
    await espera()
    await outroGrava('do outro', false)
    await muda(s, 'velha')
    await act(async () => window.dispatchEvent(new Event('pagehide')))
    expect(nome()).toBe('do outro')
    expect(s.autosave.saving).toBe('conflict')
  })

  test('o outro grava o mesmo, ou apaga: não há nada a perguntar', async () => {
    const s = await abrir()
    await espera()
    const { raw } = gravado()
    const mesmo = stampSaved(readSaved(raw).body, 40)
    localStorage.setItem(KEY, mesmo)
    await act(async () => {
      for (const e of [{ key: KEY, newValue: mesmo }, { key: KEY, newValue: null }, { key: 'x' }])
        avisar(e)
    })
    expect(s.autosave.conflict).toBeNull()
    await muda(s, 'nova')
    await espera()
    expect(gravado()).toMatchObject({ rev: 41 })
    localStorage.removeItem(KEY)
    await muda(s, 'outra vez')
    await espera()
    expect(nome()).toBe('outra vez')
  })

  test('o que o outro gravou não se lê: di-lo, e continua parada', async () => {
    const s = await abrir()
    await espera()
    localStorage.setItem(KEY, '{')
    await muda(s, 'esta')
    await espera()
    expect(s.autosave.saving).toBe('conflict')
    await act(async () => expect(s.autosave.loadOther()).toBe(false))
    localStorage.setItem(KEY, JSON.stringify({ version: 99 }))
    await act(async () => expect(s.autosave.loadOther()).toBe(false))
    expect(s.autosave.saving).toBe('conflict')
    localStorage.removeItem(KEY)
    await act(async () => expect(s.autosave.loadOther()).toBe(true))
    expect(nome()).toBe('esta')
  })
})
