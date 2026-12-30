/**
 * Terreno: relevo global (Terrarium) descarregado automaticamente ou MDT
 * local importado, cobertura da área, opções de terrain follow e sugestões
 * para encostas. O cálculo das alturas por waypoint (terrainResult) fica no
 * App, porque depende do plano e dos blocos; a leitura de ficheiros está em
 * utils/demFile.js e a descarga em utils/terrain.js.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fitSlopePlane, loadTerrain, withSafeElevation } from '../utils/terrain.js'
import { loadDemFromFile } from '../utils/demFile.js'
import { DEFAULT_TERRAIN_FOLLOW } from '../mission/defaults.js'
import { isOffline } from '../utils/tileCache.js'
import { bboxCovers, bboxIntersects } from '../mission/corridorTerrain.js'
import { errorInfo } from '../utils/appError.js'
import { NO_GUARD } from './useFlownGuard.js'
import { demDoubt } from '../mission/demCheck.js'
import { SLOPE_MIN_DEG, BASE_BOX_MARGIN_DEG, DEM_COMPARE_MS } from '../mission/limits/terrain.js'
import {
  EDIT_DEBOUNCE_MS,
  FILE_CROP_DELAY_MS,
  RETRY_DELAYS_MS,
} from '../mission/limits/interface.js'

/** Chave de uma caixa para as tentativas automáticas (~10 m). */
const boxKey = (b) => b.map((v) => v.toFixed(4)).join(',')

/** Sem relevo: como a aplicação abre. */
const NO_TERRAIN = { status: 'idle', data: null, error: null }
const NO_ATTEMPTS = { key: null, attempts: 0 }

/** A caixa com ~1 km de margem, para incluir a base. @returns {[number, number, number, number]} */
const withMargin = (b) => {
  const m = BASE_BOX_MARGIN_DEG
  return [b[0] - m, b[1] - m, b[2] + m, b[3] + m]
}

/**
 * O relevo global para comparar com um ficheiro, se chega a tempo; null sem ele. Só serve
 * para levantar dúvidas: uma falha não impede a importação.
 */
