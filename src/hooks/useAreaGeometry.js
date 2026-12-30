/**
 * Modo área, parte 1 — a geometria: anel (desenhado, importado ou gerado
 * pela âncora), grelha de células da âncora, mosaico de quadrados (manual
 * ou dimensionado pela bateria), células desactivadas, histórico de edição
 * (Ctrl+Z, também das bases e das atribuições, por `history`) e importação
 * de ficheiros de área. O plano de voo sobre esta
 * geometria fica em useAreaMission, porque depende do terreno, e o terreno
 * (useTerrain) depende do anel daqui — geometria → terreno → plano.
 */
import {
  addNumbers,
  dropNumber,
  freshNumbers,
  savedNumbers,
  zoneNumbersOf,
} from '../mission/zoneNumbers.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { anchorArea, longestEdgeBearing, validateRing } from '../utils/geo.js'
import { longestStripFor } from '../mission/magBlocks.js'
import { NO_LAYOUT, followArea } from '../mission/splitChoices.js'
import { plannedSplit, splitPatch } from '../mission/plannedSplit.js'
import { simplifyRing, simplifyRingIfNeeded } from '../utils/importArea.js'
import { DEFAULT_ANCHOR, DEFAULT_SPLIT } from '../mission/defaults.js'
import { finishDraft } from '../mission/draft.js'
import { draftShapeOf } from '../mission/drawMeasure.js'
import { useActiveCells, useAreaCells } from './areaGeometry/useAreaCells.js'
import {
  applySettingsStep,
  closeTop,
  dropUndoAll,
  listenUndoKey,
  redoStep,
  pushStep,
  undoStep,
} from './areaGeometry/history.js'
import { importAreaFile, importWithCrs } from './areaGeometry/importFile.js'
import { openProjectGeometry } from './areaGeometry/project.js'
import { useAreaTransform, useSideAlign } from './areaGeometry/useAreaTransform.js'
import { useRect } from './areaGeometry/useRect.js'
import { useRedraw } from './areaGeometry/useRedraw.js'
import { followTyping } from './areaGeometry/typedField.js'
import { useZones } from './areaGeometry/useZones.js'
import { NO_GUARD } from './useFlownGuard.js'
import { NO_IMPORT_CHECK } from './useImportCheck.js'
import { swapLonLat } from '../mission/importCheck.js'
import { DEFAULT_ZONE_RADIUS_M } from '../mission/limits/bases.js'
import { partsLeft } from '../mission/areaTransform.js'

/** @type {number[][][]} */
const NO_ZONES = []

/** Os parâmetros do ponto de calibração que o Ctrl+Z repõe. */
const pickCalibration = (p) => ({
  magCalPlaced: p.magCalPlaced,
  magCalLon: p.magCalLon,
  magCalLat: p.magCalLat,
})

/** A âncora com um campo mudado ('size': o comprimento e a largura, de uma vez). */
const anchorWith = (a, key, value) => {
  // no modo quadrado, o lado único controla comprimento e largura
  const both = a.shape === 'square' && (key === 'length' || key === 'width')
  return both || key === 'size' ? { ...a, length: value, width: value } : { ...a, [key]: value }
}

/** Os números das zonas de uma divisão, com `holes` buracos na área. */
const numbersIn = (split, holes) =>
  zoneNumbersOf(split.zoneNumbers, holes, (split.outsideZones ?? NO_ZONES).length)

/**
 * @param {object} args
 * @param {object} args.areaParams parâmetros de voo da área (useAreaParams)
 * @param {Record<string, any>} [args.areaParams.params]
 * @param {Function} [args.areaParams.setParams]
 * @param {import('../mission/areaPipeline/options.js').AreaOptions} args.areaParams.options as
 *   opções de cada etapa do plano
 * @param {Function} args.areaParams.onImportedMission reimportação de um WPML: recebe {name, altitude, speed}
 * @param {Function} [args.areaParams.importedChange] o que essa muda além da área
 * @param {{capture: () => any, restore: (snapshot: any) => void}} [args.history]
 *   estado de fora do hook que entra no mesmo histórico (as bases, as
 *   atribuições manuais e as linhas do Corredor e da Face): `capture` dá o instantâneo antes de uma
 *   edição, `restore` repõe-no ao desfazer
 * @param {string} args.mode modo de interacção corrente ('draw' | 'anchor' | ...)
 * @param {Function} args.setMode
 * @param {Function} args.setDraftVertices
 * @param {number[][]} [args.draftVertices] os vértices do desenho em curso (concluir lê-os)
 * @param {number} [args.zoneRadiusM] raio da zona de descolagem (trânsito de dimensionamento)
 * @param {number} args.batteryMin tempo útil por voo (min, já com a reserva de aterragem; split.reservePct é 0)
 * @param {number|null} [args.vlosM] distância VLOS da aeronave: o tecto do lado por omissão
 * @param {import('./areaGeometry/useAutoSlack.js').FlightInputs|null} [args.flightInputs] as
 *   bases, o relevo e o equipamento, de que a folga automática da «Bateria» depende
 * @param {Pick<ReturnType<typeof import('./useFlownGuard.js').useFlownGuard>['guard'],
 *   'ask'|'watch'|'endRun'>} [args.guard] pergunta antes de uma mudança que ponha voos feitos por voar
 * @param {Pick<ReturnType<typeof import('./useImportCheck.js').useImportCheck>['check'],
 *   'ask'|'withoutBases'|'dropBases'>} [args.importCheck] pergunta antes de uma importação que não pareça certa
 */
