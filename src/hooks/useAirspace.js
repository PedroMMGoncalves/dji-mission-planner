/**
 * O espaço aéreo: as zonas da ANAC e as áreas das capitanias, que vêm com o site. Das zonas
 * há a cópia do ramo `dados` (scripts/anac-copia.mjs) e o ficheiro que o utilizador descarrega
 * da ANAC e abre aqui: conta a mais recente. Ficam as duas no browser, para se verem no campo
 * sem rede, sempre com a sua hora. As interdições temporárias da AAN são outra cópia
 * (scripts/aan-copia.mjs), e juntam-se às zonas as que a ANAC não traz.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { onlyAan, readAanCopy } from '../mission/airspace/aan.js'
import { compactCopy, fileTime, newest, readCopy } from '../mission/airspace/anac.js'
import { browserStorage } from '../utils/browserStorage.js'

export const ANAC_COPY_URL =
  'https://raw.githubusercontent.com/PedroMMGoncalves/dji-mission-planner/dados/anac.json'

export const AAN_COPY_URL =
  'https://raw.githubusercontent.com/PedroMMGoncalves/dji-mission-planner/dados-aan/aan.json'

const CACHE = 'dji-mission-planner:airspace:v1'
/** O ficheiro aberto à mão guarda-se ao lado da cópia; não se pede à rede. */
const FILE_KEY = `${ANAC_COPY_URL}?ficheiro`
const LAYER_KEY = 'dji-mission-planner:airspaceLayer'
/** [ms] A página do espaço aéreo volta a pedir a cópia se a lida tem mais do que isto. */
const AGAIN_MS = 30 * 60000

const openCache = () =>
  typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(CACHE).catch(() => null)

/** @param {Cache|null} cache @param {string} key */
async function keptCopy(cache, key) {
  const kept = await cache?.match(key).catch(() => null)
  return kept ? readCopy(await kept.json().catch(() => null)) : null
}

/** A cópia da rede ou, sem ela, a última guardada; e o ficheiro aberto, se é mais recente. */
async function loadCopy() {
  const cache = await openCache()
  const [site, file] = await Promise.all([siteCopy(cache), keptCopy(cache, FILE_KEY)])
  const copy = newest(site.copy, file)
  const mine = !!copy && copy === file
  return { copy, mine, offline: site.offline && !mine }
}

/** @param {Cache|null} cache */
async function siteCopy(cache) {
  try {
    const res = await fetch(ANAC_COPY_URL)
    if (!res.ok) throw new Error(String(res.status))
    const kept = res.clone()
    const copy = readCopy(await res.json())
    if (!copy) throw new Error('anac.json')
    await cache?.put(ANAC_COPY_URL, kept).catch(() => {})
    return { copy, offline: false }
  } catch {
    return { copy: await keptCopy(cache, ANAC_COPY_URL), offline: true }
  }
}

/** A lista da AAN: a da rede ou, sem ela, a última guardada; null sem nenhuma. */
async function loadAan() {
  const cache = await openCache()
  try {
    const res = await fetch(AAN_COPY_URL)
    if (!res.ok) throw new Error(String(res.status))
    const kept = res.clone()
    const copy = readAanCopy(await res.json())
    if (!copy) throw new Error('aan.json')
    await cache?.put(AAN_COPY_URL, kept).catch(() => {})
    return copy
  } catch {
    const kept = await cache?.match(AAN_COPY_URL).catch(() => null)
    return kept ? readAanCopy(await kept.json().catch(() => null)) : null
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
    // a cópia à vista é o ficheiro que se abriu à mão
    mine: false,
    now: Date.now(),
  }))
  const [coast, setCoast] = useState(
    /** @type {import('../mission/airspace/check.js').CoastAreas|null} */ (null),
  )
  // undefined: ainda a ler; null: não se leu
  const [aan, setAan] = useState(
    /** @type {import('../mission/airspace/aan.js').AanCopy|null|undefined} */ (undefined),
  )
  const last = useRef(-Infinity)

  const load = useCallback(async () => {
    last.current = Date.now()
    loadAan().then((read) => setAan((before) => read ?? before ?? null))
    const { copy, offline, mine } = await loadCopy()
    setState((s) => {
      // um ficheiro aberto entretanto, ou sem Cache API, não se perde
      const best = newest(copy, s.copy)
      const kept = !!best && best !== copy
      return {
        status: best ? 'ready' : 'failed',
        copy: best,
        offline: offline && !(kept && s.mine),
        mine: kept ? s.mine : mine,
        now: Date.now(),
      }
    })
  }, [])
  /**
   * Abre o ficheiro descarregado da ANAC.
   * @param {File} file
   * @returns {Promise<'ok'|'older'|'bad'>} `older`: a cópia à vista é mais recente
   */
  const openFile = useCallback(
    async (file) => {
      const now = Date.now()
      let raw = null
      try {
        const data = JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
        raw = compactCopy(data, new Date(fileTime(file, now)).toISOString())
      } catch {
        /* não é o ficheiro da ANAC, ou está incompleto */
      }
      const copy = readCopy(raw)
      if (!copy) return 'bad'
      if (state.copy && newest(state.copy, copy) !== copy) return 'older'
      setState({ status: 'ready', copy, offline: false, mine: true, now })
      const cache = await openCache()
      await cache?.put(FILE_KEY, new Response(JSON.stringify(raw))).catch(() => {})
      return 'ok'
    },
    [state.copy],
  )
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

  // à parte: o relógio muda a cada minuto, e as zonas não se redesenham por isso
  const own = state.copy
  const zones = useMemo(
    () => [...(own?.zones ?? []), ...onlyAan(own?.zones ?? [], aan)],
    [own, aan],
  )
  return useMemo(
    () => ({
      ...state,
      // as da ANAC e as da AAN: umas não esperam pelas outras
      zones,
      aan,
      coast,
      retry: load,
      refresh,
      openFile,
      layerOn,
      setLayerOn,
    }),
    [state, zones, aan, coast, load, refresh, openFile, layerOn],
  )
}
