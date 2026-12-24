/**
 * Modo área, parte 1 — a geometria: anel (desenhado, importado ou gerado
 * pela âncora), grelha de células da âncora, mosaico de quadrados (manual
 * ou dimensionado pela bateria), células desactivadas, histórico de edição
 * (Ctrl+Z, também das bases e das atribuições, por `history`) e importação
 * de ficheiros de área. O plano de voo sobre esta
 * geometria fica em useAreaMission, porque depende do terreno, e o terreno
 * (useTerrain) depende do anel daqui — geometria → terreno → plano.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  gridFromAnchor,
  longestEdgeBearing,
  rectangleFromAnchor,
  translateRing,
  validateRing,
} from '../utils/geo.js'
import { buildSquareMosaic, mosaicOrientationForLines } from '../mission/squareMosaic.js'
import {
  blockLayoutKey,
  cellFitsBattery,
  squareSideWithBaseTransit,
} from '../mission/baseLayout.js'
import { legacyDisabledForMosaic } from '../mission/mosaicLegacy.js'
import { batteryMosaic, slackPctOf, usesBatteryBlocks } from '../mission/batteryBlocks.js'
import { blockLengthFor, longestStripFor } from '../mission/magBlocks.js'
import { noFlyMarginM, noFlyPlan } from '../mission/noFly.js'
import { NO_LAYOUT, cellSplitError, disabledFor, followArea } from '../mission/splitChoices.js'
import {
  parseAreaFile,
  reprojectParts,
  simplifyRingIfNeeded,
  CRS_OPTIONS,
} from '../utils/importArea.js'
import { parseWpmlKmz } from '../utils/importWpml.js'
import { DEFAULT_ANCHOR, DEFAULT_SPLIT, maxSideFor } from '../mission/defaults.js'
import { MOSAIC_VERSION } from '../mission/project.js'
import { errorInfo } from '../utils/appError.js'
import { finishDraft } from '../mission/draft.js'

/** Os parâmetros do ponto de calibração que o Ctrl+Z repõe. */
const pickCalibration = (p) => ({
  magCalPlaced: p.magCalPlaced,
  magCalLon: p.magCalLon,
  magCalLat: p.magCalLat,
})

/**
 * @param {object} args
 * @param {object} args.areaParams parâmetros de voo da área (useAreaParams)
 * @param {Record<string, any>} [args.areaParams.params]
 * @param {Function} [args.areaParams.setParams]
 * @param {number} args.areaParams.speed velocidade efectiva (m/s)
 * @param {number} args.areaParams.spacing espaçamento entre linhas (m)
 * @param {number|null} [args.areaParams.interval] intervalo de disparo (m)
 * @param {Function} args.areaParams.onImportedMission reimportação de um WPML: recebe {name, altitude, speed}
 * @param {{capture: () => any, restore: (snapshot: any) => void}} [args.history]
 *   estado de fora do hook que entra no mesmo histórico (as bases, as
 *   atribuições manuais e as linhas do Corredor e da Face): `capture` dá o instantâneo antes de uma
 *   edição, `restore` repõe-no ao desfazer
 * @param {string} args.mode modo de interacção corrente ('draw' | 'anchor' | ...)
 * @param {Function} args.setMode
 * @param {Function} args.setDraftVertices
 * @param {number[][]} [args.draftVertices] os vértices do desenho em curso (concluir lê-os)
 * @param {number} args.lineAngle ângulo das faixas (°), que os quadrados seguem por omissão
 * @param {number} [args.zoneRadiusM] raio da zona de descolagem (trânsito de dimensionamento)
 * @param {number} args.batteryMin tempo útil por voo (min, já com a reserva de aterragem; split.reservePct é 0)
 * @param {number} args.passes número de passagens (1, 2 ou 3 com nadir extra)
 * @param {number} [args.stopEveryM] paragem a cada X m ao longo da faixa (0 = só nos cantos)
 * @param {number|null} [args.tieEveryM] linhas de controlo a cada X m (magnetómetro)
 * @param {number|null} [args.bufferM] margem em metros (magnetómetro)
 * @param {number|null} [args.lineChangeS] tempo medido por mudança de linha (s)
 * @param {number} [args.fixedS] tempo fixo de cada voo, descolagem e aterragem (s)
 * @param {number|null} [args.vlosM] distância VLOS da aeronave: o tecto do lado por omissão
 * @param {number} [args.overshootM] prolongamento das faixas (o lado por bateria conta-o)
 * @param {boolean} [args.tieLine] fiada de amarração (idem)
 * @param {number} [args.bufferPct] margem em % do lado do bloco (idem; cellBuffersM)
 * @param {boolean} [args.lineSurvey] sensor voado por linhas (magnetómetro)
 * @param {Function} args.t tradução
 */
