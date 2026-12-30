/**
 * A pergunta antes de uma mudança que ponha por voar voos marcados feitos (#279): um
 * toque numa pega da área, ou num parâmetro, a meio da campanha, apagava as marcas sem
 * se dar por isso. Os parâmetros passam por useGuardedSettings.
 *
 * A geometria (useAreaGeometry) vem antes do plano e do registo de voos, que é quem
 * sabe quantos se perdem: `useFlownGuard` tem a pergunta e passa-se a ela;
 * `useFlownLoss`, depois do plano, liga-lhe a conta.
 *
 * Uma mudança que só refaz o corte não pergunta: os voos feitos ficam fixos, o resto
 * divide-se de novo (flownDecision), e diz-se por cima do mapa (`note`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { computeZones } from '../mission/baseLayout.js'
import { flightLimits, flownDecision, onlyOwnModes, otherModesLoss } from '../mission/flownLoss.js'
import { terrainCoversBox } from './useTerrain.js'
import { flightRowsOf } from './useFlightLog.js'

/** Sem quem conte os voos feitos, nada se pergunta. */
export const NO_GUARD = {
  ask: (
    /** @type {any} */ _change,
    /** @type {(asked: boolean) => void} */ go,
    /** @type {AskOptions} */ _options = {},
  ) => go(false),
  endRun: () => {},
}

/**
 * @typedef {{mode: string, labels: string[]}} ModeLoss
 * @typedef {{total: number, lost: number, labels: string[], modes: ModeLoss[], what: string|null, label: string|null, from: HTMLElement|null,
 *   rename?: import('./missionRename.js').Rename|null,
 *   go: (carry: boolean) => void, cancel?: () => void, done?: (() => void)|null}} Question `what`: o que se muda, para a frase
 *   (`flownMarks.what.…`), com `label`, a chave do rótulo do campo; `labels`: os voos da área que se perdem, e `modes` os dos outros modos; `from`: o campo a que o foco volta;
 *   `done`: chamado com qualquer das respostas; `rename`: muda-se o nome, com a checklist preenchida
 * @typedef {{run?: string|null, what?: string|null, label?: string|null, cancel?: () => void,
 *   rename?: import('./missionRename.js').Rename|null}} AskOptions
 * @typedef {{rows: any, marked: number, frozen: string[],
 *   loss: (change: import('../mission/flownLoss.js').AreaChange) => ReturnType<typeof flownDecision> & {modes: ModeLoss[]},
 *   fix: (fixed: import('../mission/fixedFlights.js').FixedFlights|null) => void}} Counter
 *   `frozen`: os rótulos dos voos fixos; `fix`: guarda os que ficam no projecto
 */

/** @type {ReturnType<typeof flownDecision>} */
const NOTHING = { total: 0, lost: 0, labels: [] }

