/**
 * Projecto: gravação automática em localStorage (useAutosave.js), hidratação
 * única no arranque, exportação para ficheiro JSON e importação. A forma
 * do ficheiro, a leitura e a migração v1 → v2 estão em mission/project.js;
 * distribuir o projecto normalizado pelo estado é do App (applyNormalized),
 * que é quem tem os setters.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  PROJECT_STORAGE_KEY,
  normalizeProject,
  projectFileName,
  projectFingerprint,
  projectFileText,
} from '../mission/project.js'
import { fieldLogMark } from '../mission/fieldLog.js'
import { geometryRefusal } from '../mission/projectGeometry.js'
import { useAutosave } from './useAutosave.js'
import { checklistOf, useChecklist } from './useFlightLog.js'
import { AUTOSAVE_DELAY_MS } from '../mission/limits/interface.js'
import { downloadBlob } from '../utils/exporters.js'

/**
 * Ao lado do projecto gravado: o resumo do que foi guardado num ficheiro, ou aberto de um, e,
 * depois de um espaço, o da checklist que esse ficheiro leva (fieldLogMark), se tem alguma coisa.
 */
export const PROJECT_FILE_KEY = `${PROJECT_STORAGE_KEY}:ficheiro`

/** @param {any} state @param {string} log */
const fileMarkOf = (state, log) => [projectFingerprint(state), log].filter(Boolean).join(' ')

/** Chave da cópia de um projecto gravado que não se conseguiu ler (M3-C7). */
export function rejectedProjectKey(now = new Date()) {
  return `${PROJECT_STORAGE_KEY}:recusado:${now.toISOString().slice(0, 19).replace(/[:T]/g, '-')}`
}

/**
 * @param {object} args
 * @param {object} args.state tudo o que o projecto guarda (memoizado pelo App)
 * @param {string} args.missionName
 * @param {(n: object) => void} args.applyNormalized distribui um projecto normalizado pelo estado
 * @param {() => void} args.onLoaded chamado quando um projecto com área foi carregado (enquadrar o mapa)
 * @param {(msg: string|null) => void} args.setImportError
 * @param {(key: string, vars?: object) => string} args.t
 * @param {() => void} [args.beforeExport] acerta o que ainda está por acertar no estado, para o
 *   ficheiro o levar
 */
