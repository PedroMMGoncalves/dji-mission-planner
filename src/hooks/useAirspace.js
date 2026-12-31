/**
 * O espaço aéreo: a cópia das zonas da ANAC, que o GitHub refaz de tempos a tempos no ramo
 * `dados` (scripts/anac-copia.mjs), e as áreas das capitanias, que vêm com o site. A última
 * cópia lida fica no browser, para se ver no campo sem rede, sempre com a sua hora.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { readCopy } from '../mission/airspace/anac.js'
import { browserStorage } from '../utils/browserStorage.js'

export const ANAC_COPY_URL =
  'https://raw.githubusercontent.com/PedroMMGoncalves/dji-mission-planner/dados/anac.json'

const CACHE = 'dji-mission-planner:airspace:v1'
const LAYER_KEY = 'dji-mission-planner:airspaceLayer'
/** [ms] A página do espaço aéreo volta a pedir a cópia se a lida tem mais do que isto. */
const AGAIN_MS = 30 * 60000

const openCache = () =>
  typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(CACHE).catch(() => null)

/** A cópia da rede ou, sem ela, a última guardada. */
async function loadCopy() {
  const cache = await openCache()
  try {
    const res = await fetch(ANAC_COPY_URL)
    if (!res.ok) throw new Error(String(res.status))
    const kept = res.clone()
    const copy = readCopy(await res.json())
    if (!copy) throw new Error('anac.json')
    await cache?.put(ANAC_COPY_URL, kept).catch(() => {})
    return { copy, offline: false }
  } catch {
    const old = await cache?.match(ANAC_COPY_URL).catch(() => null)
    const copy = old ? readCopy(await old.json().catch(() => null)) : null
    return { copy, offline: true }
  }
}

const loadCoast = () =>
  fetch(`${import.meta.env.BASE_URL}capitanias.json`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)

export function useAirspace() {
  const [state, setState] = useState(() => ({
    status: /** @type {'loading'|'ready'|'failed'} */ ('loading'),
    copy: /** @type {import('../mission/airspace/anac.js').AirspaceCopy|null} */ (null),
    offline: false,
    now: Date.now(),
  }))
  const [coast, setCoast] = useState(
    /** @type {import('../mission/airspace/check.js').CoastAreas|null} */ (null),
  )
  const last = useRef(-Infinity)

  const load = useCallback(async () => {
    last.current = Date.now()
    const { copy, offline } = await loadCopy()
    setState((s) => ({
      status: copy || s.copy ? 'ready' : 'failed',
      copy: copy ?? s.copy,
      offline,
      now: Date.now(),
    }))
  }, [])
  /** Volta a pedir a cópia, se a que se leu já não é de agora. */
  const refresh = useCallback(() => {
    if (Date.now() - last.current > AGAIN_MS) load()
  }, [load])

  // depois do arranque, sem atrasar o mapa
  useEffect(() => {
    const id = setTimeout(() => {
      load()
      loadCoast().then(setCoast)
    }, 300)
    return () => clearTimeout(id)
  }, [load])

  // a camada no mapa da missão: ligada por omissão, lembrada neste aparelho
  const [layerOn, setLayerOn] = useState(() => browserStorage()?.getItem(LAYER_KEY) !== '0')
  useEffect(() => {
    try {
      browserStorage()?.setItem(LAYER_KEY, layerOn ? '1' : '0')
    } catch {
      /* ignora */
    }
  }, [layerOn])

  return useMemo(
    () => ({ ...state, coast, retry: load, refresh, layerOn, setLayerOn }),
    [state, coast, load, refresh, layerOn],
  )
}