export function useFlownGuard() {
  const [question, setQuestion] = useState(/** @type {Question|null} */ (null))
  // os voos feitos que a última mudança deixou fixos, para se dizer
  const [note, setNote] = useState(/** @type {{n: number}|null} */ (null))
  const counter = useRef(/** @type {Counter|null} */ (null))
  // a sequência (setas seguidas, um campo tecla a tecla) a que já se respondeu
  // «Continuar», com o registo de voos desse momento: um voo marcado depois volta a
  // perguntar
  const agreed = useRef(/** @type {{run: string, rows: any}|null} */ (null))

  // o campo que está a dar a mudança (`from`), e se ainda se está a escrever nele
  const gesture = useRef({
    typing: false,
    held: false,
    from: /** @type {HTMLElement|null} */ (null),
    done: /** @type {(() => void)|null} */ (null),
  })

  const connect = useCallback((/** @type {Counter|null} */ c) => {
    counter.current = c
  }, [])
  /** Acaba a sequência, salvo se for a `run`. */
  const endRun = useCallback((/** @type {string|null} */ run = null) => {
    if (agreed.current?.run !== run) agreed.current = null
    setNote(null)
  }, [])

  /**
   * Faz `go` já, se a mudança não põe nenhum voo feito por voar; senão pergunta, e só
   * o faz com «Continuar». `cancel`: o que repõe o mapa. `go` recebe se houve
   * pergunta (também a da mesma sequência): só então a mudança perde marcas. A meio da
   * escrita, com voos feitos, nem se conta nem se faz: fica para o fim (`hold`). Com
   * `rename` pergunta-se sempre, e `go` recebe se a checklist vai para o nome novo.
   */
  const ask = useCallback(
    (
      /** @type {import('../mission/flownLoss.js').AreaChange} */ change,
      /** @type {(asked: boolean, carry?: boolean) => void} */ go,
      /** @type {AskOptions} */ {
        run = null,
        what = null,
        label = null,
        cancel,
        rename = null,
      } = {},
    ) => {
      endRun(run)
      const c = counter.current
      const again = Boolean(c && agreed.current && agreed.current.rows === c.rows)
      const some = Boolean(c && (c.marked > 0 || c.frozen.length > 0))
      if (!rename && (!some || again)) {
        go(again)
        return
      }
      if (gesture.current.typing) {
        gesture.current.held = true
        return
      }
      /** @type {ReturnType<Counter['loss']>} */
      const none = { ...NOTHING, modes: [] }
      const { total, lost, labels, modes, fixed } = some && c ? c.loss(change) : none
      /** A mudança, e os voos feitos que ficam fixos com ela: um só passo do Ctrl+Z. */
      const make = (/** @type {boolean} */ asked, /** @type {boolean|undefined} */ carry) => {
        go(asked || fixed !== undefined, carry)
        if (fixed === undefined) return
        c?.fix(fixed)
        if (fixed) setNote({ n: fixed.flights.length })
      }
      if (!rename && lost === 0) {
        make(false, undefined)
        return
      }
      setQuestion({
        total,
        lost,
        labels,
        modes,
        what,
        label,
        from: gesture.current.from,
        done: gesture.current.done,
        cancel,
        rename,
        go: (carry) => {
          if (run && c) agreed.current = { run, rows: c.rows }
          make(true, carry)
        },
      })
      gesture.current.done = null
    },
    [endRun],
  )

  /** `'carry'`: sim, com a checklist para o nome novo. */
  const answer = (/** @type {boolean|'carry'} */ yes) => {
    setQuestion(null)
    if (yes) question?.go(yes === 'carry')
    else question?.cancel?.()
    question?.done?.()
  }
  // estável, para a geometria não se refazer com cada pergunta
  const guard = useMemo(() => ({ ask, endRun }), [ask, endRun])
  // o que os campos de escrever e o cursor usam (ui/editGesture.js)
  const fields = useMemo(
    () => ({
      /** Aplica a meio da escrita; true se ficou à espera do fim, por haver voos feitos. */
      hold: (/** @type {() => void} */ apply) => {
        const g = gesture.current
        Object.assign(g, { typing: true, held: false })
        try {
          apply()
        } finally {
          g.typing = false
        }
        return g.held
      },
      /** Aplica no fim: respondida a pergunta, o foco volta a `el`, e chama-se `done`. */
      commit: (
        /** @type {HTMLElement|null} */ el,
        /** @type {() => void} */ apply,
        /** @type {(() => void)|undefined} */ done,
      ) => {
        const g = gesture.current
        Object.assign(g, { from: el, done: done ?? null })
        try {
          apply()
        } finally {
          // com a pergunta aberta, é ela que o chama
          g.done?.()
          Object.assign(g, { from: null, done: null })
        }
      },
    }),
    [],
  )
  const dismissNote = useCallback(() => setNote(null), [])
  return { guard, fields, connect, question, answer, note, dismissNote }
}