export function useAreaGeometry({
  areaParams,
  history = null,
  mode,
  setMode,
  setDraftVertices,
  // os vértices do desenho em curso (App): concluir lê-os em vez de os
  // mexer dentro do actualizador (M3-C12)
  draftVertices = [],
  lineAngle = 0,
  zoneRadiusM = 100,
  batteryMin,
  passes,
  stopEveryM = 0,
  // o que cada célula voa além do quadrado: o lado por bateria conta-o
  overshootM = 0,
  tieLine = false,
  bufferPct = 0,
  // magnetómetro: linhas de controlo, margem em metros e modelo de tempo
  // medido (mudança de linha e tempo fixo por voo)
  tieEveryM = null,
  bufferM = null,
  lineChangeS = null,
  fixedS = 0,
  // distância VLOS da aeronave: o tecto do lado por omissão
  vlosM = null,
  // levantamento por linhas (magnetómetro): os blocos por bateria são quadrados
  lineSurvey = false,
  t,
}) {
  const { params, setParams, speed, spacing, interval = null, onImportedMission } = areaParams
  const [ring, setRing] = useState(null) // anel aberto [[lon,lat], ...]
  const [holes, setHoles] = useState([]) // anéis interiores importados (buracos), não editáveis
  const [importParts, setImportParts] = useState(null) // partes a mais de um MultiPolygon, para usar como células
  const [areaOrigin, setAreaOrigin] = useState(null) // 'draw' | 'anchor' | null
  const [anchor, setAnchor] = useState(() => ({ ...DEFAULT_ANCHOR }))
  const [gridCells, setGridCells] = useState(null) // anéis das células da grelha
  const [split, setSplit] = useState(() => ({ ...DEFAULT_SPLIT }))
  // Células desactivadas do mosaico, na disposição em que o operador as
  // escolheu (src/mission/splitChoices.js). Refeito o mosaico, passam dela
  // para as células novas por sobreposição.
  const [tileSel, setTileSel] = useState(() => ({
    key: /** @type {string|null} */ (null),
    cells: /** @type {Array<{id: number, ring: number[][]}>|null} */ (null),
    ring: /** @type {number[][]|null} */ (null),
    disabled: new Set(),
    // o aviso do que não passou inteiro (#193): o que ficou de uma área
    // substituída, e o mosaico em que foi dispensado
    gap: /** @type {import('../mission/splitChoices.js').OffGap|null} */ (null),
    seen: /** @type {string|null} */ (null),
  }))
  const [importState, setImportState] = useState(null) // {ring, filename} à espera de CRS
  const [importError, setImportError] = useState(null)
  // aviso brando da importação (ex.: MultiPolygon com partes ignoradas)
  const [importWarning, setImportWarning] = useState(null)
  const [fitKey, setFitKey] = useState(0) // sinal para enquadrar o mapa na área
  // projecto anterior ao mosaico novo com células desactivadas: traduzidas
  // quando o mosaico novo estiver calculado (mosaicLegacy.js)
  const [pendingLegacy, setPendingLegacy] = useState(null)
  // a última configuração aplicada de uma vez (um modelo de missão, #163):
  // `top` enquanto for o passo que o Ctrl+Z desfaz a seguir
  const [settingsStep, setSettingsStep] = useState(
    /** @type {{token: object, top: boolean}|null} */ (null),
  )

  // Histórico de edição unificado (Ctrl+Z): geometria da área, selecção de
  // células e, por `history`, as bases e as atribuições manuais
  const editHistoryRef = useRef([])
  const ringSnapshotRef = useRef(null)
  const holesSnapshotRef = useRef([])
  const cellsSnapshotRef = useRef(null)
  const anchorSnapshotRef = useRef(anchor)
  const tileSelSnapshotRef = useRef(tileSel)
  // as marcas «não sobrevoar», a origem da área e as partes por usar: tudo o
  // que uma importação ou um desenho novo apagam (#153)
  const originSnapshotRef = useRef(
    /** @type {{noFlyZones: number[], areaOrigin: string|null, importParts: any[]|null}} */ ({
      noFlyZones: [],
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

  const setAnchorParam = useCallback((key, value) => {
    setAnchor((a) => {
      // no modo quadrado, o lado único controla comprimento e largura
      if (a.shape === 'square' && (key === 'length' || key === 'width')) {
        return { ...a, length: value, width: value }
      }
      return { ...a, [key]: value }
    })
  }, [])

  /* ------- Modo âncora → retângulo perfeito ou grelha de células ------- */
  // O anel é estado com várias origens — desenho no mapa, importação de
  // ficheiro, âncora. Derivá-lo do render exigiria uma só fonte de verdade
  // para a área, o que é uma reestruturação do componente e não um acerto
  // local; fica registado em vez de forçado.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (anchor.center && anchor.length > 0 && anchor.width > 0) {
      const cols = Math.max(1, Math.round(anchor.cols))
      const rows = Math.max(1, Math.round(anchor.rows))
      if (cols * rows > 1) {
        const grid = gridFromAnchor(
          anchor.center,
          anchor.length,
          anchor.width,
          anchor.orientation,
          cols,
          rows,
        )
        setRing(grid.outline)
        setHoles([])
        setGridCells(grid.cells)
      } else {
        setRing(rectangleFromAnchor(anchor.center, anchor.length, anchor.width, anchor.orientation))
        setHoles([])
        setGridCells(null)
      }
      setAreaOrigin('anchor')
    }
  }, [anchor])
  /* eslint-enable react-hooks/set-state-in-effect */

  const validation = useMemo(
    () => (ring ? validateRing(ring, holes) : { valid: false, kinks: [] }),
    [ring, holes],
  )

  // Zonas a não sobrevoar (#86): o plano e o mosaico fazem-se sobre a área
  // a que se tirou cada uma, alargada da margem e do prolongamento das
  // linhas (noFlyStripM); o mapa, os GCP e a validação continuam na área desenhada
  const noFlyZoneList = split.noFlyZones
  const noFlyMargin = noFlyMarginM(split)
  const noFly = useMemo(
    () =>
      noFlyPlan(ring, holes, { noFlyZones: noFlyZoneList, noFlyMarginM: noFlyMargin }, overshootM),
    [ring, holes, noFlyZoneList, noFlyMargin, overshootM],
  )
  const planRing = noFly ? noFly.ring : ring
  const planHoles = noFly ? noFly.holes : holes

  const ringBbox = useMemo(() => {
    if (!ring) return null
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
    ring.forEach(([x, y]) => {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    })
    return [minX, minY, maxX, maxY]
  }, [ring])

  // Orientação dos quadrados: arestas paralelas às faixas (o ângulo das
  // linhas que o plano usa, também o "óptimo"), ou a manual do mosaico
  const tileOrientation =
    split.tileOrientationAuto === false
      ? split.tileOrientation
      : mosaicOrientationForLines(lineAngle)

  // Mosaico de quadrados (buildSquareMosaic): manual ('tiles') ou com o lado
  // dimensionado pela bateria ('battery'). Células recortadas pela área, com
  // procura do deslocamento da grelha e fusão das tiras; o lado por bateria
  // conta o trânsito de uma base num canto do bloco (squareSideWithBaseTransit)
  // e não depende de onde estão as bases: mover uma base não refaz o mosaico.
  const maxSideM = maxSideFor(split, vlosM)
  // o que o plano de cada bloco usa além do contorno (useAreaMission): os
  // blocos rectangulares medem com ele o tempo verdadeiro de cada voo (#174)
  const crosshatch = Boolean(params?.crosshatch)
  const includeNadir = crosshatch && Boolean(params?.includeNadir)
  const coreMarks = Boolean(params?.pcCoreMarks)
  const coreBreakM = params?.pcBreakM ?? null
  const waypointStops = params?.waypointStops
  const batteryRects = usesBatteryBlocks(split, lineSurvey)
  const slackPct = slackPctOf(split)
  const tilesResult = useMemo(() => {
    if (!planRing || !validation.valid || gridCells) return null
    if (split.mode !== 'tiles' && split.mode !== 'battery') return null
    let side = split.tileSize
    let fits = null
    if (split.mode === 'battery') {
      const opts = {
        batteryMin,
        reservePct: split.reservePct,
        speed,
        spacingM: spacing,
        maxSideM,
        // O lado do quadrado dimensionado por bateria depende do número de
        // passagens (cross-hatch e passagem nadir extra multiplicam o voo por
        // célula). Sem esta dependência o lado ficava preso ao valor anterior
        // ao ligar/desligar o cross-hatch, e a célula podia exceder o que uma
        // bateria voa.
        passes,
        // com paragem em cada foto, cada faixa custa mais e o lado encolhe
        stopEveryM,
        overshootM,
        tieLine,
        // a margem em % do lado: cada lado alarga pct/100·L/2 (cellBuffersM)
        bufferPct,
        // a margem em metros (magnetómetro) alarga só as células do bordo,
        // e de um lado: a do canto cresce bufferM em cada direcção, que é
        // metade de cada lado no modelo do quadrado (cellsWithMargin)
        ...(bufferM > 0 ? { bufferM: bufferM / 2 } : {}),
        tieEveryM,
        lineChangeS,
        fixedS,
      }
      side = squareSideWithBaseTransit(opts, { zoneRadiusM }).side
      // uma tira só se funde no vizinho se o conjunto ainda couber na bateria
      fits = cellFitsBattery({
        usableS: batteryMin > 0 ? batteryMin * 60 * (1 - split.reservePct / 100) : 0,
        spacingM: spacing,
        speed,
        passes,
        stopEveryM,
        lineAngleDeg: lineAngle,
        zoneRadiusM,
        overshootM,
        tieLine,
        // a tira fundida leva a margem do quadrado, em metros (cellBuffersM)
        bufferM: bufferM > 0 ? bufferM / 2 : bufferPct > 0 ? (bufferPct / 100) * (side / 2) : 0,
        tieEveryM,
        lineChangeS,
        fixedS,
      })
    }
    const mosaic = buildSquareMosaic(planRing, {
      holes: planHoles,
      sideM: side,
      orientationDeg: tileOrientation,
      fits,
    })
    if (!batteryRects) return { mosaic, side }
    const best = batteryMosaic(planRing, mosaic, {
      // só os campos que decidem: o resto da divisão não refaz os blocos
      split: { mode: 'battery', mosaic: MOSAIC_VERSION, slackPct },
      lineSurvey,
      holes: planHoles,
      usableS: batteryMin * 60 * (1 - split.reservePct / 100),
      maxSideM,
      zoneRadiusM,
      fixedS,
      marginSideM: side,
      planOpts: {
        spacingM: spacing,
        angleDeg: lineAngle,
        bufferPct,
        photoIntervalM: interval ?? 0,
        speed,
        crosshatch,
        includeNadir,
        overshootM,
        tieLine,
        // só conta para o tempo com paragem em cada foto
        photoMode: stopEveryM > 0 ? 'waypoint' : 'distance',
        waypointStops,
        ...(noFly ? { avoid: noFly.strips } : {}),
        ...(coreMarks ? { coreMarks: true, coreBreakM } : {}),
      },
    })
    return { mosaic: best, side }
  }, [
    batteryRects,
    slackPct,
    lineSurvey,
    noFly,
    interval,
    crosshatch,
    includeNadir,
    coreMarks,
    coreBreakM,
    waypointStops,
    planRing,
    planHoles,
    validation.valid,
    gridCells,
    split.mode,
    split.tileSize,
    tileOrientation,
    batteryMin,
    split.reservePct,
    maxSideM,
    tieEveryM,
    bufferM,
    lineChangeS,
    fixedS,
    speed,
    spacing,
    passes,
    stopEveryM,
    lineAngle,
    zoneRadiusM,
    overshootM,
    tieLine,
    bufferPct,
  ])

  const mosaicCells = Array.isArray(tilesResult?.mosaic?.cells) ? tilesResult.mosaic.cells : null
  // anéis das células (mapa, células activas) e os buracos de cada uma
  const tiles = useMemo(() => (mosaicCells ? mosaicCells.map((c) => c.ring) : null), [mosaicCells])
  const tilesError = tilesResult?.mosaic?.error ?? null
  const tileSide = tilesResult?.side ?? null
  // no modo «Bateria»: 'rect' (blocos rectangulares) ou 'square'; as medidas
  // dos blocos rectangulares, ao longo das linhas e através delas
  const blockShape = tilesResult?.mosaic?.shape ?? 'square'
  const blockSizes = useMemo(() => {
    if (blockShape !== 'rect' || !mosaicCells) return null
    const range = (k) => {
      const v = mosaicCells.map((c) => c[k])
      return [Math.min(...v), Math.max(...v)]
    }
    return { along: range('alongM'), across: range('acrossM') }
  }, [blockShape, mosaicCells])
  // um projecto gravado com os quadrados mantém-nos até o operador pedir os
  // blocos de agora
  const olderBlocks =
    Boolean(tiles) &&
    !batteryRects &&
    usesBatteryBlocks({ ...split, mosaic: MOSAIC_VERSION }, lineSurvey)

  // Divisão em blocos (magnetómetro, #134): o comprimento dos blocos ao
  // longo das linhas, a partir do lado do quadrado que cabe numa bateria
  // (o mesmo cálculo do mosaico por bateria), ou o escrito à mão
  const blockLengthM = useMemo(() => {
    if (split.mode !== 'blocks') return null
    const side = squareSideWithBaseTransit(
      {
        batteryMin,
        reservePct: split.reservePct,
        speed,
        spacingM: spacing,
        maxSideM,
        passes,
        stopEveryM,
        overshootM,
        tieLine,
        bufferPct,
        ...(bufferM > 0 ? { bufferM: bufferM / 2 } : {}),
        tieEveryM,
        lineChangeS,
        fixedS,
      },
      { zoneRadiusM },
    ).side
    return blockLengthFor(split, side, tieEveryM, vlosM)
  }, [
    split,
    batteryMin,
    speed,
    spacing,
    maxSideM,
    passes,
    stopEveryM,
    overshootM,
    tieLine,
    bufferPct,
    bufferM,
    tieEveryM,
    lineChangeS,
    fixedS,
    zoneRadiusM,
    vlosM,
  ])

  // Disposição do mosaico (a mesma chave das atribuições manuais) e as
  // células com o índice de cada uma, para a passagem por sobreposição
  const mosaicKey = useMemo(() => (tiles ? blockLayoutKey({ tiles }) : ''), [tiles])
  const mosaicCellRefs = useMemo(
    () => (mosaicCells ? mosaicCells.map((c, i) => ({ id: i, ring: c.ring })) : null),
    [mosaicCells],
  )
  // Células desactivadas no mosaico de agora: as guardadas, se são deste
  // mosaico; senão as que passam do mosaico em que foram escolhidas.
  // Calculadas aqui e não num efeito, para o plano não correr uma vez sem
  // elas; o mesmo conjunto enquanto o conteúdo for o mesmo.
  const { disabled: disabledNow, gap: disabledGap } = useMemo(
    () => disabledFor(tileSel, { key: mosaicKey, cells: mosaicCellRefs, ring }),
    [tileSel, mosaicKey, mosaicCellRefs, ring],
  )
  const disabledList = [...disabledNow].join()
  const disabledTiles = useMemo(
    () => new Set(disabledList ? disabledList.split(',').map(Number) : []),
    [disabledList],
  )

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
    originSnapshotRef.current = { noFlyZones: split.noFlyZones ?? [], areaOrigin, importParts }
  }, [split.noFlyZones, areaOrigin, importParts])

  /**
   * Um passo do historico e a AREA INTEIRA e nao so o anel: mover a area
   * desloca tambem os buracos, as celulas e a ancora, e repor so o anel
   * deixava-os desalinhados. Uma area com origem na ancora e reposta pela
   * ancora — o efeito acima regenera rectangulo, celulas e buracos —, as
   * outras pela geometria guardada. Leva tambem as celulas desactivadas com
   * a disposicao a que se referem e o estado de fora (`history`: bases e
   * atribuicoes manuais), para um Ctrl+Z desfazer a ultima edicao de
   * qualquer tipo, pela ordem em que foram feitas.
   *
   * `coalesce`: uma sequencia de alteracoes com a mesma chave seguidas (o
   * raio de uma base escrito tecla a tecla) e um so passo — o instantaneo
   * e o de antes da primeira.
   * @param {string|null} [coalesce]
   */
  const pushHistory = useCallback((coalesce = null) => {
    const stack = editHistoryRef.current
    const top = stack[stack.length - 1]
    if (typeof coalesce === 'string' && top?.coalesce === coalesce) return
    stack.push({
      ring: ringSnapshotRef.current,
      holes: holesSnapshotRef.current,
      gridCells: cellsSnapshotRef.current,
      anchorCenter: anchorSnapshotRef.current.center,
      // um desenho novo pode mudar também a forma e o lado da âncora
      newArea: coalesce === 'desenho' ? anchorSnapshotRef.current : null,
      tileSel: tileSelSnapshotRef.current,
      cal: calSnapshotRef.current,
      ...originSnapshotRef.current,
      // o que a importação de uma missão mudou fora daqui (onImportedMission)
      undoMission: null,
      extra: historyRef.current?.capture ? historyRef.current.capture() : null,
      coalesce: typeof coalesce === 'string' ? coalesce : null,
    })
    if (stack.length > 100) stack.shift()
    setSettingsStep((s) => (s?.top ? { ...s, top: false } : s))
  }, [])
  /** Fecha uma sequência: a alteração seguinte com a mesma chave é outro passo. */
  const closeStep = useCallback(() => {
    const top = editHistoryRef.current[editHistoryRef.current.length - 1]
    if (top) top.coalesce = null
  }, [])

  const setSplitParam = useCallback(
    (key, value) => {
      // marcar uma zona é um passo do histórico, para as marcas voltarem
      // sempre com os buracos a que se referem (#153)
      if (key === 'noFlyZones') pushHistory()
      setSplit((s) => ({ ...s, [key]: value }))
    },
    [pushHistory],
  )

  /**
   * Uma configuração aplicada de uma vez (um modelo de missão, #163): muda os
   * campos da divisão em `patch` e fica um só passo do histórico, que repõe a
   * divisão inteira e chama `undoRest` para o que o App guarda. As células
   * desactivadas passam para o mosaico novo por sobreposição, como em
   * qualquer mudança da divisão. Devolve a marca do passo (settingsStep).
   * Com `patch` null (um modelo da Face, da Órbita, do Corredor ou do
   * Circular, #168) a divisão fica de fora, ao aplicar e ao desfazer.
   */
  const applySettings = useCallback(
    (patch, undoRest) => {
      pushHistory()
      const token = {}
      const top = editHistoryRef.current[editHistoryRef.current.length - 1]
      top.settings = token
      top.undoMission = () => {
        if (patch) setSplit(split)
        undoRest()
      }
      if (patch) setSplit((s) => ({ ...s, ...patch }))
      setSettingsStep({ token, top: true })
      return token
    },
    [pushHistory, split],
  )

  /** Refaz a divisão por bateria com os blocos de agora; um passo do Ctrl+Z. */
  const updateBlocks = useCallback(
    () => applySettings({ mosaic: MOSAIC_VERSION }, () => {}),
    [applySettings],
  )

  const undoEdit = useCallback(() => {
    const prev = editHistoryRef.current.pop()
    if (!prev) return
    const next = editHistoryRef.current[editHistoryRef.current.length - 1]
    setSettingsStep((s) =>
      !s || prev.settings === s.token ? null : { ...s, top: next?.settings === s.token },
    )
    if (prev.newArea) setMode('idle')
    if (prev.newArea?.center) setAnchor(prev.newArea)
    else if (prev.anchorCenter) {
      // a ancora regenera o anel: nao o repor aqui (mudaria duas vezes); a
      // mesma ancora nao se repoe, para nao refazer o anel sem necessidade
      setAnchor((a) => (a.center === prev.anchorCenter ? a : { ...a, center: prev.anchorCenter }))
    } else {
      setAnchor((a) => (a.center ? { ...a, center: null } : a))
      setRing(prev.ring)
      setHoles(prev.holes ?? [])
      setGridCells(prev.gridCells ?? null)
    }
    setAreaOrigin(prev.areaOrigin)
    setImportParts(prev.importParts)
    setSplit((s) => ({ ...s, noFlyZones: prev.noFlyZones }))
    prev.undoMission?.()
    // as celulas desactivadas voltam com a disposicao a que se referem: se o
    // mosaico de agora for outro, passam para ele por sobreposicao
    setTileSel(prev.tileSel)
    if (prev.cal) setParams?.((p) => ({ ...p, ...prev.cal }))
    if (prev.extra != null) historyRef.current?.restore?.(prev.extra)
  }, [setMode, setParams])

  // A selecção fica guardada no mosaico em que foi feita (#192): refeito o
  // mosaico, só muda o que se calcula dela (disabledTiles, acima). A de um
  // projecto sem disposição gravada adopta o primeiro mosaico; a área editada
  // leva-a consigo, e substituída por outra deita-a fora.
  useEffect(() => {
    if (tileSel.disabled.size === 0) return
    if (tileSel.key === null) {
      if (mosaicKey)
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTileSel((s) => ({ ...s, key: mosaicKey, cells: mosaicCellRefs, ring }))
      return
    }
    if (!validation.valid) return
    const next = followArea(tileSel, ring)
    if (next !== tileSel)
      setTileSel(
        next ?? {
          ...NO_LAYOUT,
          key: mosaicKey || null,
          disabled: new Set(),
          gap: disabledGap,
          seen: null,
        },
      )
  }, [mosaicKey, tileSel, mosaicCellRefs, ring, validation.valid, disabledGap])
  // o aviso do que não passou inteiro, dispensado neste mosaico
  const dismissDisabledGap = useCallback(
    () => setTileSel((s) => ({ ...s, gap: null, seen: mosaicKey })),
    [mosaicKey],
  )

  // Projecto anterior ao mosaico novo: a selecção antiga passa para as
  // células novas que ficam pelo menos meio dentro das antigas desactivadas
  // (depois do efeito acima, para ser esta a que fica)
  useEffect(() => {
    if (!pendingLegacy || !mosaicCells || !ring) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTileSel({
      key: mosaicKey,
      cells: mosaicCellRefs,
      ring,
      gap: null,
      seen: null,
      disabled: legacyDisabledForMosaic({
        ring,
        holes,
        split: { ...split, tileOrientation: pendingLegacy.tileOrientation },
        basePoint: pendingLegacy.basePoint,
        batteryMin,
        speed,
        spacingM: spacing,
        passes,
        stopEveryM,
        disabled: pendingLegacy.disabled,
        newCells: mosaicCells,
      }),
    })
    setPendingLegacy(null)
  }, [
    pendingLegacy,
    mosaicCells,
    mosaicKey,
    mosaicCellRefs,
    ring,
    holes,
    split,
    batteryMin,
    speed,
    spacing,
    passes,
    stopEveryM,
  ])

  const toggleTile = useCallback(
    (index) => {
      if (!mosaicKey) return
      pushHistory()
      const next = new Set(disabledTiles)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      setTileSel({
        key: mosaicKey,
        cells: mosaicCellRefs,
        ring,
        disabled: next,
        gap: null,
        seen: null,
      })
    },
    [pushHistory, mosaicKey, mosaicCellRefs, ring, disabledTiles],
  )

  const restoreAllTiles = useCallback(() => {
    pushHistory()
    setTileSel({
      key: mosaicKey || null,
      cells: mosaicCellRefs,
      ring,
      disabled: new Set(),
      gap: null,
      seen: null,
    })
  }, [pushHistory, mosaicKey, mosaicCellRefs, ring])

  // Ctrl+Z desfaz a última edição (vértices, área ou células); durante um
  // desenho anula antes o último ponto do rascunho (o teclado do desenho)
  const drawing = mode === 'draw' || mode === 'face' || mode === 'corridor'
  useEffect(() => {
    if (drawing) return
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (editHistoryRef.current.length > 0) {
        e.preventDefault()
        undoEdit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undoEdit, drawing])

  // Células ativas: grelha da âncora, ou mosaico sem as células removidas,
  // com o id estável de cada uma (o do mosaico: desactivar uma célula não
  // muda o número das outras nem o nome dos ficheiros) e os seus buracos
  const active = useMemo(() => {
    if (gridCells) return { cells: gridCells, ids: null, holes: null }
    if (mosaicCells) {
      const kept = mosaicCells.map((c, i) => ({ c, i })).filter(({ i }) => !disabledTiles.has(i))
      if (kept.length === 0) return null
      return {
        cells: kept.map(({ c }) => c.ring),
        ids: kept.map(({ i }) => i + 1),
        holes: kept.map(({ c }) => c.holes ?? []),
      }
    }
    return null
  }, [gridCells, mosaicCells, disabledTiles])
  const activeCells = active?.cells ?? null
  const activeCellIds = active?.ids ?? null
  const activeCellHoles = active?.holes ?? null
  // a divisão em células sem nenhuma para voar: o plano não sai (#194)
  const cellsError = useMemo(
    () => cellSplitError({ gridCells, mosaic: tilesResult?.mosaic, cells: activeCells }),
    [gridCells, tilesResult, activeCells],
  )

  // Direção de referência: orientação do bloco (âncora) ou aresta mais longa
  const refAzimuth = useMemo(() => {
    if (!ring) return null
    if (areaOrigin === 'anchor') return ((anchor.orientation % 180) + 180) % 180
    return longestEdgeBearing(ring)
  }, [ring, areaOrigin, anchor.orientation])

  /* --------------------------- Desenho -------------------------------- */
  const startDraw = useCallback(() => {
    // o passo é o de antes de apagar a área (#153); concluir o desenho fecha-o
    pushHistory('desenho')
    dropCalibration()
    setMode('draw')
    setDraftVertices([])
    setRing(null)
    setHoles([])
    setImportParts(null)
    setAreaOrigin(null)
    setGridCells(null)
    setAnchor((a) => ({ ...a, center: null }))
  }, [pushHistory, setMode, setDraftVertices, dropCalibration])

  const startAnchor = useCallback(
    (shape = 'rect') => {
      pushHistory('desenho')
      dropCalibration()
      setMode('anchor')
      setDraftVertices([])
      setRing(null)
      setHoles([])
      setImportParts(null)
      setAreaOrigin(null)
      setAnchor((a) => ({
        ...a,
        center: null,
        shape,
        width: shape === 'square' ? a.length : a.width,
      }))
    },
    [pushHistory, setMode, setDraftVertices, dropCalibration],
  )

  const clearAll = useCallback(() => {
    pushHistory()
    dropCalibration()
    setMode('idle')
    setDraftVertices([])
    setRing(null)
    setHoles([])
    setImportParts(null)
    setAreaOrigin(null)
    setGridCells(null)
    setAnchor((a) => ({ ...a, center: null }))
  }, [pushHistory, setMode, setDraftVertices, dropCalibration])

  const handleFinishDraw = useCallback(() => {
    const { ok, clean } = finishDraft(draftVertices, 3)
    if (!ok) return
    pushHistory('desenho')
    closeStep()
    setRing(clean)
    setHoles([])
    setImportParts(null)
    setAreaOrigin('draw')
    setMode('idle')
    setDraftVertices([])
  }, [draftVertices, pushHistory, closeStep, setMode, setDraftVertices])

  /** Clique no mapa nos modos da área; devolve true se o consumiu. */
  const handleAreaClick = useCallback(
    (lonlat) => {
      if (mode === 'draw') {
        setDraftVertices((d) => [...d, lonlat])
        return true
      }
      if (mode === 'anchor') {
        closeStep()
        setAnchor((a) => ({ ...a, center: lonlat }))
        return true
      }
      return false
    },
    [mode, closeStep, setDraftVertices],
  )

  // Uma edição à mão solta a âncora (M3-C2): com o centro ainda posto, o
  // efeito acima regenerava o rectângulo ao recarregar, ao mover a área ou
  // ao abrir o projecto, e o vértice que o operador tinha acertado perdia-se
  // em silêncio — e era o rectângulo puro que voava
  const releaseAnchor = useCallback(() => {
    setAnchor((a) => (a.center ? { ...a, center: null } : a))
    setAreaOrigin('draw')
  }, [])

  const handleVertexDrag = useCallback(
    (index, lonlat) => {
      pushHistory()
      setRing((r) => (r ? r.map((v, i) => (i === index ? lonlat : v)) : r))
      releaseAnchor()
    },
    [pushHistory, releaseAnchor],
  )

  const handleVertexInsert = useCallback(
    (index, lonlat) => {
      pushHistory()
      setRing((r) => {
        if (!r) return r
        const next = [...r]
        next.splice(index, 0, lonlat)
        return next
      })
      releaseAnchor() // deixou de ser um rectângulo perfeito
    },
    [pushHistory, releaseAnchor],
  )

  const handleVertexDelete = useCallback(
    (index) => {
      pushHistory()
      setRing((r) => (r && r.length > 3 ? r.filter((_, i) => i !== index) : r))
      releaseAnchor()
    },
    [pushHistory, releaseAnchor],
  )

  /**
   * Move a AREA INTEIRA — anel, buracos e celulas da grelha — por um
   * deslocamento em graus. E a unica forma de reposicionar globalmente uma
   * area desenhada a mao ou importada de ficheiro: antes so existia pega
   * quando a area vinha da ancora, pelo que a capacidade parecia aparecer e
   * desaparecer.
   *
   * Com a area vinda da ancora desloca-se a ancora, que regenera o
   * rectangulo ou a grelha; nos restantes casos translada-se a geometria.
   * As celulas desactivadas e as atribuicoes manuais mantem-se: uma area
   * deslocada inteira e a mesma area (cellCarryOver.js), e as celulas
   * antigas acompanham o deslocamento antes da comparacao.
   */
  const handleAreaMove = useCallback(
    ([dLon, dLat]) => {
      if (!Number.isFinite(dLon) || !Number.isFinite(dLat)) return
      if (dLon === 0 && dLat === 0) return
      if (anchor.center) {
        pushHistory()
        setAnchor((a) => ({ ...a, center: [a.center[0] + dLon, a.center[1] + dLat] }))
        return
      }
      if (!ring?.length) return
      const shift = (r) => translateRing(r, dLon, dLat)
      pushHistory()
      setRing(shift(ring))
      setHoles((hs) => (hs?.length ? hs.map(shift) : hs))
      setGridCells((cells) => (cells?.length ? cells.map(shift) : cells))
    },
    [anchor.center, ring, pushHistory],
  )

  /* ------------------------ Importação de áreas ----------------------- */
  const applyImportedRing = useCallback(
    (rawRing, rawHoles = [], parts = null) => {
      pushHistory()
      dropCalibration()
      const clean = simplifyRingIfNeeded(rawRing)
      setMode('idle')
      setDraftVertices([])
      setGridCells(null)
      setAnchor((a) => ({ ...a, center: null }))
      setRing(clean)
      setHoles((rawHoles ?? []).map(simplifyRingIfNeeded))
      // as zonas a não sobrevoar eram as da área anterior
      setSplit((s) => (s.noFlyZones?.length ? { ...s, noFlyZones: [] } : s))
      // partes a mais ficam guardadas para o operador as usar como células
      setImportParts(parts && parts.length > 1 ? parts : null)
      setAreaOrigin('draw')
      setImportState(null)
      setImportError(null)
      setFitKey((k) => k + 1)
    },
    [pushHistory, setMode, setDraftVertices, dropCalibration],
  )

  /** Todas as partes do ficheiro importado como células (a maior é o contorno). */
  const useAllImportedParts = useCallback(() => {
    if (!importParts) return
    pushHistory()
    setGridCells(importParts.map((p) => simplifyRingIfNeeded(p.ring)))
    // os buracos da primeira parte já cá estão; os das outras juntam-se-lhes
    // (as linhas passavam-lhes por cima, #153)
    const more = importParts.slice(1).flatMap((p) => (p.holes ?? []).map(simplifyRingIfNeeded))
    if (more.length) setHoles((h) => [...h, ...more])
    setImportParts(null)
    setImportWarning(null)
  }, [importParts, pushHistory])

  const handleImportFile = useCallback(
    async (file) => {
      if (!file) return
      setImportError(null)
      setImportWarning(null)
      try {
        // Reimportar uma missão WPML existente: reconstrói a área a partir
        // dos waypoints e recupera altitude/velocidade/nome
        if (file.name.toLowerCase().endsWith('.kmz')) {
          // sem missão lá dentro, é um KMZ do Google Earth: lê-se como um KML
          const res = await parseWpmlKmz(file).catch((err) => {
            if (err?.code === 'wpml.not-mission') return null
            throw err
          })
          if (res) {
            applyImportedRing(res.ring)
            const undo = onImportedMission?.({
              name: res.name,
              altitude: res.altitude,
              speed: res.speed,
            })
            const top = editHistoryRef.current[editHistoryRef.current.length - 1]
            if (top && typeof undo === 'function') top.undoMission = undo
            return
          }
        }
        const result = await parseAreaFile(file)
        if (result.needsCrs) {
          setImportState({
            parts: result.parts,
            filename: file.name,
            discardedParts: result.discardedParts,
            crsHint: result.crsHint ?? null,
          })
        } else {
          applyImportedRing(result.ring, result.holes, result.parts)
          // O import escolhe o maior polígono de um MultiPolygon e deitava os
          // outros fora em silêncio — o operador ficava a planear uma parte
          // da área convencido de que tinha a área toda.
          if (result.discardedParts > 0) {
            setImportWarning(t('cp.area.importDiscarded', { n: result.discardedParts }))
          } else if (result.holes?.length > 0) {
            setImportWarning(t('cp.area.importHoles', { n: result.holes.length }))
          }
        }
      } catch (err) {
        // com código e variáveis, para o painel traduzir (M3-C11/U18)
        const info = errorInfo(err)
        setImportError(
          info.code ? info : { ...info, code: 'import.read-failed', params: { d: info.message } },
        )
        setImportState(null)
      }
    },
    [applyImportedRing, onImportedMission, t],
  )

  const handleImportCrs = useCallback(
    (code) => {
      if (!importState) return
      const crs = CRS_OPTIONS.find((c) => c.code === code)
      if (!crs) return
      try {
        const parts = reprojectParts(importState.parts, crs.def)
        applyImportedRing(parts[0].ring, parts[0].holes, parts)
        if (importState.discardedParts > 0) {
          setImportWarning(t('cp.area.importDiscarded', { n: importState.discardedParts }))
        }
      } catch {
        setImportError({
          code: 'import.crs-failed',
          params: {},
          message: 'Falha na conversão de coordenadas',
        })
        setImportState(null)
      }
    },
    [importState, applyImportedRing, t],
  )

  const cancelImport = useCallback(() => {
    setImportState(null)
    setImportError(null)
    setImportWarning(null)
  }, [])

  /**
   * Reposição da geometria a partir de um projecto normalizado
   * (mission/project.js). Um projecto aberto substitui a SESSÃO INTEIRA
   * (M3-C1): o anel, os buracos, as células, as partes importadas, os avisos
   * e o histórico de desfazer partem do ficheiro ou do nada — antes só o anel
   * era posto `if (n.ring)`, e com a grelha da âncora aberta o KMZ saía com a
   * geometria da sessão anterior e o nome do projecto novo.
   */
  const applyProjectGeometry = useCallback(
    (n) => {
      setMode('idle')
      setDraftVertices([])
      editHistoryRef.current = []
      setSettingsStep(null)
      setImportState(null)
      setImportError(null)
      setImportWarning(null)
      setImportParts(null)
      setSplit({ ...DEFAULT_SPLIT, ...(n.split ?? {}) })
      // a âncora só manda numa área que veio dela (M3-C2): noutra origem o
      // centro fica nulo e vale o anel gravado, que o operador pode ter editado
      const fromAnchor = n.areaOrigin === 'anchor'
      const anchorNext = { ...DEFAULT_ANCHOR, ...(n.anchor ?? {}) }
      if (!fromAnchor) anchorNext.center = null
      setAnchor(anchorNext)
      setRing(n.ring ?? null)
      setHoles(Array.isArray(n.holes) ? n.holes : [])
      // as células gravadas (partes de uma importação); as da âncora
      // regeneram-se do centro gravado
      setGridCells(!fromAnchor && Array.isArray(n.cells) && n.cells.length ? n.cells : null)
      setAreaOrigin(n.areaOrigin ?? null)
      // as células desactivadas com o mosaico em que foram escolhidas; sem ele
      // (projectos anteriores), valem para o mosaico com que o projecto reabre
      setTileSel({
        ...(n.disabledTilesLayout ?? NO_LAYOUT),
        disabled: n.disabledTiles ?? new Set(),
        gap: null,
        seen: null,
      })
      setPendingLegacy(n.legacyMosaic ?? null)
    },
    [setMode, setDraftVertices],
  )

  return {
    ring,
    holes,
    planRing,
    planHoles,
    noFly,
    importParts,
    useAllImportedParts,
    areaOrigin,
    anchor,
    setAnchorParam,
    gridCells,
    split,
    setSplitParam,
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
    blockSizes,
    olderBlocks,
    updateBlocks,
    batteryRects,
    blockLengthM,
    maxStripM: longestStripFor(split, vlosM),
    maxSideM,
    tileOrientation,
    activeCells,
    activeCellIds,
    activeCellHoles,
    cellsError,
    refAzimuth,
    undoEdit,
    applySettings,
    settingsStep,
    pushHistory,
    toggleTile,
    restoreAllTiles,
    startDraw,
    startAnchor,
    clearAll,
    handleFinishDraw,
    handleAreaClick,
    handleVertexDrag,
    handleVertexInsert,
    handleVertexDelete,
    handleAreaMove,
    importState,
    importError,
    setImportError,
    importWarning,
    handleImportFile,
    handleImportCrs,
    cancelImport,
    fitKey,
    setFitKey,
    applyProjectGeometry,
  }
}