export function useProject({
  state,
  missionName,
  applyNormalized,
  onLoaded,
  setImportError,
  t,
  beforeExport,
}) {
  // o projecto gravado já se leu (ou não havia). É estado, e não uma ref, para
  // chegar no mesmo render que o projecto reposto: quem grava ou lê pelo nome
  // da missão nunca vê o estado vazio de antes como se fosse o do projecto
  const [hydrated, setHydrated] = useState(false)
  // o que se gravou no browser não é um ficheiro: por abrir outro projecto perde-se o que
  // não está em nenhum. `blank` é a aplicação acabada de abrir, sem trabalho nenhum
  const marks = useRef({ blank: '', file: /** @type {string|null} */ (null) })
  const [inFile, setInFile] = useState(/** @type {'blank'|'changed'|'saved'} */ ('blank'))
  const stateRef = useRef(state)
  useLayoutEffect(() => {
    stateRef.current = state
  }, [state])
  // a checklist do ficheiro acabado de abrir, até o projecto dele estar aplicado
  const openedRef = useRef(/** @type {{log: string}|null} */ (null))
  // um voo marcado depois de guardar também não está em nenhum ficheiro: o cabeçalho di-lo,
  // e «Abrir projecto» pergunta, mesmo sem trabalho nenhum no projecto
  const [logInFile, setLogInFile] = useState('')
  const checklist = useChecklist(missionName)
  const logNow = useMemo(() => fieldLogMark(checklist), [checklist])
  const setFileMark = useCallback((/** @type {string|null} */ mark) => {
    marks.current.file = mark
    setLogInFile(mark?.split(' ')[1] ?? '')
    try {
      if (mark) localStorage.setItem(PROJECT_FILE_KEY, mark)
      else localStorage.removeItem(PROJECT_FILE_KEY)
    } catch {
      /* armazenamento recusado: ao recarregar pergunta-se a mais */
    }
  }, [])
  /** O projecto: sem trabalho nenhum, com trabalho que não está em nenhum ficheiro, ou todo num. */
  const checkProject = useCallback(() => {
    const now = projectFingerprint(stateRef.current)
    if (now === marks.current.file?.split(' ')[0]) return 'saved'
    return now === marks.current.blank ? 'blank' : 'changed'
  }, [])
  /** O que se perde de vista ao abrir outro: o projecto, ou só a checklist e os voos feitos. */
  const unsaved = useCallback(() => {
    if (checkProject() === 'changed') return 'project'
    const log = marks.current.file?.split(' ')[1] ?? ''
    return fieldLogMark(checklistOf(missionName)) === log ? null : 'log'
  }, [checkProject, missionName])

  /** Lê e aplica um projecto (v1 ou v2); devolve false se não for um projecto. */
  const applyProject = useCallback(
    (p) => {
      const n = normalizeProject(p)
      if (!n) return false
      applyNormalized(n)
      return true
    },
    [applyNormalized],
  )

  // se o trabalho está num ficheiro vê-se ao mesmo tempo que se grava, e antes de o dizer
  useEffect(() => {
    if (!hydrated) return
    // o projecto que se abriu de um ficheiro, já como ficou na aplicação
    if (openedRef.current) {
      setFileMark(fileMarkOf(state, openedRef.current.log))
      openedRef.current = null
    }
    const timer = setTimeout(() => setInFile(checkProject()), AUTOSAVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [state, hydrated, setFileMark, checkProject])

  // a gravação automática; o cabeçalho diz em que está
  const autosave = useAutosave({
    state,
    hydrated,
    onLoad: (p) => {
      const ok = applyProject(p)
      // o ficheiro em que está é o que o outro separador guardou ou abriu
      if (ok) setFileMark(localStorage.getItem(PROJECT_FILE_KEY))
      if (ok && p.ring) onLoaded()
      return ok
    },
  })
  const { startFrom } = autosave

  // Hidratação única no arranque: applyProject reconstitui uma dezena de
  // átomos de estado a partir do projecto gravado, e passá-los todos a
  // inicializadores preguiçosos de useState não é um acerto local. Custa um
  // render extra, uma só vez.
  useEffect(() => {
    let raw = null
    marks.current.blank = projectFingerprint(state)
    try {
      raw = localStorage.getItem(PROJECT_STORAGE_KEY)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFileMark(localStorage.getItem(PROJECT_FILE_KEY))
    } catch {
      /* armazenamento recusado: começa-se vazio */
    }
    startFrom(raw)
    if (raw) {
      let ok = false
      try {
        const p = JSON.parse(raw)
        ok = applyProject(p)
        if (ok && p.ring) onLoaded()
      } catch {
        ok = false
      }
      if (!ok) {
        // O projecto gravado não se leu (JSON inválido, versão desconhecida,
        // coordenadas inválidas): fica numa cópia datada antes de a gravação
        // automática escrever o estado vazio por cima (M3-C7), e diz-se
        const key = rejectedProjectKey()
        try {
          localStorage.setItem(key, raw)
        } catch {
          /* sem espaço: a cópia não fica, o aviso sim */
        }
        setImportError(t('project.err.rejected', { key }))
      }
    }
    setHydrated(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const exportProject = useCallback(() => {
    // um voo marcado há instantes já vai na lista dos que contam
    if (beforeExport) flushSync(beforeExport)
    const now = stateRef.current
    downloadBlob(
      new Blob([projectFileText(now, checklistOf(missionName))], { type: 'application/json' }),
      projectFileName(missionName),
    )
    setFileMark(fileMarkOf(now, fieldLogMark(checklistOf(missionName))))
    setInFile('saved')
  }, [beforeExport, missionName, setFileMark])

  // o projecto do ficheiro, lido e por aplicar; null sem ficheiro, false se não é um
  // projecto (quem o abriu mostra o erro também onde a acção foi feita)
  const readProject = useCallback(
    async (file) => {
      if (!file) return null
      let n = null
      let why = null
      try {
        const p = JSON.parse(await file.text())
        n = normalizeProject(p)
        if (!n) why = geometryRefusal(p)
      } catch {
        /* não é JSON, ou não é um projecto */
      }
      if (!n) setImportError(why ? t(why.key, why.vars) : t('project.err.invalid'))
      return n ?? false
    },
    [setImportError, t],
  )
  /** Depois de aplicado, com `apply`, um projecto lido de um ficheiro. */
  const openProject = useCallback(
    (n, apply) => {
      openedRef.current = { log: fieldLogMark(n.checklist) }
      apply(n)
      if (n.ring) onLoaded()
    },
    [onLoaded],
  )

  return {
    exportProject,
    readProject,
    openProject,
    autosave,
    inFile: logNow !== logInFile ? 'changed' : inFile,
    unsaved,
    fileMark: () => marks.current.file,
    setFileMark,
    hydrated,
  }
}