const boxOf = (/** @type {number[][]|null} */ ring) => {
  if (!ring) return null
  const [xs, ys] = [0, 1].map((k) => ring.map((p) => p[k]))
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/**
 * Liga à pergunta a conta dos voos feitos que uma mudança perde, com a missão de
 * agora: a mesma que o painel planeia (useAreaMission), pelo motor a partir do projecto.
 * Os voos do corredor, da face, da órbita e do circular contam-se à parte, cada modo com o
 * seu plano (otherModesLoss): a aeronave e o sensor são de todos.
 * Fora do relevo carregado conta-se sem ele, como o painel enquanto não chega outro.
 * @param {{connect: (c: Counter|null) => void,
 *   log: {rows: any, plan: any[], marked: number, done: Set<string>}, hw: any,
 *   areaParams: any, geom: any, basesState: any, terrainState: any, area: any,
 *   corridor?: any, face?: any, orbit?: any, circular?: any, modeMemory?: any,
 *   safety?: any, covers?: typeof terrainCoversBox}} o `log`: o registo de voos e os do plano (useFlightLog)
 */
export function useFlownLoss({
  connect,
  log,
  hw,
  areaParams,
  geom,
  basesState,
  terrainState,
  area,
  corridor = null,
  face = null,
  orbit = null,
  circular = null,
  modeMemory = null,
  safety = null,
  covers = terrainCoversBox,
}) {
  const { corridorConfig = null } = corridor ?? {}
  const { faceConfig = null } = face ?? {}
  const { orbitConfig = null } = orbit ?? {}
  const { circularConfig = null } = circular ?? {}
  useEffect(() => {
    const { terrain, terrainFollow } = terrainState
    const { bases, blockBaseState } = basesState
    const { split, tileSel, ring, holes, gridCells, setSplitFields } = geom
    const project = {
      drone: hw.drone,
      payloadTuning: hw.payloadTuning,
      custom: hw.custom,
      missionBattery: hw.missionBattery,
      equipment: hw.equipment,
      params: areaParams.rawParams,
      battery: { usefulMin: hw.batteryMin },
      ring,
      holes,
      cells: gridCells,
      split,
      bases,
      blockBase: blockBaseState.map,
      blockBaseLayout: blockBaseState,
      disabledTiles: [...tileSel.disabled],
      disabledTilesLayout: tileSel,
      terrainFollow,
      // a volta à base conta na divisão por bateria, com zonas a contornar
      safety,
      corridor: corridorConfig,
      face: faceConfig,
      orbit: orbitConfig,
      circular: circularConfig,
    }
    /** O que a Configuração dá a um projecto, e as zonas de descolagem das bases dele. */
    const limitsOf = (/** @type {any} */ next) => {
      const { zoneRadiusM, zoneMaxReliefM, vlosM } = flightLimits(next)
      // as zonas de descolagem medem-se de novo só se o que as dá mudar
      const measured =
        next.bases === bases &&
        zoneRadiusM === hw.zoneConfig.radiusM &&
        zoneMaxReliefM === hw.zoneConfig.maxReliefM
      return {
        zoneRadiusM,
        zoneMaxReliefM,
        vlosM,
        zones: measured
          ? area.zones
          : computeZones(next.bases, {
              elevationAt: terrain.data?.elevationAt ?? null,
              radiusM: zoneRadiusM,
              maxReliefM: zoneMaxReliefM,
            }),
      }
    }
    // só se planeiam os outros modos quando há o que perguntar, e uma vez
    /** @type {ReturnType<typeof otherModesLoss>|null} */
    let counted = null
    const others = () =>
      (counted ??= otherModesLoss({
        rows: log.rows,
        project,
        rowsOf: flightRowsOf,
        memory: modeMemory,
        envFor: (next) => {
          const { zoneRadiusM, zoneMaxReliefM, zones } = limitsOf(next)
          const zoneConfig = { radiusM: zoneRadiusM, maxReliefM: zoneMaxReliefM }
          return { terrain, zoneConfig, zones, wpmlVersion: hw.wpmlVersion }
        },
      }))
    /** @type {Counter} */
    const c = {
      rows: log.rows,
      get marked() {
        return log.marked || others().marked
      },
      frozen: area.fixed?.flights.map((/** @type {{label: string}} */ f) => f.label) ?? [],
      fix: (fixed) =>
        setSplitFields((/** @type {any} */ s) => {
          const { fixedFlights: _old, ...rest } = s
          return fixed ? { ...rest, fixedFlights: fixed } : rest
        }),
      loss: (change) => {
        const own = onlyOwnModes(change)
          ? NOTHING
          : flownDecision(
              {
                ...log,
                frozen: area.fixed?.flights.map((/** @type {{label: string}} */ f) => f.label),
                freeze: () => area.freeze(log.done),
                project,
                rowsOf: flightRowsOf,
                optsFor: (ringThen, next) => ({
                  ...limitsOf(next),
                  // um plano que o painel não calcula sem se confirmar também não se conta
                  denseUpTo: geom.denseUpTo ?? null,
                  terrain:
                    next.terrainFollow.enabled && covers(terrain, boxOf(ringThen))
                      ? terrain.data
                      : null,
                }),
              },
              change,
            )
        const modes = others().loss(change)
        if (modes.length === 0) return { ...own, modes }
        // dos modos a que a mudança não tira voos nenhuns, nada se conta
        const parts = own.lost > 0 ? [own, ...modes] : modes
        const sum = (/** @type {'total'|'lost'} */ k) => parts.reduce((n, p) => n + p[k], 0)
        return { ...own, total: sum('total'), lost: sum('lost'), modes }
      },
    }
    connect(c)
    return () => connect(null)
  }, [
    connect,
    log,
    hw,
    areaParams,
    geom,
    basesState,
    terrainState,
    area,
    corridorConfig,
    faceConfig,
    orbitConfig,
    circularConfig,
    modeMemory,
    safety,
    covers,
  ])
}
