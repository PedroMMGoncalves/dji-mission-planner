/**
 * Bases de descolagem (A, B, ...): pontos do operador, cada um com a sua
 * zona (src/mission/bases.js). useBasesState tem o estado — antes da
 * geometria da área, que leva as bases no Ctrl+Z —; useBaseActions o que
 * precisa dos blocos e das zonas: as linhas do painel, o arrasto, a remoção,
 * o raio, «Propor bases» e a atribuição de blocos com a base seleccionada.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  assignBlockBase,
  blockClickTarget,
  moveBase,
  removeBase as removeBaseFrom,
  setBaseRadius,
  withZoneRadii,
} from '../mission/bases.js'
import { summarizeBases } from '../mission/baseLayout.js'
import { NO_LAYOUT, followArea } from '../mission/splitChoices.js'
import { viewshedTerrainModel } from '../mission/viewshedPlan.js'
import { useBaseProposal } from './useBaseProposal.js'
import { NO_GUARD } from './useFlownGuard.js'
import { mapOwnsKey } from './keyLayers.js'

export function useBasesState() {
  // Bases de descolagem (A, B, ...): pontos do operador, cada um com a sua
  // zona (src/mission/bases.js). Os modos de rota única usam a mais próxima.
  const [bases, setBases] = useState(/** @type {any[]} */ ([]))
  // atribuições manuais de blocos a bases, na disposição de blocos em que
  // foram feitas (src/mission/splitChoices.js): refeito o mosaico, passam dela
  // para os blocos novos por sobreposição (useAreaMission). `lost`: as que já
  // se tinham perdido nessa disposição; `seen`: aquela em que se dispensou o aviso
  const [blockBaseState, setBlockBaseState] = useState(() => ({
    key: /** @type {string|null} */ (null),
    map: /** @type {Record<string, string>} */ ({}),
    cells: /** @type {Array<{id: number, ring: number[][]}>|null} */ (null),
    ring: /** @type {number[][]|null} */ (null),
    lost: 0,
    seen: /** @type {string|null} */ (null),
    confirm: false,
  }))
  const [selectedBaseId, setSelectedBaseId] = useState(null)
  // As bases e as atribuições entram no histórico de edição da área (Ctrl+Z,
  // useAreaGeometry): um passo leva o estado inteiro de antes da edição
  const basesSnapshotRef = useRef({ bases, blockBaseState })
  useEffect(() => {
    basesSnapshotRef.current = { bases, blockBaseState }
  }, [bases, blockBaseState])
  const basesHistory = useMemo(
    () => ({
      capture: () => basesSnapshotRef.current,
      restore: (snap) => {
        setBases(snap.bases)
        setBlockBaseState(snap.blockBaseState)
        setSelectedBaseId((sel) => (snap.bases.some((b) => b.id === sel) ? sel : null))
      },
    }),
    [],
  )
  // a última proposta: {added, outOfVlos, assignedFar, poorSites, overLimit, reassigned,
  // stillWarned} ou {cancelled: true}
  const [baseProposal, setBaseProposal] = useState(null)

  return {
    bases,
    setBases,
    blockBaseState,
    setBlockBaseState,
    selectedBaseId,
    setSelectedBaseId,
    basesHistory,
    baseProposal,
    setBaseProposal,
  }
}

/** @type {import('../mission/takeoffBases.js').TakeoffFlight[]} */
const NO_FLIGHTS = []