async function globalToCompare(box) {
  if (isOffline()) return null
  let timer
  const late = new Promise((done) => {
    timer = setTimeout(done, DEM_COMPARE_MS, null)
  })
  try {
    return (await Promise.race([loadTerrain(withMargin(box)), late])) ?? null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** O relevo carregado cobre a caixa [oeste, sul, este, norte]? */
export function terrainCoversBox(terrain, box) {
  if (terrain.status !== 'ready' || !box || !terrain.data?.bbox) return false
  const [a, b, c, d] = terrain.data.bbox
  return box[0] >= a && box[1] >= b && box[2] <= c && box[3] <= d
}

/**
 * O relevo carregado e as opções de seguimento de terreno, à parte de quem o
 * descarrega: a divisão da área (useAreaGeometry), que vem antes da caixa a cobrir,
 * lê-os para a folga automática da «Bateria» (#228).
 */
export function useTerrainStore() {
  const [loaded, setTerrain] = useState(
    /** @type {{status: string, data: any, error: null | (import('../utils/appError.js').ErrorInfo & {offline?: boolean}), fromFile?: boolean}} */ (
      NO_TERRAIN
    ),
  )
  // todos os hooks e vistas lêem o relevo daqui, muitos ao desenhar: um
  // `elevationAt` que lance não pode desmontar a aplicação
  const terrain = useMemo(
    () => (loaded.data ? { ...loaded, data: withSafeElevation(loaded.data) } : loaded),
    [loaded],
  )
  const [terrainFollow, setTerrainFollow] = useState(() => ({ ...DEFAULT_TERRAIN_FOLLOW }))
  return { loaded, setTerrain, terrain, terrainFollow, setTerrainFollow }
}

/**
 * `targetBbox`, quando dado, é a caixa a cobrir com relevo em vez da da área
 * (todas as geometrias do projecto juntas: ver terrainTargetBbox). Sem ele,
 * a caixa da área.
 *
 * Não há missão sem relevo: as alturas são relativas à descolagem e só o
 * relevo diz a que altura do chão se voa. Cada geometria fechada (área
 * desenhada ou importada, eixo, fachada, órbita) descarrega logo o relevo
 * global que a cubra (ou recorta de novo o MDT importado, se o houver);
 * uma falha volta a tentar sozinha, e o preflight bloqueia a exportação
 * enquanto o relevo não cobrir a rota.
 */
export function useTerrain({
  geom,
  ringValid,
  targetBbox = null,
  activeBbox = null,
  // nome e tipo (MDT/MDS) do ficheiro de relevo do projecto aberto
  rememberedDem = null,
  // o relevo guardado acima (useTerrainStore); sem ele, um próprio
  store = null,
  // a pergunta antes de um relevo que ponha voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
}) {
  const { ring, ringBbox: areaBbox } = geom
  const ringBbox = targetBbox ?? areaBbox
  // o MDT importado recorta-se só para o separador aberto: recortar de novo
  // o ficheiro é barato e a união de todas as geometrias (área e um
  // corredor ao lado) baixava a resolução da grelha (2048 píxeis de lado)
  const fileBox = activeBbox ?? ringBbox
  const own = useTerrainStore()
  const { loaded, setTerrain, terrain, terrainFollow, setTerrainFollow } = store ?? own
  // o ficheiro importado é um MDT (só o chão: o caso por omissão, e o relevo
  // global também o é) ou um MDS (com a vegetação e as construções): diz-o
  // o operador ao importar; as bacias de visão só somam vegetação a um MDT
  const [demSurface, setDemSurface] = useState(/** @type {'dtm'|'dsm'} */ ('dtm'))
  // nome do ficheiro importado em uso: estável enquanto o mesmo ficheiro é
  // recortado de novo (o relevo passa por «a carregar» sem o nome); só
  // muda ao importar outro, ao escolher o global ou numa falha de leitura
  const [demFileLabel, setDemFileLabel] = useState(/** @type {string|null} */ (null))

  // Só o pedido mais recente conta: uma descarga lenta de uma caixa antiga
  // não pode substituir o relevo da geometria actual
  const requestRef = useRef(0)
  // caixa e número de descargas automáticas já tentadas para ela
  const autoRef = useRef(/** @type {{key: string|null, attempts: number}} */ (NO_ATTEMPTS))
  // MDT importado: o ficheiro e a sua extensão completa. Enquanto tocar na
  // caixa a cobrir, o relevo vem dele (recortado de novo quando a caixa
  // cresce ou se volta a um separador que ele cobre), nunca do global.
  const fileRef = useRef(/** @type {{file: any, extent: number[]|null}|null} */ (null))

  // o último relevo global, para comparar com ele as cotas de um ficheiro
  const globalRef = useRef(/** @type {any} */ (null))
  // um ficheiro com cotas que não parecem certas, à espera da resposta
  const [demQuestion, setDemQuestion] = useState(
    /** @type {{name: string, doubt: import('../mission/demCheck.js').DemDoubt, answer: (use: boolean) => void}|null} */ (
      null
    ),
  )

  /**
   * O relevo que chegou, com a conta dos voos feitos que ele põe por voar. `before`: o que
   * havia quando o operador o pediu, a que se volta com «Cancelar»; sem ele, veio sozinho, e
   * não se pergunta.
   */
  const putTerrain = useCallback(
    (/** @type {any} */ next, /** @type {number} */ req, /** @type {(() => void)|null} */ back) =>
      guard.ask(
        { terrain: next },
        () => {
          if (req === requestRef.current) setTerrain(next)
        },
        {
          what: 'relief',
          quiet: !back,
          cancel: () => {
            if (req === requestRef.current) back?.()
          },
        },
      ),
    [guard, setTerrain],
  )

  // `back`, só a pedido do operador: o que repõe o relevo de antes
  const downloadGlobal = useCallback(
    async (/** @type {(() => void)|null} */ back = null) => {
      if (!ringBbox) return
      setDemQuestion(null)
      const req = ++requestRef.current
      setTerrain({ status: 'loading', data: null, error: null })
      try {
        const data = await loadTerrain(withMargin(ringBbox))
        if (req !== requestRef.current) return
        globalRef.current = data
        putTerrain({ status: 'ready', data, error: null }, req, back)
      } catch (err) {
        if (req !== requestRef.current) return
        // sem rede, a nota diz o que se passa em vez de um HTTP opaco; as
        // áreas já descarregadas continuam a vir da cache persistente. O erro
        // fica com código e variáveis: o painel traduz (M3-C11)
        const info = errorInfo(err)
        setTerrain({
          status: 'error',
          data: null,
          error: {
            ...(info.code
              ? info
              : { ...info, code: 'terrain.generic', params: { d: info.message } }),
            offline: isOffline(),
          },
        })
      }
    },
    [ringBbox, setTerrain, putTerrain],
  )

  /** O relevo tal como está, antes de «Repor tudo» (useProjectReset) ou de importar outro. */
  const captureTerrain = useCallback(
    () => ({
      loaded,
      demSurface,
      demFileLabel,
      file: fileRef.current,
      auto: autoRef.current,
    }),
    [loaded, demSurface, demFileLabel],
  )
  /** Põe um relevo guardado, ou, sem argumento, nenhum: o que se descarregava já não conta. */
  const restoreTerrain = useCallback(
    (saved = null) => {
      requestRef.current += 1
      setDemQuestion(null)
      // guardado a meio de uma descarga, que ficou sem efeito: volta a pedir-se
      const loading = saved?.loaded.status === 'loading'
      fileRef.current = saved?.file ?? null
      autoRef.current = saved && !loading ? saved.auto : NO_ATTEMPTS
      setTerrain(saved && !loading ? saved.loaded : NO_TERRAIN)
      setDemSurface(saved?.demSurface ?? 'dtm')
      setDemFileLabel(saved?.demFileLabel ?? null)
    },
    [setTerrain],
  )

  // O botão «Descarregar relevo global» é uma escolha do operador: larga o
  // MDT importado (a descarga automática nunca o faz)
  const handleLoadTerrain = useCallback(() => {
    const before = captureTerrain()
    fileRef.current = null
    setDemFileLabel(null)
    return downloadGlobal(() => restoreTerrain(before))
  }, [captureTerrain, downloadGlobal, restoreTerrain])

  // `before`, só ao importar: o relevo a que se volta se as cotas não parecem certas e o
  // operador não o quer. Um recorte do mesmo ficheiro não volta a perguntar.
  const cropFromFile = useCallback(
    async (file, before = null) => {
      if (!file || !fileBox) return
      // recortado para esta caixa: a descarga automática não o repete
      autoRef.current = { key: 'file:' + boxKey(fileBox), attempts: 1 }
      const req = ++requestRef.current
      setTerrain({ status: 'loading', data: null, error: null })
      try {
        const data = await loadDemFromFile(file, fileBox)
        if (req !== requestRef.current) return
        const accept = (doubt) => {
          fileRef.current = { file, extent: data.fileBbox ?? null }
          putTerrain(
            { status: 'ready', data: doubt ? { ...data, doubt } : data, error: null },
            req,
            before && (() => restoreTerrain(before)),
          )
        }
        const box = fileBox
        const doubtNow = async () => {
          const known = globalRef.current
          if (!known || !bboxCovers(known.bbox, box))
            globalRef.current = (await globalToCompare(box)) ?? known
          const global = globalRef.current
          return demDoubt(data, bboxCovers(global?.bbox, box) ? global : null, box)
        }
        if (!before) {
          accept(null)
          const doubt = await doubtNow()
          // já contado: é o mesmo relevo, com a dúvida
          if (doubt && req === requestRef.current)
            setTerrain((t) => (t.data === data ? { ...t, data: { ...data, doubt } } : t))
          return
        }
        const doubt = await doubtNow()
        if (req !== requestRef.current) return
        if (!doubt) return accept(null)
        setDemQuestion({
          name: file.name || 'MDT',
          doubt,
          answer: (yes) => {
            setDemQuestion(null)
            if (req !== requestRef.current) return
            if (yes) accept(doubt)
            else restoreTerrain(before)
          },
        })
      } catch (err) {
        if (req !== requestRef.current) return
        // o erro do ficheiro fica à vista: nada de o tapar logo com o relevo
        // global (o botão manual carrega-o; mudar a geometria também)
        fileRef.current = null
        setDemFileLabel(null)
        autoRef.current = { key: boxKey(ringBbox), attempts: Infinity }
        const info = errorInfo(err)
        setTerrain({
          status: 'error',
          data: null,
          error: info.code ? info : { ...info, code: 'dem.generic', params: { d: info.message } },
          fromFile: true,
        })
      }
    },
    [fileBox, ringBbox, setTerrain, putTerrain, restoreTerrain],
  )

  // Importar um MDT GeoTIFF local (ex.: LiDAR DGT 50 cm/2 m) como fonte
  const handleImportDem = useCallback(
    (file) => {
      if (!file) return
      setDemQuestion(null)
      const before = captureTerrain()
      fileRef.current = { file, extent: null }
      setDemFileLabel(file.name || 'MDT')
      // o mesmo ficheiro que o projecto usou volta com a escolha gravada;
      // qualquer outro começa como MDT (o caso por omissão)
      setDemSurface(
        rememberedDem && file.name && file.name === rememberedDem.label
          ? rememberedDem.surface
          : 'dtm',
      )
      return cropFromFile(file, before)
    },
    [captureTerrain, cropFromFile, rememberedDem],
  )

  /**
   * Abre-se outro projecto, com o ficheiro de relevo `dem` (nome e tipo) ou
   * sem ele. O ficheiro carregado só fica se for esse, com o tipo que o projecto
   * grava; senão sai: era o do projecto anterior, e gravava-se neste. O relevo
   * global fica, se cobrir a área nova.
   */
  const openProjectTerrain = useCallback(
    (dem = null) => {
      const file = fileRef.current?.file
      if (file && dem && (file.name || 'MDT') === dem.label) setDemSurface(dem.surface)
      // um ficheiro, ou o erro de um que não se leu
      else if (file || autoRef.current.attempts === Infinity) restoreTerrain()
    },
    [restoreTerrain],
  )

  // A área está coberta pelo relevo carregado? Mede-se contra a caixa DA
  // ÁREA: um MDT importado para a área continua a cobri-la mesmo depois de
  // se desenhar um corredor ao lado (a caixa conjunta só serve para carregar).
  const terrainCovers = useMemo(() => terrainCoversBox(terrain, areaBbox), [terrain, areaBbox])
  // e a caixa a carregar (área e corredor juntos), para a descarga automática
  const targetCovers = useMemo(() => terrainCoversBox(terrain, ringBbox), [terrain, ringBbox])

  // Relevo automático sempre que a caixa a cobrir não está coberta:
  // - MDT importado que toca na caixa: recorta-se de novo do mesmo ficheiro
  //   (uma vez por caixa; se o ficheiro não chegar, o preflight diz porquê).
  //   A DGT ou o último levantamento valem mais do que os ~30 m globais, e
  //   só o operador troca o ficheiro pelo global;
  // - senão, relevo global: já, numa geometria nova (nada do relevo
  //   carregado lhe toca); com uma espera curta numa geometria editada para
  //   lá dele (não descarregar a cada vértice arrastado);
  // - falha (ou resultado que não cobre a caixa): volta a tentar sozinha
  //   (3 s, 10 s, 30 s) e outra vez quando a ligação volta; o botão manual
  //   continua lá.
  const [onlineTick, setOnlineTick] = useState(0)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onOnline = () => {
      // a falha a ler um ficheiro não é de rede: fica à vista
      if (autoRef.current.attempts !== Infinity)
        autoRef.current = { ...autoRef.current, attempts: 0 }
      setOnlineTick((n) => n + 1)
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [])
  useEffect(() => {
    if (!ringBbox) return
    if (!targetBbox && (!ring || !ringValid)) return
    if (terrain.status === 'loading') return
    const f = fileRef.current
    const preferFile = Boolean(f && (!f.extent || bboxIntersects(f.extent, fileBox)))
    if (preferFile) {
      // MDT importado: a caixa é a do separador aberto
      if (terrain.status === 'ready' && terrain.data?.source === 'file') {
        if (terrainCoversBox(terrain, fileBox)) return
      }
      const key = 'file:' + boxKey(fileBox)
      if (autoRef.current.key === key) return // já recortado para esta caixa
      // uma espera curta junta as mudanças seguidas (a rota do separador
      // chega um render depois da geometria): um só recorte
      const timer = setTimeout(() => cropFromFile(f.file), FILE_CROP_DELAY_MS)
      return () => clearTimeout(timer)
    }
    if (terrain.status === 'ready' && targetCovers) return
    const loadedBox = terrain.status === 'ready' ? terrain.data?.bbox : null
    const key = boxKey(ringBbox)
    const tried = autoRef.current.key === key ? autoRef.current.attempts : 0
    let delay = bboxIntersects(loadedBox, ringBbox) ? EDIT_DEBOUNCE_MS : 0
    // já se descarregou para esta caixa e não ficou coberta (falha, ou um
    // resultado curto): espera crescente e um limite, nunca um ciclo
    if (tried > 0) {
      if (tried > RETRY_DELAYS_MS.length) return
      delay = RETRY_DELAYS_MS[tried - 1]
    }
    const timer = setTimeout(() => {
      autoRef.current = { key, attempts: tried + 1 }
      downloadGlobal()
    }, delay)
    return () => clearTimeout(timer)
  }, [
    ring,
    ringValid,
    ringBbox,
    fileBox,
    targetBbox,
    terrain,
    targetCovers,
    downloadGlobal,
    cropFromFile,
    onlineTick,
  ])

  // Sugestão para encostas íngremes (T4.5): plano médio do terreno na área
  // → linhas ao longo das curvas de nível. Só sugestão; nada é aplicado
  // automaticamente. A sugestão de gimbal a −(90 − inclinação) caiu (M2-T9):
  // com `followWayline` a câmara inclina-se para a FRENTE, ao longo da curva
  // de nível e em sentidos alternados na serpentina, não para a encosta —
  // aplicá-la piorava a incidência em relação a nadir (20° → 28°).
  const slopeHint = useMemo(() => {
    if (terrain.status !== 'ready' || !terrainCovers || !ring || !ringValid) return null
    const fit = fitSlopePlane(terrain.data, ring)
    if (!fit || fit.slopeDeg < SLOPE_MIN_DEG) return null
    return fit
  }, [terrain, terrainCovers, ring, ringValid])

  return {
    terrain,
    setTerrain,
    // o relevo chegou para o que há a cobrir, ou é o do ficheiro que se escolheu
    settled:
      (terrain.status === 'ready' && (targetCovers || terrain.data?.source === 'file')) ||
      // o ficheiro não se leu: fica assim até o operador carregar outro
      (terrain.status === 'error' && Boolean(terrain.fromFile)),
    terrainFollow,
    setTerrainFollow,
    handleLoadTerrain,
    handleImportDem,
    terrainCovers,
    slopeHint,
    // MDT ou MDS do ficheiro importado (o global é sempre MDT)
    demSurface,
    setDemSurface,
    demFileLabel,
    demQuestion,
    captureTerrain,
    restoreTerrain,
    openProjectTerrain,
  }
}
