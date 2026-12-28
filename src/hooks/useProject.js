/**
 * Projecto: gravação automática em localStorage (debounce), hidratação
 * única no arranque, exportação para ficheiro JSON e importação. A forma
 * do ficheiro, a leitura e a migração v1 → v2 estão em mission/project.js;
 * distribuir o projecto normalizado pelo estado é do App (applyNormalized),
 * que é quem tem os setters.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  PROJECT_STORAGE_KEY,
  normalizeProject,
  projectFileName,
  projectFingerprint,
  projectFileText,
  serializeProject,
} from '../mission/project.js'
import { fieldLogMark } from '../mission/fieldLog.js'
import { checklistOf, useChecklist } from './useFlightLog.js'
import { downloadBlob } from '../utils/exporters.js'
import { AUTOSAVE_DELAY_MS } from '../mission/limits/interface.js'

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
 */
export function useProject({ state, missionName, applyNormalized, onLoaded, setImportError, t }) {
  // o projecto gravado já se leu (ou não havia). É estado, e não uma ref, para
  // chegar no mesmo render que o projecto reposto: quem grava ou lê pelo nome
  // da missão nunca vê o estado vazio de antes como se fosse o do projecto
  const [hydrated, setHydrated] = useState(false)
  // o que se gravou no browser não é um ficheiro: por abrir outro projecto perde-se o que
  // não está em nenhum. `blank` é a aplicação acabada de abrir, sem trabalho nenhum
  const marks = useRef({ blank: '', file: /** @type {string|null} */ (null) })
  const [inFile, setInFile] = useState(/** @type {'blank'|'changed'|'saved'} */ ('blank'))
  const stateRef = useRef(state)
  // a checklist do ficheiro acabado de abrir, até o projecto dele estar aplicado
  const openedRef = useRef(/** @type {{log: string}|null} */ (null))
  // um voo marcado depois de guardar também não está em nenhum ficheiro. Abrir outro
  // projecto não o perde (a checklist é de cada missão), e por isso só o cabeçalho o diz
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
  /** Sem trabalho nenhum, com trabalho que não está em nenhum ficheiro, ou todo num. */
  const checkFile = useCallback(() => {
    const now = projectFingerprint(stateRef.current)
    if (now === marks.current.file?.split(' ')[0]) return 'saved'
    return now === marks.current.blank ? 'blank' : 'changed'
  }, [])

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

  // gravação automática (debounce 500 ms); o cabeçalho diz quando o browser
  // a recusa (armazenamento bloqueado ou cheio). null até à primeira
  // tentativa: antes dela não se sabe se fica gravado
  const [autosaveFailed, setAutosaveFailed] = useState(/** @type {boolean|null} */ (null))
  useEffect(() => {
    stateRef.current = state
    if (!hydrated) return
    // o projecto que se abriu de um ficheiro, já como ficou na aplicação
    if (openedRef.current) {
      setFileMark(fileMarkOf(state, openedRef.current.log))
      openedRef.current = null
    }
    // o estado da gravação fica no documento, sem redesenhar nada: quem espera
    // por ela (os E2E) sabe quando acabou, em vez de contar o tempo
    const mark = (v) => {
      if (typeof document !== 'undefined') document.documentElement.dataset.autosave = v
    }
    mark('pending')
    const t = setTimeout(() => {
      setInFile(checkFile())
      try {
        localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(serializeProject(state)))
        setAutosaveFailed(false)
        mark('saved')
      } catch {
        setAutosaveFailed(true)
        mark('failed')
      }
    }, AUTOSAVE_DELAY_MS)
    return () => clearTimeout(t)
  }, [state, hydrated, setFileMark, checkFile])

  const exportProject = useCallback(() => {
    downloadBlob(
      new Blob([projectFileText(state, checklistOf(missionName))], { type: 'application/json' }),
      projectFileName(missionName),
    )
    setFileMark(fileMarkOf(state, fieldLogMark(checklistOf(missionName))))
    setInFile('saved')
  }, [state, missionName, setFileMark])

  // o projecto do ficheiro, lido e por aplicar; null sem ficheiro, false se não é um
  // projecto (quem o abriu mostra o erro também onde a acção foi feita)
  const readProject = useCallback(
    async (file) => {
      if (!file) return null
      let n = null
      try {
        n = normalizeProject(JSON.parse(await file.text()))
      } catch {
        /* não é JSON, ou não é um projecto */
      }
      if (!n) setImportError(t('project.err.invalid'))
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
    autosaveFailed,
    inFile: inFile === 'saved' && logNow !== logInFile ? 'changed' : inFile,
    checkFile,
    fileMark: () => marks.current.file,
    setFileMark,
    hydrated,
  }
}