export function useBaseActions({
  hw,
  basesState,
  geom,
  terrainState,
  area,
  viewshedState,
  missionMode,
  mode,
  setMode,
  corridorBase,
  circularBase,
  // de que base sai cada voo do separador aberto (src/mission/takeoffBases.js)
  takeoffs = NO_FLIGHTS,
  obstacleM,
  altitudeM,
  overlayOpen,
  // a pergunta antes de pôr voos feitos por voar (useFlownGuard)
  guard = NO_GUARD,
}) {
  const { equipment, vlosM } = hw
  const {
    bases,
    setBases,
    blockBaseState,
    setBlockBaseState,
    selectedBaseId,
    setSelectedBaseId,
    setBaseProposal,
  } = basesState
  const { ring, validation, disabledTiles, toggleTile, pushHistory, zones: areaZones } = geom
  const putBack = areaZones?.putBack
  const { terrain, terrainCovers, demSurface } = terrainState
  const {
    layoutKey,
    layoutCells,
    manualLost,
    blockBase: blockBaseEffective,
    blocks,
    zones,
    baseLayout,
    refBase,
  } = area
  const { viewshedTf } = viewshedState

  // As atribuições guardadas ficam na disposição em que foram feitas (#192):
  // com a divisão refeita, ou enquanto o relevo não chega, só muda o que se
  // calcula delas (useAreaMission). A área editada leva-as consigo, e
  // substituída por outra deita-as fora, contadas.
  useEffect(() => {
    if (Object.keys(blockBaseState.map).length === 0) return
    if (!validation.valid) return
    const next = followArea(blockBaseState, ring)
    if (next === blockBaseState) return
    setBlockBaseState(
      next ?? { ...NO_LAYOUT, key: layoutKey || null, map: {}, lost: manualLost, seen: null },
    )
  }, [blockBaseState, layoutKey, ring, validation.valid, manualLost, setBlockBaseState])

  // atribuições manuais novas, na disposição de blocos de agora
  const manualState = useCallback(
    (map) => ({ key: layoutKey, map, cells: layoutCells, ring, lost: manualLost, seen: null }),
    [layoutKey, layoutCells, ring, manualLost],
  )
  const setManualBlockBase = useCallback(
    (map) =>
      setBlockBaseState((st) => ({
        ...manualState(map),
        // as outras continuam por confirmar
        confirm: st.confirm && Object.keys(st.map).length > 0,
      })),
    [manualState, setBlockBaseState],
  )
  // o aviso das que não passaram, dispensado nesta disposição
  const dismissManualLost = useCallback(
    () => setBlockBaseState((st) => ({ ...st, lost: 0, missing: 0, seen: layoutKey })),
    [layoutKey, setBlockBaseState],
  )

  // bases para o painel e o mapa: zona, cota de referência e voos de cada uma
  const baseRows = useMemo(
    () =>
      summarizeBases({
        bases,
        zones,
        layout: baseLayout,
        defaultRadiusM: equipment.zoneRadiusM,
        takeoffs,
      }),
    [bases, zones, baseLayout, equipment.zoneRadiusM, takeoffs],
  )

  // arrastar uma base: só o operador a move (um passo do Ctrl+Z por arrasto)
  const handleBaseDrag = useCallback(
    (id, lonlat) => {
      const go = () => {
        pushHistory()
        setBases((bs) => moveBase(bs, id, lonlat))
        setSelectedBaseId(id)
      }
      guard.ask({ bases: moveBase(bases, id, lonlat) }, go, { what: 'baseMove', cancel: putBack })
    },
    [guard, putBack, bases, pushHistory, setBases, setSelectedBaseId],
  )

  const startBase = useCallback(() => {
    setMode((m) => (m === 'base' ? 'idle' : 'base'))
  }, [setMode])

  // retirar uma base: os blocos atribuídos à mão a ela voltam à automática
  // (as atribuições guardadas, que podem ser de outra disposição de blocos)
  const removeBaseById = useCallback(
    (id) => {
      const res = removeBaseFrom(bases, blockBaseState.map, id)
      const go = () => {
        pushHistory()
        setBases(res.bases)
        setBlockBaseState((st) => ({ ...st, map: res.blockBase }))
        setSelectedBaseId((sel) => (sel === id ? null : sel))
        setMode((m) => (m === 'base' ? 'idle' : m))
      }
      const next = { ...blockBaseState, map: res.blockBase }
      guard.ask({ bases: res.bases, blockBaseState: next }, go, { what: 'baseRemove' })
    },
    [
      guard,
      bases,
      blockBaseState,
      pushHistory,
      setBases,
      setBlockBaseState,
      setSelectedBaseId,
      setMode,
    ],
  )

  // "Remover base": a seleccionada, senão a de referência do separador
  // aberto (a única, num projecto com uma base)
  const removeBase = useCallback(() => {
    const ref =
      missionMode === 'corridor'
        ? corridorBase
        : missionMode === 'circular'
          ? circularBase
          : (refBase ?? null)
    const id = bases.some((b) => b.id === selectedBaseId) ? selectedBaseId : ref?.id
    if (id) removeBaseById(id)
  }, [missionMode, corridorBase, circularBase, refBase, bases, selectedBaseId, removeBaseById])

  // raio da zona: o que se escreve num campo, tecla a tecla, é um só passo
  // do Ctrl+Z (`edit` muda a cada vez que o campo ganha o foco)
  const setBaseRadiusById = useCallback(
    (id, r, edit = null) => {
      const run = edit ? `radius:${id}:${edit}` : null
      const go = () => {
        pushHistory(run)
        setBases((bs) => setBaseRadius(bs, id, r))
      }
      guard.ask({ bases: setBaseRadius(bases, id, r) }, go, { run, what: 'baseRadius' })
    },
    [guard, bases, pushHistory, setBases],
  )

  // o raio que o relevo deixa a cada base, do aviso da zona reduzida: um só passo do Ctrl+Z
  const setZoneRadii = useCallback(
    (zones) => {
      const next = withZoneRadii(bases, zones)
      const go = () => {
        pushHistory()
        setBases(next)
      }
      guard.ask({ bases: next }, go, { what: 'baseRadius' })
    },
    [guard, bases, pushHistory, setBases],
  )

  // "Propor bases": bases novas para os blocos que nenhuma base vê
  // inteiros e, com relevo, para os que a sua vê com aviso (#269); as do
  // operador ficam onde estão. Com relevo, sítios planos e altos com o rádio
  // livre para os blocos que servem (src/mission/baseSites.js),
  // em fatias (useBaseProposal): o painel diz «A propor bases…» e deixa
  // cancelar. Sem relevo, a cobertura de sempre.
  const {
    start: startProposal,
    cancel: cancelProposalRun,
    running: proposing,
    progress: proposeProgress,
  } = useBaseProposal()
  const proposeBasesForBlocks = useCallback(() => {
    if (!blocks?.length) return
    const ready = terrain.status === 'ready' && terrainCovers
    const model = ready
      ? viewshedTerrainModel(terrain.data, {
          surface: terrain.data?.source === 'file' ? demSurface : 'dtm',
          obstacleM,
        })
      : null
    // (de um projecto aberto não se sabe: conta como do operador)
    const mapProposed =
      blockBaseState.proposed === true || Object.keys(blockBaseEffective ?? {}).length === 0
    setBaseProposal(null)
    startProposal(
      {
        mapProposed,
        blocks,
        bases,
        zones,
        manual: blockBaseEffective,
        vlosM,
        defaultRadiusM: equipment.zoneRadiusM,
        maxBlocksPerBase: equipment.maxFlightsPerBase ?? 0,
        maxReliefM: equipment.zoneMaxReliefM,
        terrain: model
          ? {
              elevationAt: terrain.data.elevationAt,
              obstacleM: model.obstacleM,
              resolutionM: model.resolutionM,
            }
          : null,
        altitudeM: altitudeM,
        terrainFollow: viewshedTf,
        eyeHeightM: equipment.eyeHeightM,
        antennaHeightM: equipment.antennaHeightM,
      },
      (res) => {
        const done = () =>
          setBaseProposal({
            added: res.added,
            outOfVlos: res.outOfVlos,
            assignedFar: res.assignedFar,
            poorSites: res.poorSites,
            overLimit: res.overLimit,
            reassigned: res.reassigned ?? 0,
            replaced: res.replaced ?? 0,
            stillWarned: res.stillWarned ?? 0,
            idle: res.idle,
            near: res.near,
            max: equipment.maxFlightsPerBase ?? 0,
          })
        if (!(res.added > 0 || res.reassigned > 0 || res.replaced > 0)) {
          done()
          return
        }
        const go = () => {
          pushHistory()
          setBases(res.bases)
          setManualBlockBase(res.blockBase)
          // tudo o que está atribuído é de propostas, até o operador atribuir algum
          setBlockBaseState((st) => ({ ...st, proposed: mapProposed }))
          done()
        }
        guard.ask({ bases: res.bases, blockBaseState: manualState(res.blockBase) }, go, {
          what: 'basesPropose',
          cancel: () => setBaseProposal({ cancelled: true }),
        })
      },
    )
  }, [
    blocks,
    bases,
    zones,
    blockBaseEffective,
    blockBaseState.proposed,
    setBlockBaseState,
    vlosM,
    equipment,
    guard,
    pushHistory,
    manualState,
    setManualBlockBase,
    terrain,
    terrainCovers,
    demSurface,
    obstacleM,
    viewshedTf,
    altitudeM,
    startProposal,
    setBaseProposal,
    setBases,
  ])
  const cancelProposal = useCallback(() => {
    if (cancelProposalRun()) setBaseProposal({ cancelled: true })
  }, [cancelProposalRun, setBaseProposal])
  // uma edição a meio da proposta: o resultado já não seria o desta área
  useEffect(() => {
    cancelProposalRun()
  }, [cancelProposalRun, blocks, bases, blockBaseEffective, terrain.data])

  // Base seleccionada (o pino ou o rótulo na lista) = destino dos blocos:
  // clicar num bloco passa-o para ela; sem base seleccionada, o clique
  // activa/desactiva a célula. Esc ou um novo clique no pino desselecciona.
  const assignMode =
    missionMode === 'area' &&
    mode === 'idle' &&
    Boolean(blocks?.length) &&
    bases.some((b) => b.id === selectedBaseId)
  const assignBlock = useCallback(
    (blockId) => {
      // (o voo só com a figura de calibração não se atribui à mão: vai da base mais
      // próxima, ou do ponto de calibração)
      if (!baseLayout?.byBlock[blockId] || baseLayout.byBlock[blockId].calibrationOnly) return
      // um voo feito fixo fica na base de onde se voou (fixedFlights.js)
      if (blocks?.some((b) => b.id === blockId && b.fixed)) return
      const target = blockClickTarget(selectedBaseId, baseLayout.byBlock[blockId].baseId)
      if (!target) return
      const map = assignBlockBase(blockBaseEffective, blockId, bases, { baseId: target })
      const go = () => {
        pushHistory()
        setManualBlockBase(map)
      }
      guard.ask({ blockBaseState: manualState(map) }, go, { what: 'assign' })
    },
    [
      guard,
      bases,
      blocks,
      baseLayout,
      selectedBaseId,
      blockBaseEffective,
      pushHistory,
      manualState,
      setManualBlockBase,
    ],
  )

  // de volta à atribuição automática (a base mais perto): todos os voos com a base
  // atribuída, à mão ou por «Propor bases», ou só um
  const automaticBases = useCallback(
    (/** @type {number|null} */ blockId = null) => {
      const map = { ...blockBaseEffective }
      for (const k of Object.keys(map)) if (blockId == null || k === String(blockId)) delete map[k]
      const go = () => {
        pushHistory()
        setManualBlockBase(map)
      }
      guard.ask({ blockBaseState: manualState(map) }, go, { what: 'automatic' })
    },
    [guard, blockBaseEffective, pushHistory, manualState, setManualBlockBase],
  )

  // clique numa célula do mosaico: passar o bloco para a base seleccionada,
  // ou activar/desactivar a célula
  const handleTileClick = useCallback(
    (index) => {
      if (assignMode) {
        if (!disabledTiles.has(index)) assignBlock(index + 1)
        return
      }
      toggleTile(index)
    },
    [assignMode, disabledTiles, assignBlock, toggleTile],
  )
  const handleBlockClick = useCallback(
    (blockId) => {
      if (assignMode) assignBlock(blockId)
    },
    [assignMode, assignBlock],
  )
  // o pino da base selecciona-a; um segundo clique desselecciona
  const handleBaseSelect = useCallback(
    (id) => setSelectedBaseId((sel) => (sel === id ? null : id)),
    [setSelectedBaseId],
  )
  // Esc desselecciona a base (fora dos campos de texto e dos desenhos). O
  // Esc fecha primeiro o que está por cima: com uma janela (3D, perfil,
  // ajuda, relatório, configuração, aviso) ou uma gaveta aberta, a base fica
  useEffect(() => {
    if (!selectedBaseId || mode !== 'idle' || overlayOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape' && mapOwnsKey(e)) setSelectedBaseId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedBaseId, mode, overlayOpen, setSelectedBaseId])

  return {
    baseRows,
    dismissManualLost,
    handleBaseDrag,
    startBase,
    removeBaseById,
    removeBase,
    setBaseRadiusById,
    setZoneRadii,
    proposeBasesForBlocks,
    cancelProposal,
    proposing,
    proposeProgress,
    assignMode,
    handleTileClick,
    handleBlockClick,
    automaticBases,
    handleBaseSelect,
  }
}
