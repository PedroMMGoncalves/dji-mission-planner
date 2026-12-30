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
import {
  flightLimits,
  flownDecision,
  freezeWith,
  onlyOwnModes,
  otherModesLoss,
  rowsKept,
} from '../mission/flownLoss.js'
import { matchFlightLog } from '../mission/flownBlock.js'
import { rowKey } from '../mission/flownMarks.js'
import { OWN_MODES } from '../mission/modeFlights.js'
import { terrainCoversBox } from './useTerrain.js'
import { flightRowsOf } from './useFlightLog.js'

/** Sem quem conte os voos feitos, nada se pergunta. */
export const NO_GUARD = {
  ask: (
    /** @type {any} */ _change,
    /** @type {(asked: boolean) => void} */ go,
    /** @type {AskOptions} */ _options = {},
  ) => go(false),
  watch: (/** @type {() => void} */ act, /** @type {any} */ _back, /** @type {any} */ _what) =>
    act(),
  endRun: () => {},
}

/**
 * @typedef {import('../mission/flownLoss.js').Loss} Loss
 * @typedef {Loss & {mode: string}} ModeLoss
 * @typedef {Loss & {modes: ModeLoss[], fixed?: import('../mission/fixedFlights.js').FixedFlights|null}} Count
 *   a conta de uma mudança: os voos da área e, em `modes`, os dos outros modos
 * @typedef {import('./missionRename.js').Rename} Rename
 * @typedef {Count & {what: string|null, label: string|null, from: HTMLElement|null,
 *   rename?: Rename|null, changed?: boolean, by: Counter|null,
 *   recount: (() => {count: Count, rename: Rename|null})|null,
 *   go: (carry: boolean, count: Count) => void, cancel?: () => void, done?: (() => void)|null}} Question `what`: o que se muda, para a frase
 *   (`flownMarks.what.…`), com `label`, a chave do rótulo do campo; `labels`: os voos da área que se perdem, e `modes` os dos outros modos; `from`: o campo a que o foco volta;
 *   `done`: chamado com qualquer das respostas; `rename`: muda-se o nome, com a checklist preenchida;
 *   `by`: quem contou, e `recount` conta outra vez; `changed`: a lista mudou com a pergunta aberta
 * @typedef {{run?: string|null, what?: string|null, label?: string|null, cancel?: () => void,
 *   rename?: (() => Rename|null)|null, quiet?: boolean}} AskOptions `quiet`: ninguém o pediu (uma
 *   descarga automática): faz-se sem perguntar, e o aviso diz o que se perdeu (useFlownMarks)
 * @typedef {{rows: any, inputs: any[], marked: number, frozen: string[],
 *   loss: (change: import('../mission/flownLoss.js').AreaChange, canFix?: boolean) => Count,
 *   steady: () => Counter,
 *   flown: (rows?: any) => Array<[any, {mode: string, label: string}]>,
 *   kept: (change: import('../mission/flownLoss.js').AreaChange) => Set<any>,
 *   freezeWith: (change: import('../mission/flownLoss.js').AreaChange) =>
 *     import('../mission/fixedFlights.js').FixedFlights|null,
 *   fix: (fixed: import('../mission/fixedFlights.js').FixedFlights|null) => void}} Counter
 *   `frozen`: os rótulos dos voos fixos; `fix`: guarda os que ficam no projecto; `flown`: as linhas
 *   do registo que contam, com o voo de cada uma; `kept`: as que contam com a mudança feita;
 *   `steady`: a conta com o relevo que havia, enquanto se carrega outro e o plano está sem nenhum
 */

/** @type {Count} */
const NOTHING = { total: 0, lost: 0, labels: [], gone: [], modes: [] }

/** As linhas do registo dos voos que uma conta perde. */
const rowsOf = (/** @type {Count} */ count) =>
  [count, ...count.modes].flatMap((part) => part.gone.flatMap((f) => f.rows))

