/**
 * Gravação automática do projecto em localStorage, com espera: uma de cada vez por
 * separador, sem passar por cima do que outro escreveu (mission/autosave.js).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { readSaved, saveStep, stampSaved } from '../mission/autosave.js'
import { AUTOSAVE_DELAY_MS } from '../mission/limits/interface.js'
import { PROJECT_STORAGE_KEY, serializeProject } from '../mission/project.js'

/**
 * `null`: ainda não se tentou; `conflict`: parada, outro separador gravou outra coisa.
 * @typedef {null|'pending'|'saved'|'failed'|'conflict'} Saving
 */

/** O documento; nos testes sem browser não há. */
const page = () => (typeof document === 'undefined' ? null : document)
const stored = () => readSaved(localStorage.getItem(PROJECT_STORAGE_KEY))

/**
 * @param {{state: any, hydrated: boolean, onLoad: (project: any) => boolean}} o `hydrated`: o
 *   projecto gravado já se repôs; `onLoad` abre o que outro separador gravou, e diz se se leu
 */
export function useAutosave({ state, hydrated, onLoad }) {
  // o texto que este separador leu ou escreveu por último
  const known = useRef(/** @type {string|null} */ (null))
  // a última tentativa, e o estado que gravou
  const [last, setLast] = useState(
    /** @type {{state: any, status: 'saved'|'failed'|null}} */ ({ state: null, status: null }),
  )
  const [conflict, setConflict] = useState(
    /** @type {{at: string|null, name: string}|null} */ (null),
  )
  // os mesmos, para quem grava fora de um render
  // (`waiting`: há uma gravação à espera)
  const now = useRef({
    state,
    saved: /** @type {any} */ (null),
    stopped: false,
    waiting: false,
  })
  useEffect(() => {
    now.current.state = state
  }, [state])

  // o estado da gravação fica no documento, sem redesenhar nada: quem espera
  // por ela (os E2E) sabe quando acabou, em vez de contar o tempo
  const mark = (/** @type {string} */ v) => {
    if (page()) page().documentElement.dataset.autosave = v
  }
  const stop = useCallback((/** @type {import('../mission/autosave.js').Saved} */ there) => {
    now.current.stopped = true
    setConflict({ at: there.at, name: there.name })
    mark('conflict')
  }, [])

  /** Grava o estado de agora; `over`: por cima do que outro separador lá deixou. */
  const save = useCallback(
    (over = false) => {
      const { current } = now
      current.waiting = false
      if (current.stopped && !over) return
      const what = current.state
      const done = (/** @type {'saved'|'failed'} */ status) => {
        current.saved = status === 'saved' ? what : null
        setLast({ state: what, status })
        mark(status)
      }
      try {
        const body = JSON.stringify(serializeProject(what))
        const there = stored()
        const step = over ? 'write' : saveStep(body, known.current, there)
        if (step === 'conflict') {
          stop(there)
          return
        }
        if (step === 'write') {
          const text = stampSaved(body, there.rev + 1)
          localStorage.setItem(PROJECT_STORAGE_KEY, text)
          known.current = text
        } else known.current = there.raw
        done('saved')
      } catch {
        done('failed')
      }
    },
    [stop],
  )

  useEffect(() => {
    if (!hydrated || now.current.stopped) return
    if (now.current.saved === state) return
    mark('pending')
    now.current.waiting = true
    const timer = setTimeout(() => save(), AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [state, hydrated, save])

  // ao fechar, recarregar ou esconder a página, sem esperar: a última alteração perdia-se se
  // viesse a menos de meio segundo disso
  useEffect(() => {
    const flush = () => {
      if (now.current.waiting) save()
    }
    const hidden = () => {
      if (page()?.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    page()?.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('pagehide', flush)
      page()?.removeEventListener('visibilitychange', hidden)
    }
  }, [save])

  // o que outro separador grava vê-se logo, e não só na alteração seguinte
  useEffect(() => {
    if (!hydrated) return
    const look = (/** @type {StorageEvent} */ e) => {
      if (e.key !== PROJECT_STORAGE_KEY || e.newValue == null || now.current.stopped) return
      const there = readSaved(e.newValue)
      const body = JSON.stringify(serializeProject(now.current.state))
      if (saveStep(body, known.current, there) === 'conflict') stop(there)
      else known.current = there.raw
    }
    window.addEventListener('storage', look)
    return () => window.removeEventListener('storage', look)
  }, [hydrated, stop])

  const resume = () => {
    now.current.stopped = false
    setConflict(null)
  }
  /** Fica o deste separador, por cima do outro. */
  const keepThis = () => {
    resume()
    save(true)
  }
  /** Abre-se o que o outro gravou; false se não se lê, e a gravação continua parada. */
  const loadOther = () => {
    const { raw } = stored()
    if (raw == null) {
      keepThis()
      return true
    }
    try {
      if (!onLoad(JSON.parse(raw))) return false
    } catch {
      return false
    }
    known.current = raw
    resume()
    return true
  }

  /** O texto com que se arrancou. */
  const startFrom = useCallback((/** @type {string|null} */ raw) => {
    known.current = raw
  }, [])

  const waiting = last.status === 'saved' && last.state !== state
  /** @type {Saving} */
  const saving = conflict ? 'conflict' : waiting ? 'pending' : last.status
  /** Tenta outra vez, depois de o browser ter recusado. */
  const retry = () => save()
  return { saving, conflict, keepThis, loadOther, retry, startFrom }
}
