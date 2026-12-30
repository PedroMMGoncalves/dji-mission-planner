/**
 * Os voos feitos que deixam de contar sem ninguém o ter pedido. A pergunta (useFlownGuard) é
 * para o que se faz com a missão à vista; a Configuração mudada com outra missão aberta, ou o
 * relevo que chega sozinho, não passam por ela. Aqui guarda-se no projecto quais contavam
 * (mission/flownMarks.js) e, acabado cada gesto e com o relevo carregado, vê-se se ainda contam.
 *
 * Se foi a Configuração e os voos se podem fixar, ficam como se voaram; os que se perdem na
 * mesma dizem-se num aviso, com o porquê e o que os repõe.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  changedLimits,
  flownRowsByKey,
  lostMarks,
  namedFlights,
  planLimits,
  rowKey,
  withLimits,
} from '../mission/flownMarks.js'
import { defaultEquipment } from '../mission/equipment.js'
import { SETTLE_MS } from '../mission/limits/interface.js'
import { sameValue } from './areaGeometry/history.js'
import { sameCase } from './useFlownGuard.js'

/**
 * @typedef {import('../mission/flownMarks.js').PlanLimits} PlanLimits
 * @typedef {{flights: import('../mission/flownMarks.js').NamedFlight[],
 *   why: 'limits'|'dem'|'relief'|'other', back?: Partial<PlanLimits>, now?: PlanLimits,
 *   dem?: string}} LostNotice `back`: os valores da Configuração que os repõem, e `now` os de
 *   agora; `dem`: o ficheiro de relevo com que o projecto se gravou; `relief`: chegou outro
 */

/** A Configuração de fábrica: a que se supõe num projecto que não diz com qual se planeou. */
const factoryLimits = (/** @type {string} */ aircraftId) =>
  planLimits(defaultEquipment(), aircraftId)

/**
 * @param {{marks: ReturnType<typeof import('./useFlownGuard.js').useFlownGuard>['marks'],
 *   held: import('../mission/flownMarks.js').FlownMarks|null, setHeld: (v: any) => void,
 *   hw: any, setEquipment: (eq: any) => void, settled: boolean,
 *   missingDem: string|null, epoch: number, delayMs?: number}} o `held`: os que contavam, como o projecto os
 *   guarda; `settled`: o relevo carregado já é o da missão; `missingDem`: o ficheiro de relevo
 *   do projecto, se não é o que está carregado; `epoch`: outro número a cada projecto aberto
 */