/** A mesma conta só com os voos que `known` ainda não tem: já se respondeu a esses. */
function onlyNew(/** @type {Count} */ count, /** @type {Set<any>} */ known) {
  /** @template {Loss} T @param {T} part @returns {T} */
  const left = (part) => {
    const gone = part.gone.filter((f) => f.rows.some((r) => !known.has(r)))
    return { ...part, gone, lost: gone.length, labels: gone.map((f) => f.label) }
  }
  const modes = count.modes.map(left).filter((m) => m.lost > 0)
  const own = left(count)
  return { ...own, modes, lost: own.lost + modes.reduce((n, m) => n + m.lost, 0) }
}
const sameList = (/** @type {Count} */ a, /** @type {Count} */ b) => {
  const names = (/** @type {Count} */ c) =>
    JSON.stringify([c.labels, c.modes.map((m) => [m.mode, m.labels])])
  return names(a) === names(b)
}

export function useFlownGuard() {
  const [question, setQuestionState] = useState(/** @type {Question|null} */ (null))
  // a mesma, para quem pergunta fora de um render (um relevo que chega)
  const open = useRef(/** @type {Question|null} */ (null))
  const setQuestion = useCallback((/** @type {Question|null} */ q) => {
    open.current = q
    setQuestionState(q)
  }, [])
  // as perguntas que chegaram com outra aberta
  const waiting = useRef(/** @type {Array<[any, (asked: boolean) => void, AskOptions]>} */ ([]))
  // os voos feitos que a última mudança deixou fixos, para se dizer
  const [note, setNote] = useState(/** @type {{n: number}|null} */ (null))
  const counter = useRef(/** @type {Counter|null} */ (null))
  // a sequência (setas seguidas, um campo tecla a tecla) a que já se respondeu
  // «Continuar», com as linhas do registo que então se aceitou perder: as outras voltam a
  // perguntar, e um voo marcado depois também
  const agreed = useRef(/** @type {{run: string, rows: any, gone: Set<any>}|null} */ (null))
  // as linhas que se aceitou perder: o aviso (useFlownMarks) não as repete
  const accepted = useRef(/** @type {Set<any>} */ (new Set()))
  // um Ctrl+Z ou Ctrl+Y acabado de dar: os voos feitos de antes, e o que o anula
  const watched = useRef(
    /** @type {{before: Counter, back: () => void, what: string}|null} */ (null),
  )
  // há voos feitos que contavam e não se sabe se ainda contam (um projecto acabado de abrir):
  // o relevo que chega não os fixa, que o plano de agora pode não ser o que se voou
  const unsettled = useRef(false)
  // o último relevo que chegou sozinho tirou voos feitos
  const relief = useRef(false)
  // quem acompanha a conta depois de cada mudança (useFlownMarks)
  const listener = useRef(/** @type {((c: Counter|null) => void)|null} */ (null))
  const lookNow = useRef(/** @type {(() => void)|null} */ (null))

  // o campo que está a dar a mudança (`from`), e se ainda se está a escrever nele
  const gesture = useRef({
    typing: false,
    held: false,
    from: /** @type {HTMLElement|null} */ (null),
    done: /** @type {(() => void)|null} */ (null),
  })

  /** O que o Ctrl+Z ou o Ctrl+Y tirou, com o plano de agora. @returns {Count} */
  const undoneCount = useCallback(() => {
    const [w, c] = [watched.current, counter.current]
    if (!w || !c) return NOTHING
    const now = new Set(c.flown().map(([row]) => rowKey(row)))
    // pelo registo de agora: anular uma mudança de nome troca também o registo
    const log = w.before.rows === c.rows ? undefined : [...(w.before.rows ?? []), ...(c.rows ?? [])]
    /** @type {Map<string, {mode: string, label: string, rows: any[]}>} */
    const flights = new Map()
    for (const [row, { mode, label }] of w.before.flown(log)) {
      const f = flights.get(`${mode} ${label}`) ?? { mode, label, rows: [] }
      f.rows.push(row)
      flights.set(`${mode} ${label}`, f)
    }
    const part = (/** @type {Array<{label: string, rows: any[]}>} */ all) => {
      const gone = all
        .filter((f) => !f.rows.some((r) => now.has(rowKey(r))))
        .map(({ label, rows }) => ({ label, rows }))
      return { total: all.length, lost: gone.length, labels: gone.map((f) => f.label), gone }
    }
    const ofMode = (/** @type {string} */ mode) =>
      [...flights.values()].filter((f) => f.mode === mode)
    const modes = [...new Set([...flights.values()].map((f) => f.mode))]
      .filter((mode) => mode !== 'area')
      .map((mode) => ({ mode, ...part(ofMode(mode)) }))
      .filter((m) => m.lost > 0)
    return summed(part(ofMode('area')), modes)
  }, [])
  /** Pergunta pelo que o Ctrl+Z acabou de tirar; a área de uma âncora chega um render depois. */
  const settleUndo = useCallback(() => {
    const w = watched.current
    if (!w) return
    const count = undoneCount()
    if (count.lost === 0) {
      if (open.current?.go === NO_GO) setQuestion(null)
      return
    }
    const shown = open.current
    if (shown?.go === NO_GO && sameList(shown, count)) return
    setQuestion({
      ...count,
      ...{ what: w.what, label: null, from: null, by: null, go: NO_GO },
      recount: null,
      cancel: () => {
        watched.current = null
        w.back()
      },
    })
  }, [undoneCount, setQuestion])

  const connect = useCallback(
    (/** @type {Counter|null} */ c) => {
      counter.current = c
      if (c) settleUndo()
      listener.current?.(c)
    },
    [settleUndo],
  )
  /** Acaba a sequência, salvo se for a `run`. */
  const endRun = useCallback((/** @type {string|null} */ run = null) => {
    if (agreed.current?.run !== run) agreed.current = null
    if (!open.current) watched.current = null
    setNote(null)
  }, [])

  /**
   * Faz `act` (o Ctrl+Z ou o Ctrl+Y), e pergunta se com isso algum voo feito deixa de contar.
   * O que um passo repõe só se sabe depois de o fazer: com «Cancelar», `back` volta a pô-lo.
   */
  const watch = useCallback(
    (/** @type {() => void} */ act, /** @type {() => void} */ back, /** @type {string} */ what) => {
      const c = counter.current
      const mine = c?.marked ? { before: c, back, what } : null
      // o passo acaba a sequência, e com ela o que se estava a ver
      act()
      watched.current = mine
      if (!mine) return
      // acabados os renders deste gesto, o que se mudar a seguir já não é dele
      setTimeout(() => {
        if (watched.current === mine && open.current?.go !== NO_GO) watched.current = null
      }, 0)
    },
    [],
  )

  /**
   * Faz `go` já, se a mudança não põe nenhum voo feito por voar; senão pergunta, e só
   * o faz com «Continuar». `cancel`: o que repõe o mapa. `go` recebe se houve
   * pergunta (também a da mesma sequência): só então a mudança perde marcas. Numa sequência
   * volta-se a perguntar só pelos voos a que ainda não se respondeu. A meio da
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
        quiet = false,
      } = {},
    ) => {
      if (open.current && 'terrain' in change) {
        waiting.current.push([change, go, { what, cancel, quiet }])
        return
      }
      endRun(run)
      /** O que se perde agora, sem os voos a que já se respondeu nesta sequência. */
      const terrain = 'terrain' in change
      const live = () => (terrain ? (counter.current?.steady() ?? null) : counter.current)
      const count = () => {
        const c = live()
        const some = Boolean(c && (c.marked > 0 || c.frozen.length > 0))
        const known =
          c && agreed.current && agreed.current.rows === c.rows ? agreed.current.gone : null
        const all = some && c ? c.loss(change, !(terrain && unsettled.current)) : NOTHING
        return { c, by: counter.current, known, all, count: known ? onlyNew(all, known) : all }
      }
      const renaming = rename?.() ?? null
      const c = live()
      if (!renaming && !(c && (c.marked > 0 || c.frozen.length > 0 || agreed.current))) {
        go(false)
        return
      }
      if (gesture.current.typing) {
        gesture.current.held = true
        return
      }
      /** A mudança, e os voos feitos que ficam fixos com ela: um só passo do Ctrl+Z. */
      const make = (
        /** @type {Count} */ { fixed },
        /** @type {boolean} */ asked,
        /** @type {boolean|undefined} */ carry,
      ) => {
        go(asked || fixed !== undefined, carry)
        if (fixed === undefined) return
        counter.current?.fix(fixed)
        if (fixed) setNote({ n: fixed.flights.length })
      }
      const accept = (/** @type {Count} */ all) => {
        for (const row of rowsOf(all)) accepted.current.add(row)
      }
      const first = count()
      if (!renaming && (first.count.lost === 0 || quiet)) {
        if (!quiet) accept(first.all)
        else if (first.all.lost > 0) relief.current = true
        make(first.all, !quiet && Boolean(first.known), undefined)
        return
      }
      setQuestion({
        ...first.count,
        what,
        label,
        from: gesture.current.from,
        done: gesture.current.done,
        cancel,
        rename: renaming,
        by: first.by,
        recount: () => ({ count: count().count, rename: rename?.() ?? null }),
        go: (carry) => {
          const now = sameCase(first.by, counter.current) ? first : count()
          if (run && now.c)
            agreed.current = {
              run,
              rows: now.c.rows,
              gone: new Set([...(now.known ?? []), ...rowsOf(now.all)]),
            }
          accept(now.all)
          make(now.all, true, carry)
        },
      })
      gesture.current.done = null
    },
    [endRun, setQuestion],
  )

  /** `'carry'`: sim, com a checklist para o nome novo. */
  const answer = (/** @type {boolean|'carry'} */ yes) => {
    if (!question) return
    // um voo marcado noutro separador, com a pergunta aberta: mostra-se a lista de agora
    if (yes && question.recount && !sameCase(question.by, counter.current)) {
      const now = question.recount()
      const same =
        sameList(question, now.count) &&
        JSON.stringify(question.rename ?? null) === JSON.stringify(now.rename)
      if (!same && (now.count.lost > 0 || now.rename)) {
        setQuestion({
          ...question,
          ...now.count,
          rename: now.rename,
          by: counter.current,
          changed: true,
        })
        return
      }
    }
    setQuestion(null)
    if (yes) {
      if (question.go === NO_GO) for (const row of rowsOf(question)) accepted.current.add(row)
      watched.current = null
      question.go(yes === 'carry', question)
    } else question.cancel?.()
    question.done?.()
    // a que ficou à espera, já com a missão que esta deixou
    const next = waiting.current.shift()
    if (next) setTimeout(() => ask(...next), 0)
  }
  // estável, para a geometria não se refazer com cada pergunta
  const guard = useMemo(() => ({ ask, watch, endRun }), [ask, watch, endRun])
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
  // para o aviso do que deixou de contar sem se perguntar (useFlownMarks)
  const marks = useMemo(
    () => ({
      /** As linhas que se aceitou perder desde a última conta. */
      accepted: () => [...accepted.current],
      forgetAccepted: () => accepted.current.clear(),
      /** Já se sabe que voos feitos contam? */
      settle: (/** @type {boolean} */ known) => {
        unsettled.current = !known
      },
      byRelief: () => relief.current,
      reliefSeen: () => {
        relief.current = false
      },
      /** Há uma pergunta por responder, ou um Ctrl+Z por contar? */
      busy: () => Boolean(open.current || watched.current),
      follow: (/** @type {((c: Counter|null) => void)|null} */ f) => {
        listener.current = f
      },
      /** Vê já que voos contam, sem esperar pelo fim do gesto: antes de guardar o ficheiro. */
      now: () => lookNow.current?.(),
      onNow: (/** @type {(() => void)|null} */ f) => {
        lookNow.current = f
      },
      /** Fixa os voos feitos, e di-lo. */
      fix: (/** @type {import('../mission/fixedFlights.js').FixedFlights} */ fixed) => {
        counter.current?.fix(fixed)
        setNote({ n: fixed.flights.length })
      },
    }),
    [],
  )
  return { guard, fields, connect, question, answer, note, dismissNote, marks }
}