export function useAreaGeometry({
  areaParams,
  guard = NO_GUARD,
  importCheck = NO_IMPORT_CHECK,
  history = null,
  mode,
  setMode,
  setDraftVertices,
  // os vértices do desenho em curso (App): concluir lê-os em vez de os
  // mexer dentro do actualizador (M3-C12)
  draftVertices = [],
  zoneRadiusM = DEFAULT_ZONE_RADIUS_M,
  batteryMin,
  // distância VLOS da aeronave: o tecto do lado por omissão
  vlosM = null,
  flightInputs = null,
}) {
  const { params, setParams, options, onImportedMission, importedChange } = areaParams
  const { overshootM } = options.square
  const [ring, setRing] = useState(null) // anel aberto [[lon,lat], ...]
  const [holes, setHoles] = useState([]) // zonas de exclusão (buracos), importadas ou desenhadas
  // as partes de um MultiPolygon, para usar como células; de um projecto aberto, só quantas
  // ficaram de fora ({leftOut})
  const [importParts, setImportParts] = useState(null)
  const [areaOrigin, setAreaOrigin] = useState(null) // 'draw' | 'anchor' | null
  const [anchor, setAnchor] = useState(() => ({ ...DEFAULT_ANCHOR }))
  const [gridCells, setGridCells] = useState(null) // anéis das células da grelha
  const [split, setSplit] = useState(
    /** @returns {typeof DEFAULT_SPLIT &
     *   {fixedFlights?: import('../mission/fixedFlights.js').FixedFlights, keptCells?: boolean}} */ () => ({
      ...DEFAULT_SPLIT,
    }),
  )
  // Células desactivadas do mosaico, na disposição em que o operador as
  // escolheu (src/mission/splitChoices.js). Refeito o mosaico, passam dela
  // para as células novas por sobreposição.
  /**
   * @typedef {import('../mission/splitChoices.js').ChoiceLayout & {disabled: Set<number>,
   *   gap?: import('../mission/splitChoices.js').OffGap|null, seen?: string|null,
   *   confirm?: boolean}} TileSel
   */
  const [tileSel, setTileSel] = useState(
    /** @returns {TileSel} */ () => ({
      ...NO_LAYOUT,
      disabled: new Set(),
      // o aviso do que não passou inteiro (#193): o que ficou de uma área
      // substituída, e o mosaico em que foi dispensado
      gap: null,
      seen: null,
      // vieram de um projecto que não dizia a que mosaico se referem
      confirm: false,
    }),
  )
  const [importState, setImportState] = useState(null) // {ring, filename} à espera de CRS
  const [importError, setImportError] = useState(null)
  // a última edição no mapa, para se anunciar (useMapStatus)
  const [lastEdit, setLastEdit] = useState(
    /** @type {import('./useMapStatus.js').MapEdit|null} */ (null),
  )
  const onEdit = useCallback((kind) => setLastEdit({ kind }), [])
  // o que se diz da importação (ex.: MultiPolygon com partes ignoradas)
  const [importWarning, setImportWarning] = useState(
    /** @type {Array<{key: string, vars: Record<string, any>}>|null} */ (null),
  )
  const [fitKey, setFitKey] = useState(0) // sinal para enquadrar o mapa na área
  // a última configuração aplicada de uma vez (um modelo de missão, #163):
  // `top` enquanto for o passo que o Ctrl+Z desfaz a seguir
  const [settingsStep, setSettingsStep] = useState(
    /** @type {{token: object, top: boolean}|null} */ (null),
  )

  // Histórico de edição unificado (Ctrl+Z): geometria da área, selecção de
  // células e, por `history`, as bases e as atribuições manuais
  const editHistoryRef = useRef([])
  // os passos desfeitos, para o Ctrl+Y; `redoNext`: há um, e a marca da configuração dele
  const redoRef = useRef(/** @type {any[]} */ ([]))
  const [redoNext, setRedoNext] = useState(/** @type {{token: object|null}|null} */ (null))
  const showRedo = useCallback(() => {
    const last = redoRef.current[redoRef.current.length - 1]
    setRedoNext(last ? { token: last.step.settings ?? null } : null)
  }, [])
  /** Uma alteração nova: o que se desfez já não se refaz. */
  const dropRedo = useCallback(() => {
    if (redoRef.current.length === 0) return
    redoRef.current = []
    setRedoNext(null)
  }, [])
  const ringSnapshotRef = useRef(null)
  const holesSnapshotRef = useRef([])
  const cellsSnapshotRef = useRef(null)
  const anchorSnapshotRef = useRef(anchor)
  const tileSelSnapshotRef = useRef(tileSel)
  // as marcas «não sobrevoar», a origem da área e as partes por usar: tudo o
  // que uma importação ou um desenho novo apagam (#153)
  const originSnapshotRef = useRef(
    /** @type {{noFlyZones: number[], outsideZones: number[][][],
     *   zoneNumbers: import('../mission/zoneNumbers.js').ZoneNumbers|null,
     *   cutZones: import('../mission/cutZones.js').CutZone[],
     *   fixedFlights?: import('../mission/fixedFlights.js').FixedFlights, areaOrigin: string|null,
     *   keptMode?: string|null, importParts: any[]|null}} */ ({
      noFlyZones: [],
      outsideZones: [],
      zoneNumbers: null,
      cutZones: [],
      areaOrigin: null,
      importParts: null,
    }),
  )
  // o ponto do voo de calibração entra no Ctrl+Z com a área (#145)
  const calSnapshotRef = useRef(/** @type {Record<string, any>|null} */ (null))
  useEffect(() => {
    calSnapshotRef.current = params ? pickCalibration(params) : null
  }, [params])
  /** Uma área nova não herda o ponto de calibração da anterior (#139). */
  const dropCalibration = useCallback(() => {
    setParams?.((p) => (p.magCalPlaced ? { ...p, magCalPlaced: false } : p))
  }, [setParams])
  const historyRef = useRef(history)
  useEffect(() => {
    historyRef.current = history
  }, [history])

  /* ------- Modo âncora → retângulo perfeito ou grelha de células ------- */
  // O anel é estado com várias origens — desenho no mapa, importação de
  // ficheiro, âncora. Derivá-lo do render exigiria uma só fonte de verdade
  // para a área, o que é uma reestruturação do componente e não um acerto
  // local; fica registado em vez de forçado.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const area = anchorArea(anchor)
    if (area) {
      setRing(area.ring)
      setHoles([])
      setGridCells(area.cells)
      setAreaOrigin('anchor')
    }
  }, [anchor])
  /* eslint-enable react-hooks/set-state-in-effect */

  const { lineSurvey } = options
  const splitUsed = useMemo(
    () => plannedSplit(split, { lineSurvey, gridCells }),
    [split, lineSurvey, gridCells],
  )
  // o maior plano que o operador mandou calcular, sabendo quanto demora (planSize.js)
  const [denseUpTo, setDenseUpTo] = useState(
    /** @type {import('../mission/planSize.js').PlanSize|null} */ (null),
  )
  // validação, zonas a não sobrevoar, mosaico e células desactivadas de agora
  // (src/hooks/areaGeometry/useAreaCells.js)
  const {
    validation,
    noFly,
    planRing,
    planHoles,
    ringBbox,
    tileOrientation,
    maxSideM,
    flightRadiusM,
    batteryRects,
    tilesResult,
    autoSlack,
    mosaicCells,
    tiles,
    tilesError,
    tileSide,
    sideCut,
    sideShort,
    blockSizes,
    blockLengthM,
    mosaicKey,
    mosaicCellRefs,
    disabledGap,
    disabledTiles,
    dense,
  } = useAreaCells({
    denseUpTo,
    ring,
    holes,
    gridCells,
    split: splitUsed,
    tileSel,
    options,
    batteryMin,
    vlosM,
    zoneRadiusM,
    flightInputs,
  })

  // as zonas que não são buracos da área; uma área nova não as leva (só «Limpar»):
  // uma casa entre a base e o bloco continua lá com outro contorno (#279)
  const outsideZones = split.outsideZones ?? NO_ZONES

  // espelhos do estado atual, para os snapshots do histórico
  // Os instantaneos vivem em refs actualizados por efeito: pushHistory e
  // chamado ANTES do setState da edicao, pelo que apanha o estado anterior
  // sem ter de o receber por argumento, e mantem-se estavel (sem deps).
  useEffect(() => {
    ringSnapshotRef.current = ring
  }, [ring])
  useEffect(() => {
    holesSnapshotRef.current = holes
  }, [holes])
  useEffect(() => {
    cellsSnapshotRef.current = gridCells
  }, [gridCells])
  useEffect(() => {
    anchorSnapshotRef.current = anchor
  }, [anchor])
  useEffect(() => {
    tileSelSnapshotRef.current = tileSel
  }, [tileSel])
  useEffect(() => {
    originSnapshotRef.current = {
      noFlyZones: split.noFlyZones ?? [],
      outsideZones,
      zoneNumbers: split.zoneNumbers ?? null,
      cutZones: split.cutZones ?? [],
      fixedFlights: split.fixedFlights,
      keptMode: split.keptCells ? split.mode : null,
      areaOrigin,
      importParts,
    }
  }, [
    split.noFlyZones,
    outsideZones,
    split.zoneNumbers,
    split.cutZones,
    split.fixedFlights,
    split.keptCells,
    split.mode,
    areaOrigin,
    importParts,
  ])

  // o que o Ctrl+Z ou o Ctrl+Y acabou de mudar, para se dizer por cima do mapa
  const [undoNote, setUndoNote] = useState(
    /** @type {{undone: boolean, code: string, vars?: Record<string, any>}|null} */ (null),
  )
  const dismissUndoNote = useCallback(() => setUndoNote(null), [])

  const pushHistory = useCallback(
    (coalesce = null, imported = null, dropsKept = false) => {
      guard.endRun(coalesce)
      setUndoNote(null)
      dropRedo()
      pushStep({
        coalesce,
        imported,
        dropsKept,
        editHistoryRef,
        ringSnapshotRef,
        holesSnapshotRef,
        cellsSnapshotRef,
        anchorSnapshotRef,
        tileSelSnapshotRef,
        calSnapshotRef,
        originSnapshotRef,
        historyRef,
        setSettingsStep,
      })
    },
    [guard, dropRedo],
  )
  /** Fecha uma sequência: a alteração seguinte com a mesma chave é outro passo. */
  const closeStep = useCallback(() => {
    guard.endRun()
    closeTop(editHistoryRef.current)
  }, [guard])

  /** Uma medida da âncora; com a área já posta, um passo do Ctrl+Z por campo (#280). */
  const setPlacedParam = useCallback(
    (key, value) => {
      const change = (a) => anchorWith(a, key, value)
      if (!anchor.center) {
        setAnchor(change)
        return
      }
      const run = `forma:${key}`
      const go = () => {
        pushHistory(run)
        const stack = editHistoryRef.current
        // a âncora inteira, e não só o centro
        stack[stack.length - 1].newArea ??= anchorSnapshotRef.current
        setAnchor(change)
      }
      guard.ask({ anchor: change(anchor) }, go, { run })
    },
    [anchor, guard, pushHistory],
  )

  const setSplitParam = useCallback(
    (key, value) => {
      // marcar uma zona é um passo do histórico, para as marcas voltarem
      // sempre com os buracos a que se referem (#153)
      if (key === 'noFlyZones') pushHistory()
      const patch = typeof key === 'string' ? { [key]: value } : key
      setSplit((s) => ({ ...s, ...splitPatch(s, patch) }))
    },
    [pushHistory],
  )

  /** Os campos da divisão tal como vêm, sem pergunta nem histórico (useGuardedSettings). */
  const setSplitFields = setSplit

  /**
   * Parâmetros mudados com voos feitos a perderem-se: um passo do Ctrl+Z. `undo` repõe-nos
   * e devolve o que os refaz; numa sequência (`run`), o passo é um só; `what`: o que se
   * mudou, para o Ctrl+Z o dizer.
   */
  const pushSettings = useCallback(
    (undo, run = null, what = null) => {
      pushHistory(run)
      const top = editHistoryRef.current[editHistoryRef.current.length - 1]
      top.what = what
      const earlier = top.undoMission
      top.undoMission = earlier
        ? () => {
            const redo = undo()
            const redoEarlier = earlier()
            return () => {
              redoEarlier?.()
              redo?.()
            }
          }
        : undo
    },
    [pushHistory],
  )

  const applySettings = useCallback(
    (patch, undoRest, what = null) =>
      applySettingsStep({
        patch,
        undoRest,
        what,
        pushHistory,
        editHistoryRef,
        split,
        setSplit,
        setSettingsStep,
      }),
    [pushHistory, split],
  )

  /** Os voos feitos deixam de estar fixos, e a área divide-se inteira: um passo do Ctrl+Z. */
  const divideAgain = useCallback(
    () =>
      guard.ask(
        { split: { fixedFlights: null } },
        () => applySettings({ fixedFlights: undefined }, () => {}, { code: 'redivide' }),
        { what: 'redivide' },
      ),
    [guard, applySettings],
  )

  /** O magnetómetro deixa as células de antes (`keptCells`), e divide-se como agora. */
  const linkFlights = useCallback(
    () =>
      guard.ask(
        { split: { keptCells: undefined } },
        () => applySettings({ keptCells: undefined }, () => {}, { code: 'redivide' }),
        { what: 'redivide' },
      ),
    [guard, applySettings],
  )

  /** O mesmo só com o que os voos `fixed` não levam: os que perderam a marca voltam a chão. */
  const divideRest = useCallback(
    (/** @type {import('../mission/fixedFlights.js').FixedFlights} */ fixed) =>
      guard.ask(
        { split: { fixedFlights: fixed } },
        () => applySettings({ fixedFlights: fixed }, () => {}, { code: 'redivide' }),
        { what: 'redivide' },
      ),
    [guard, applySettings],
  )

  /** Uma divisão escolhida de uma vez, com a pergunta antes: sempre um passo do Ctrl+Z. */
  const chooseSplit = useCallback(
    (patch) =>
      guard.ask({ split: patch }, () => applySettings(patch, () => {}, { code: 'split' }), {
        what: 'split',
      }),
    [guard, applySettings],
  )

  const restorers = useMemo(
    () => ({
      editHistoryRef,
      redoRef,
      setSettingsStep,
      setMode,
      setAnchor,
      setRing,
      setHoles,
      setGridCells,
      setAreaOrigin,
      setImportParts,
      setSplit,
      setTileSel,
      setParams,
      historyRef,
    }),
    [setMode, setParams],
  )
  /** Desfaz um passo, e diz o que desfez: pode não ser a última coisa em que se mexeu. */
  const stepBack = useCallback(() => {
    guard.endRun()
    const capture = () => ({
      ring: ringSnapshotRef.current,
      holes: holesSnapshotRef.current,
      gridCells: cellsSnapshotRef.current,
      anchor: anchorSnapshotRef.current,
      tileSel: tileSelSnapshotRef.current,
      cal: calSnapshotRef.current,
      ...originSnapshotRef.current,
      extra: historyRef.current?.capture ? historyRef.current.capture() : null,
    })
    const what = undoStep({ ...restorers, capture })
    setUndoNote(what && { undone: true, ...what })
    showRedo()
  }, [restorers, guard, showRedo])
  const stepForward = useCallback(() => {
    guard.endRun()
    const what = redoStep(restorers)
    if (what) setUndoNote({ undone: false, ...what })
    showRedo()
  }, [restorers, guard, showRedo])
  /**
   * O Ctrl+Z. Se com ele algum voo feito deixa de contar, pergunta-se (useFlownGuard), e com
   * «Cancelar» o passo volta ao histórico. O projecto inteiro reposto («Repor tudo», «Abrir
   * projecto») é outra missão: não se conta contra esta.
   */
  const undoEdit = useCallback(() => {
    const top = editHistoryRef.current[editHistoryRef.current.length - 1]
    if (!top || top.undoAll) stepBack()
    else
      guard.watch(
        stepBack,
        () => {
          stepForward()
          setUndoNote(null)
        },
        'undo',
      )
  }, [guard, stepBack, stepForward])
  /** Refaz o que o Ctrl+Z desfez (Ctrl+Y ou Ctrl+Shift+Z), enquanto não se mudar nada. */
  const redoEdit = useCallback(() => {
    if (redoRef.current.length === 0) return
    guard.watch(
      stepForward,
      () => {
        stepBack()
        setUndoNote(null)
      },
      'redo',
    )
  }, [guard, stepBack, stepForward])

  // A selecção fica guardada no mosaico em que foi feita (#192): refeito o
  // mosaico, só muda o que se calcula dela (disabledTiles, acima). A área
  // editada leva-a consigo, e substituída por outra deita-a fora.
  useEffect(() => {
    if (tileSel.disabled.size === 0) return
    if (!validation.valid) return
    const next = followArea(tileSel, ring)
    if (next !== tileSel)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTileSel(
        next ?? {
          ...NO_LAYOUT,
          key: mosaicKey || null,
          disabled: new Set(),
          gap: disabledGap,
          seen: null,
        },
      )
  }, [mosaicKey, tileSel, ring, validation.valid, disabledGap])
  // o aviso do que não passou inteiro, dispensado neste mosaico
  const dismissDisabledGap = useCallback(
    () => setTileSel((s) => ({ ...s, gap: null, missing: 0, seen: mosaicKey })),
    [mosaicKey],
  )

  const toggleTile = useCallback(
    (index) => {
      if (!mosaicKey) return
      const disabled = new Set(disabledTiles)
      if (disabled.has(index)) disabled.delete(index)
      else disabled.add(index)
      const next = { key: mosaicKey, cells: mosaicCellRefs, ring, disabled, gap: null, seen: null }
      const go = () => {
        pushHistory()
        // as outras continuam por confirmar
        setTileSel((s) => ({ ...next, confirm: s.confirm && s.disabled.size > 0 }))
      }
      guard.ask({ tileSel: next }, go, { what: 'cells' })
    },
    [guard, pushHistory, mosaicKey, mosaicCellRefs, ring, disabledTiles],
  )

  const restoreAllTiles = useCallback(() => {
    const next = {
      key: mosaicKey || null,
      cells: mosaicCellRefs,
      ring,
      disabled: new Set(),
      gap: null,
      seen: null,
    }
    const go = () => {
      pushHistory()
      setTileSel(next)
    }
    guard.ask({ tileSel: next }, go, { what: 'cells' })
  }, [guard, pushHistory, mosaicKey, mosaicCellRefs, ring])

  // Ctrl+Z desfaz a última edição (vértices, área ou células) e Ctrl+Y refá-la; durante um
  // desenho anula antes o último ponto do rascunho (o teclado do desenho)
  const drawing = draftShapeOf(mode) != null
  useEffect(() => followTyping(), [])

  const { active, activeCells, cellsError } = useActiveCells({
    gridCells,
    mosaicCells,
    tilesResult,
    disabledTiles,
  })

  // Direção de referência: orientação do bloco (âncora) ou aresta mais longa
  const refAzimuth = useMemo(() => {
    if (!ring) return null
    if (areaOrigin === 'anchor') return ((anchor.orientation % 180) + 180) % 180
    return longestEdgeBearing(ring)
  }, [ring, areaOrigin, anchor.orientation])

  // Uma edição à mão solta a âncora (M3-C2): com o centro ainda posto, o
  // efeito acima regenerava o rectângulo ao recarregar, ao mover a área ou
  // ao abrir o projecto, e o vértice que o operador tinha acertado perdia-se
  // em silêncio — e era o rectângulo puro que voava
  const releaseAnchor = useCallback(() => {
    setAnchor((a) => (a.center ? { ...a, center: null } : a))
    setAreaOrigin('draw')
  }, [])

  // as zonas desenhadas no mapa, e os vértices da área e das zonas (#274)
  const setMarks = useCallback(
    // sem os números, é a área que sai com os buracos dela: os das de fora ficam
    (noFlyZones, outside = null, numbers = undefined, cutZones = []) => {
      const inside = holesSnapshotRef.current.length
      setSplit((s) => ({
        ...s,
        noFlyZones,
        cutZones,
        ...(outside ? { outsideZones: outside } : {}),
        zoneNumbers:
          numbers === undefined
            ? savedNumbers(freshNumbers(numbersIn(s, inside), !outside))
            : numbers,
      }))
    },
    [],
  )
  const zones = useZones({
    ring,
    holes,
    outside: outsideZones,
    gridCells,
    marks: split.noFlyZones,
    zoneNumbers: split.zoneNumbers,
    cutZones: split.cutZones,
    areaValid: validation.valid,
    areaOrigin,
    mode,
    setMode,
    draftVertices,
    setDraftVertices,
    setRing,
    setHoles,
    setMarks,
    pushHistory,
    closeStep,
    releaseAnchor,
    guard,
    onEdit,
  })
  const { drawingZone, zoneTool, setZoneTool, zoneClick, finishZone, drawArea, zoneImport } = zones
  const { refuseSmall } = zones
  const { putBack } = zones
  const { cancel: cancelZoneImport } = zoneImport

  /* --------------------------- Desenho -------------------------------- */
  const redraw = useRedraw({
    mode,
    anchor,
    drawingZone,
    guard,
    pushHistory,
    closeStep,
    dropCalibration,
    setMarks,
    setImportParts,
    onEdit,
  })
  const { form, placing, setForm, redrawing, replaceArea: putDrawn, doneKey } = redraw
  /** Uma medida da forma: da que ainda se vai pôr, ou da que está no mapa. */
  const setAnchorParam = useCallback(
    (key, value) => {
      if (placing) setForm((a) => anchorWith(a, key, value))
      else setPlacedParam(key, value)
    },
    [placing, setForm, setPlacedParam],
  )
  /** Começa outro desenho da área, no modo `tool`; a que está no mapa fica até ele acabar. */
  const redrawArea = useCallback(
    (/** @type {string} */ tool) => {
      drawArea()
      cancelZoneImport()
      setMode(tool)
      setDraftVertices([])
    },
    [setMode, setDraftVertices, drawArea, cancelZoneImport],
  )
  /** «Polígono»; outra vez, com o desenho a meio, larga-o (como o Esc). */
  const startDraw = useCallback(() => {
    if (mode === 'draw' && !drawingZone) setMode('idle')
    else redrawArea('draw')
  }, [mode, drawingZone, setMode, redrawArea])

  const placeAnchor = useCallback(
    (shape = 'rect') => {
      redrawArea('anchor')
      setForm({
        ...anchor,
        center: null,
        shape,
        width: shape === 'square' ? anchor.length : anchor.width,
      })
    },
    [redrawArea, setForm, anchor],
  )
  /** «Quadrado»; outra vez, larga a ferramenta: a área que já se pôs fica. */
  const startAnchor = useCallback(
    (shape = 'rect') => {
      if (mode === 'anchor' && form.shape === shape) setMode('idle')
      else placeAnchor(shape)
    },
    [mode, form.shape, setMode, placeAnchor],
  )

  // com uma forma por pôr, o Ctrl+Z larga a ferramenta, e a edição de antes fica
  const dropTool = useMemo(() => (placing ? () => setMode('idle') : null), [placing, setMode])
  useEffect(
    () => listenUndoKey({ drawing, dropTool, editHistoryRef, undoEdit, redoEdit }),
    [undoEdit, redoEdit, drawing, dropTool],
  )

  const rect = useRect({
    mode,
    anchor,
    anchorShape: form.shape,
    draftVertices,
    redrawArea,
    placeAnchor,
    putDrawn,
    setMode,
    setDraftVertices,
    setAnchor,
  })

  const eraseAll = useCallback(() => {
    pushHistory(null, null, true)
    dropCalibration()
    cancelZoneImport()
    setMode('idle')
    setDraftVertices([])
    setRing(null)
    setHoles([])
    setMarks([], []) // as marcas saem com as zonas: passavam para as da área seguinte
    setSplit(({ keptCells: _, ...s }) => s) // os quadrados de antes eram dos voos desta
    setImportParts(null)
    setAreaOrigin(null)
    setGridCells(null)
    setAnchor((a) => ({ ...a, center: null }))
  }, [pushHistory, setMode, setDraftVertices, dropCalibration, setMarks, cancelZoneImport])
  const clearAll = useCallback(() => guard.ask({ ring: null }, eraseAll), [guard, eraseAll])

  const finishArea = useCallback(() => {
    const { ok, clean } = finishDraft(draftVertices, 3)
    if (!ok) return
    if (validateRing(clean).small) {
      // o desenho fica, para se acertar
      setDraftVertices(clean)
      refuseSmall(clean)
      return
    }
    putDrawn(
      { ring: clean, holes: [], gridCells: null },
      () => {
        setAnchor((a) => (a.center ? { ...a, center: null } : a))
        setRing(clean)
        setHoles([])
        setGridCells(null)
        setAreaOrigin('draw')
        setMode('idle')
        setDraftVertices([])
      },
      // o desenho fica por acabar, sem o vértice a mais do duplo clique
      () => setDraftVertices(clean),
    )
  }, [draftVertices, putDrawn, setMode, setDraftVertices, refuseSmall])

  /** Concluir o desenho em curso: o da área ou o de uma zona. */
  const handleFinishDraw = () => {
    if (!drawingZone) finishArea()
    // o duplo clique no centro de um círculo não o conclui: falta o raio
    else if (zoneTool.shape !== 'circle') finishZone()
  }

  /** Clique no mapa nos modos da área; devolve true se o consumiu. */
  const handleAreaClick = useCallback(
    (lonlat) => {
      if (drawingZone) {
        zoneClick(lonlat)
        return true
      }
      if (mode === 'draw' || mode === 'rect') {
        setDraftVertices((d) => [...d, lonlat])
        return true
      }
      if (mode === 'anchor') {
        const next = { ...form, center: lonlat }
        if (placing)
          putDrawn({ anchor: next }, () => {
            setAnchor(next)
            setForm(null)
          })
        // posta, outro clique muda-lhe o centro: um passo do Ctrl+Z
        else
          guard.ask({ anchor: next }, () => {
            pushHistory()
            setAnchor(next)
          })
        return true
      }
      return false
    },
    [
      mode,
      pushHistory,
      setDraftVertices,
      drawingZone,
      zoneClick,
      form,
      placing,
      setForm,
      putDrawn,
      guard,
    ],
  )

  /**
   * Mover e rodar a ÁREA INTEIRA — anel, buracos, células e partes por usar —, e
   * alinhar as linhas com um lado dela. A pega existe em qualquer área, e não só na
   * que vem da âncora. As células desactivadas e as atribuições manuais mantêm-se:
   * uma área deslocada inteira é a mesma área (cellCarryOver.js), e as células
   * antigas acompanham o deslocamento antes da comparação.
   */
  const moveCuts = useCallback(
    (move) =>
      setSplit((s) =>
        s.cutZones?.length
          ? {
              ...s,
              cutZones: s.cutZones.map((c) => ({ ...c, ring: c.ring?.map(move) ?? null })),
            }
          : s,
      ),
    [],
  )
  const { handleAreaMove, nudgeArea, rotateArea, turnArea } = useAreaTransform({
    ring,
    holes,
    gridCells,
    importParts,
    anchor,
    setRing,
    setHoles,
    setGridCells,
    setImportParts,
    setAnchor,
    moveCuts,
    pushHistory,
    editHistoryRef,
    guard,
    putBack,
    onEdit,
  })
  const sideAlign = useSideAlign({
    ring,
    selectedVertex: zones.selectedVertex,
    selectVertex: zones.selectVertex,
    angle: params?.angle,
    setParams,
    pushHistory,
    editHistoryRef,
    guard,
  })

  /* ------------------------ Importação de áreas ----------------------- */
  // a área de um ficheiro toma o lugar da que lá está; `then`: o que se segue, se a
  // importação se fizer
  const replaceArea = useCallback(
    (clean, cleanHoles, parts, then, drop) => {
      pushHistory(null, 'area', true)
      dropCalibration()
      cancelZoneImport()
      setMode('idle')
      setDraftVertices([])
      setGridCells(null)
      setAnchor((a) => ({ ...a, center: null }))
      setRing(clean)
      setHoles(cleanHoles)
      // as zonas a não sobrevoar eram as da área anterior
      // e as do ficheiro levam os números seguintes
      const was = holesSnapshotRef.current.length
      importCheck.dropBases(drop.bases)
      setSplit(({ keptCells: _, ...s }) => {
        // e as de fora que ficavam longe de mais, se foi o que se respondeu
        const kept = (s.outsideZones ?? NO_ZONES).filter((_, i) => !drop.zones.includes(i))
        const numbers = [...drop.zones]
          .sort((a, b) => b - a)
          .reduce((n, i) => dropNumber(n, was + i), numbersIn(s, was))
        return {
          ...s,
          noFlyZones: [],
          cutZones: [],
          ...(drop.zones.length ? { outsideZones: kept } : {}),
          zoneNumbers: savedNumbers(addNumbers(freshNumbers(numbers), cleanHoles.length)),
        }
      })
      // partes a mais ficam guardadas para o operador as usar como células
      setImportParts(parts && parts.length > 1 ? parts : null)
      setAreaOrigin('draw')
      setImportState(null)
      setImportError(null)
      setFitKey((k) => k + 1)
      then?.()
    },
    [pushHistory, setMode, setDraftVertices, dropCalibration, cancelZoneImport, importCheck],
  )
  /**
   * `read`: o anel, os buracos e as partes, em WGS84; `then` recebe o que se simplificou.
   * Pergunta primeiro se o sítio é esse, e só depois pelos voos feitos que se perdem.
   */
  const applyImportedRing = useCallback(
    (read, then = null, more = {}) => {
      const was = {
        ring,
        zones: outsideZones,
        numbers: numbersIn(split, holes.length).outside,
      }
      importCheck.ask(read.ring, was, (swap, drop) => {
        const right = swap ? swapLonLat : (c) => c
        const parts = (read.parts ?? [{ ring: read.ring, holes: [] }]).map((p) => ({
          ring: right(p.ring),
          holes: p.holes.map(right),
        }))
        const { ring: clean, simplified } = simplifyRing(parts[0].ring)
        const cleanHoles = parts[0].holes.map(simplifyRingIfNeeded)
        const change = { ring: clean, holes: cleanHoles, gridCells: null, noFlyZones: [] }
        guard.ask({ ...change, ...importCheck.withoutBases(drop.bases), ...more }, () =>
          replaceArea(clean, cleanHoles, parts, () => then?.(simplified), drop),
        )
      })
    },
    [guard, replaceArea, importCheck, ring, outsideZones, split, holes],
  )

  /** Todas as partes do ficheiro importado como células (a maior é o contorno). */
  const useAllImportedParts = useCallback(() => {
    if (!Array.isArray(importParts)) return
    const cells = importParts.map((p) => simplifyRingIfNeeded(p.ring))
    // os buracos da primeira parte já cá estão; os das outras juntam-se-lhes
    // (as linhas passavam-lhes por cima, #153)
    const more = importParts.slice(1).flatMap((p) => (p.holes ?? []).map(simplifyRingIfNeeded))
    guard.ask({ gridCells: cells, holes: [...holes, ...more] }, () => {
      pushHistory(null, 'parts')
      setGridCells(cells)
      if (more.length) {
        setHoles((h) => [...h, ...more])
        setSplit((s) => ({
          ...s,
          zoneNumbers: savedNumbers(addNumbers(numbersIn(s, holes.length), more.length)),
        }))
      }
      setImportParts(null)
      setImportWarning(null)
    })
  }, [importParts, holes, pushHistory, guard])

  const handleImportFile = useCallback(
    (file) =>
      importAreaFile({
        file,
        setImportError,
        setImportWarning,
        applyImportedRing,
        onImportedMission,
        importedChange,
        editHistoryRef,
        setImportState,
      }),
    [applyImportedRing, onImportedMission, importedChange],
  )

  const handleImportCrs = useCallback(
    (code) =>
      importWithCrs({
        code,
        importState,
        applyImportedRing,
        setImportWarning,
        setImportError,
        setImportState,
      }),
    [importState, applyImportedRing],
  )

  const cancelImport = useCallback(() => {
    setImportState(null)
    setImportError(null)
    setImportWarning(null)
  }, [])

  const applyProjectGeometry = useCallback(
    (n) => {
      cancelZoneImport()
      dropRedo()
      openProjectGeometry({
        n,
        setMode,
        setDraftVertices,
        editHistoryRef,
        setSettingsStep,
        setImportState,
        setImportError,
        setImportWarning,
        setImportParts,
        setSplit,
        setAnchor,
        setRing,
        setHoles,
        setGridCells,
        setAreaOrigin,
        setTileSel,
      })
    },
    [setMode, setDraftVertices, cancelZoneImport, dropRedo],
  )

  /**
   * A geometria inteira tal como está, com o histórico e o ficheiro por
   * resolver, antes de «Repor tudo» (useProjectReset); restoreGeometry repõe-na.
   */
  const captureGeometry = () => ({
    split,
    anchor,
    ring,
    holes,
    gridCells,
    areaOrigin,
    tileSel,
    importParts,
    importState,
    importError,
    importWarning,
    settingsStep,
    zoneTool,
    stack: editHistoryRef.current,
    redo: redoRef.current,
    form: placing,
  })
  const restoreGeometry = useCallback(
    (g) => {
      setSplit(g.split)
      setAnchor(g.anchor)
      setRing(g.ring)
      setHoles(g.holes)
      setGridCells(g.gridCells)
      setAreaOrigin(g.areaOrigin)
      setTileSel(g.tileSel)
      setImportParts(g.importParts)
      setImportState(g.importState)
      setImportError(g.importError)
      setImportWarning(g.importWarning)
      setSettingsStep(g.settingsStep)
      setZoneTool(g.zoneTool)
      editHistoryRef.current = g.stack
      closeTop(g.stack)
      redoRef.current = g.redo
      setForm(g.form)
      showRedo()
    },
    [setZoneTool, showRedo, setForm],
  )
  /**
   * O histórico recomeça num só passo, que o Ctrl+Z desfaz com `undoAll`
   * (useProjectReset). Devolve a marca do passo (settingsStep).
   */
  const startHistoryWith = useCallback(
    (undoAll) => {
      const token = {}
      dropRedo()
      editHistoryRef.current = [{ settings: token, undoAll }]
      setSettingsStep({ token, top: true })
      return token
    },
    [dropRedo],
  )
  /** O passo de startHistoryWith deixa de se poder desfazer. */
  const forgetUndoAll = useCallback(() => {
    if (!editHistoryRef.current[0]?.undoAll) return
    dropUndoAll(editHistoryRef.current)
    setSettingsStep(null)
  }, [])

  return {
    ring,
    holes,
    planRing,
    planHoles,
    noFly,
    importParts: Array.isArray(importParts) ? importParts : null,
    partsLeftOut: partsLeft(importParts),
    useAllImportedParts,
    areaOrigin,
    anchor,
    // as medidas à vista no cartão: as da forma por pôr, ou as da área
    form,
    placing: Boolean(placing),
    redrawing,
    setAnchorParam,
    gridCells,
    // a divisão escolhida, e a com que se planeia (plannedSplit)
    split,
    splitUsed,
    setSplitParam,
    setSplitFields,
    pushSettings,
    disabledTiles,
    disabledGap,
    dismissDisabledGap,
    // a escolha das células com a disposição a que se refere (comparar divisões, #177)
    tileSel,
    validation,
    ringBbox,
    tiles,
    tilesError,
    tileSide,
    sideCut,
    sideShort,
    blockSizes,
    batteryRects,
    // a folga por voo que a divisão aplicou sozinha (#228); não se grava
    autoSlack,
    blockLengthM,
    maxStripM: longestStripFor(vlosM, { zoneRadiusM, overshootM }),
    flightRadiusM,
    maxSideM,
    tileOrientation,
    active,
    activeCells,
    // sem plano enquanto não se confirma um que demora (denseHold)
    cellsError: dense ?? cellsError,
    dense,
    denseUpTo,
    acceptDense: setDenseUpTo,
    refAzimuth,
    undoEdit,
    redoEdit,
    undoNote,
    dismissUndoNote,
    redoNext,
    applySettings,
    chooseSplit,
    divideAgain,
    linkFlights,
    divideRest,
    settingsStep,
    pushHistory,
    toggleTile,
    restoreAllTiles,
    startDraw,
    startAnchor,
    rect,
    clearAll,
    handleFinishDraw,
    handleAreaClick,
    zones,
    // os vértices do contorno: não com a área feita de células
    verticesEditable: !gridCells && splitUsed.mode !== 'tiles' && splitUsed.mode !== 'battery',
    handleAreaMove,
    nudgeArea,
    rotateArea,
    turnArea,
    sideAlign,
    importState,
    importError,
    setImportError,
    importWarning,
    handleImportFile,
    handleImportCrs,
    cancelImport,
    fitKey,
    doneKey,
    lastEdit,
    setFitKey,
    applyProjectGeometry,
    captureGeometry,
    restoreGeometry,
    startHistoryWith,
    forgetUndoAll,
  }
}