export function useFlownMarks({
  marks,
  held,
  setHeld,
  hw,
  setEquipment,
  settled,
  missingDem = null,
  epoch,
  delayMs = SETTLE_MS,
}) {
  const [notice, setNotice] = useState(/** @type {LostNotice|null} */ (null))
  const { equipment, drone } = hw
  const now = useMemo(() => planLimits(equipment, drone.aircraftId), [equipment, drone.aircraftId])
  const live = useRef(/** @type {any} */ ({}))
  const latest = useRef(/** @type {import('./useFlownGuard.js').Counter|null} */ (null))
  const looked = useRef(
    /** @type {{c: import('./useFlownGuard.js').Counter, seen: any[]}|null} */ (null),
  )
  // as linhas que já se viram neste projecto: as outras são marcas novas
  const known = useRef(/** @type {{epoch: number, keys: Set<string>}|null} */ (null))
  const timer = useRef(/** @type {any} */ (null))

  /** A mudança que punha a Configuração com esses valores. */
  const changeTo = (/** @type {Partial<PlanLimits>} */ limits) => ({
    equipment: withLimits(live.current.equipment, live.current.aircraftId, limits),
  })

  const look = useCallback(() => {
    const c = latest.current
    const { held: had, settled: ready, now: limits, missingDem: dem, aircraftId } = live.current
    if (!c || marks.busy()) return
    // um render sem nada mudado (o rato no mapa) não se conta outra vez
    const { epoch: opened } = live.current
    const seen = [opened, had, limits, dem, ready]
    const last = looked.current
    if (last && sameCase(last.c, c) && seen.every((v, i) => v === last.seen[i])) return
    looked.current = { c, seen }
    const rows = flownRowsByKey(c.rows)
    const keep = (/** @type {any} */ next) => {
      if (!sameValue(next, had)) setHeld(next)
    }
    const old = known.current?.epoch === opened ? known.current.keys : null
    known.current = { epoch: opened, keys: new Set(rows.keys()) }
    if (!ready) {
      // sem o relevo não se sabe o que se perdeu, mas um voo marcado agora fica guardado: se
      // o relevo que chegar lhe tirar a marca, diz-se
      const fresh = old ? [...rows.keys()].filter((k) => !old.has(k)) : []
      if (fresh.length === 0) return
      const counted = new Set(c.flown().map(([row]) => row))
      const add = fresh.filter((k) => counted.has(rows.get(k)))
      if (add.length > 0)
        keep({
          flights: [...new Set([...(had?.flights ?? []), ...add])],
          limits: had?.limits ?? limits,
        })
      return
    }
    const say = (/** @type {LostNotice|null} */ n) =>
      setNotice((was) => (sameValue(was, n) ? was : n))
    if (rows.size === 0) {
      marks.settle(true)
      keep(null)
      say(null)
      return
    }
    const counted = new Set(c.flown().map(([row]) => row))
    const accepted = new Set(marks.accepted().map(rowKey))
    const flown = [...rows].filter(([, row]) => counted.has(row)).map(([k]) => k)
    // sem o campo (uma versão anterior), só se supõe o que se consegue explicar
    const before = (had?.flights ?? [...rows.keys()]).filter(
      (/** @type {string} */ k) => !accepted.has(k),
    )
    const lost = lostMarks(before, rows, counted)
    /** Os que se repõem com esses valores. */
    const backWith = (/** @type {Partial<PlanLimits>} */ l) => {
      const kept = c.kept(changeTo(l))
      return lost.filter((k) => kept.has(rows.get(k)))
    }
    /** @type {{limits: Partial<PlanLimits>, keys: string[]}|null} */
    let best = null
    if (lost.length > 0)
      for (const l of changedLimits(had?.limits ?? factoryLimits(aircraftId), limits)) {
        const keys = backWith(l)
        if (keys.length > (best?.keys.length ?? 0)) best = { limits: l, keys }
      }
    if (best) {
      const fixed = c.freezeWith(changeTo(best.limits))
      const kept = fixed && c.kept({ split: { fixedFlights: fixed } })
      if (kept && kept.size > counted.size && [...counted].every((r) => kept.has(r))) {
        marks.fix(fixed)
        return
      }
    }
    marks.forgetAccepted()
    if (lost.length === 0 || !(had || best || dem)) {
      marks.reliefSeen()
      marks.settle(true)
      // vazia, e não null, que é um projecto sem o campo: aí supunham-se todos
      keep({ flights: flown, limits })
      say(null)
      return
    }
    marks.settle(false)
    // ficam no projecto, com a Configuração de então, para se dizer outra vez ao reabrir
    keep({
      flights: [...new Set([...before.filter((k) => rows.has(k)), ...flown])],
      limits: had?.limits ?? { ...limits, ...best?.limits },
    })
    say({
      flights: namedFlights(best?.keys ?? lost, rows),
      .../** @type {any} */ (
        best
          ? { why: 'limits', back: best.limits, now: limits }
          : dem
            ? { why: 'dem', dem }
            : { why: marks.byRelief() ? 'relief' : 'other' }
      ),
    })
  }, [marks, setHeld])

  /** Acabado de mexer, vê-se; a conta dos outros modos não cabe em cada tecla. */
  const later = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(look, delayMs)
  }, [look, delayMs])

  useEffect(() => {
    live.current = {
      ...{ held, settled, now, missingDem, epoch, equipment },
      aircraftId: drone.aircraftId,
    }
    later()
  }, [held, settled, now, missingDem, epoch, equipment, drone.aircraftId, later])
  // um projecto acabado de abrir: até se ver, não se sabe se os voos feitos contam
  useEffect(() => {
    marks.settle(false)
    marks.reliefSeen()
  }, [epoch, marks])
  useEffect(() => {
    marks.follow((c) => {
      latest.current = c
      if (c) later()
    })
    marks.onNow(look)
    return () => {
      marks.follow(null)
      marks.onNow(null)
      clearTimeout(timer.current)
    }
  }, [marks, later, look])

  /** Fica-se com os que contam: o aviso não volta. */
  const dismiss = () => {
    setNotice(null)
    const c = latest.current
    if (!c) return
    const flights = c.flown().map(([row]) => rowKey(row))
    setHeld({ flights, limits: now })
  }
  /** Volta a pôr na Configuração os valores com que se planeou. */
  const restore = () => {
    if (notice?.back) setEquipment(changeTo(notice.back).equipment)
  }
  return { notice, dismiss, restore }
}