/** A resposta ao que já está feito (o Ctrl+Z): não há mais nada a fazer. */
const NO_GO = () => {}

/** O que uma missão tem além da área, que muda sem ser pelo relevo. */
const inputsOf = (/** @type {Record<string, any>} */ p) =>
  ['drone', 'custom', 'payloadTuning', 'params', 'missionBattery', 'equipment', 'terrainFollow']
    .concat('safety', OWN_MODES)
    .map((k) => p[k])
const sameInputs = (/** @type {any[]} */ a, /** @type {any[]} */ b) => a.every((v, i) => v === b[i])
/** Duas contas da mesma missão, com o mesmo registo e o mesmo relevo: cada render faz outra. */
export const sameCase = (/** @type {Counter|null} */ a, /** @type {Counter|null} */ b) =>
  a === b || Boolean(a && b && sameInputs(a.inputs, b.inputs))
/** O que muda só com o relevo: o relevo, e as escolhas de blocos, que se refazem com ele. */
const OF_TERRAIN = 3

/** A conta da área com a dos outros modos. */
function summed(/** @type {Loss & {fixed?: any}} */ own, /** @type {ModeLoss[]} */ modes) {
  if (modes.length === 0) return { ...own, modes }
  // dos modos a que a mudança não tira voos nenhuns, nada se conta
  const parts = own.lost > 0 ? [own, ...modes] : modes
  const sum = (/** @type {'total'|'lost'} */ k) => parts.reduce((n, p) => n + p[k], 0)
  return { ...own, total: sum('total'), lost: sum('lost'), modes }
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
  // a última conta com o relevo carregado: enquanto se carrega outro, o plano está sem nenhum
  const steady = useRef(/** @type {Counter|null} */ (null))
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
      const { data } = next.terrain ?? terrain
      const measured =
        next.terrain === undefined &&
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
              elevationAt: data?.elevationAt ?? null,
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
          return {
            terrain: next.terrain ?? terrain,
            zoneConfig,
            zones,
            wpmlVersion: hw.wpmlVersion,
          }
        },
      }))
    const labelsFixed = area.fixed?.flights.map((/** @type {{label: string}} */ f) => f.label)
    const own = {
      ...log,
      frozen: labelsFixed,
      freeze: () => area.freeze(log.done),
      project,
      rowsOf: flightRowsOf,
      optsFor: (/** @type {any} */ ringThen, /** @type {any} */ next) => {
        const then = next.terrain ?? terrain
        return {
          ...limitsOf(next),
          // um plano que o painel não calcula sem se confirmar também não se conta
          denseUpTo: geom.denseUpTo ?? null,
          terrain: next.terrainFollow.enabled && covers(then, boxOf(ringThen)) ? then.data : null,
        }
      },
    }
    const inputs = [
      ...[terrain.data, blockBaseState, tileSel],
      ...[log.rows, ring, holes, gridCells, split, bases, modeMemory, ...inputsOf(project)],
    ]
    /** @type {Counter} */
    const c = {
      rows: log.rows,
      inputs,
      get marked() {
        return log.marked || others().marked
      },
      frozen: labelsFixed ?? [],
      flown: (rows = log.rows) => [
        ...[...matchFlightLog(rows, log.plan).flightOf].map(
          ([row, { label }]) =>
            /** @type {[any, {mode: string, label: string}]} */ ([row, { mode: 'area', label }]),
        ),
        ...others().flown(rows),
      ],
      kept: (change) => new Set([...rowsKept(own, change), ...others().kept(change)]),
      freezeWith: (change) => freezeWith(own, change),
      steady: () => {
        const before = steady.current
        return before && sameInputs(before.inputs.slice(OF_TERRAIN), inputs.slice(OF_TERRAIN))
          ? before
          : c
      },
      fix: (fixed) =>
        setSplitFields((/** @type {any} */ s) => {
          const { fixedFlights: _old, ...rest } = s
          return fixed ? { ...rest, fixedFlights: fixed } : rest
        }),
      loss: (change, canFix = true) => {
        const mine = onlyOwnModes(change)
          ? NOTHING
          : flownDecision(canFix ? own : { ...own, freeze: () => null }, change)
        return summed(mine, others().loss(change))
      },
    }
    if (terrain.status !== 'loading') steady.current = c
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
