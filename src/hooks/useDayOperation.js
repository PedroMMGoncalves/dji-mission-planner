/**
 * A operação do dia: os voos da área com bases pela ordem de voo, os feitos
 * (o registo de voos da checklist de campo, useFlightLog), o painel aberto
 * e o voo em foco no mapa — o seguinte, ou o que o operador pediu com «Ver
 * no mapa» —, com os voos feitos marcados. Só no separador Área, com a área
 * dividida em voos e bases marcadas (as fichas de campo por base).
 */
import { useCallback, useMemo, useState } from 'react'
import { dayFlights } from '../mission/dayPlan.js'
import { flownGround, overFlown } from '../mission/flownGround.js'
import { useFlightLog } from './useFlightLog.js'

export function useDayOperation({ missionName, missionMode, area, sheets, ops, t }) {
  const { blocks, baseLayout } = area
  const { fieldSheets } = sheets
  const flights = useMemo(
    () =>
      missionMode === 'area' && ops.perBlockBases
        ? dayFlights(fieldSheets, baseLayout, blocks)
        : [],
    [missionMode, ops.perBlockBases, fieldSheets, baseLayout, blocks],
  )
  const {
    log,
    done,
    unmatched,
    labelOnly,
    confirm,
    toggle: toggleLog,
    mark: markLog,
  } = useFlightLog({ missionName, blocks, byBlock: baseLayout?.byBlock ?? null })
  const available = flights.length > 0
  const [wanted, setWanted] = useState(false)
  // fora da Área o painel fecha; sem voos (o plano a refazer-se) fica
  // escondido até eles voltarem
  if (wanted && missionMode !== 'area') setWanted(false)
  const open = wanted && available
  // o voo pedido no mapa (null: o seguinte) e um contador, para enquadrar de novo
  const [shown, setShown] = useState({ blockId: /** @type {number|null} */ (null), key: 0 })
  const next = flights.find((f) => !done.has(f.label)) ?? null
  const focus = flights.find((f) => f.blockId === shown.blockId) ?? next
  const show = useCallback((blockId) => setShown((s) => ({ blockId, key: s.key + 1 })), [])
  const setOpen = useCallback((v) => {
    setWanted(v)
    setShown((s) => ({ blockId: null, key: s.key }))
  }, [])
  // marcar um voo devolve o foco do mapa ao seguinte
  const toggle = useCallback(
    (label) => {
      toggleLog(label)
      setShown((s) => ({ blockId: null, key: s.key }))
    },
    [toggleLog],
  )
  const mark = useCallback(
    (label) => {
      markLog(label)
      setShown((s) => ({ blockId: null, key: s.key }))
    },
    [markLog],
  )
  // os voos feitos, para o mapa: os que o painel conta, esteja ele aberto ou não
  const doneIds = useMemo(
    () => flights.filter((f) => done.has(f.label)).map((f) => f.blockId),
    [flights, done],
  )
  // o chão já voado que o plano de agora não tem, e os voos por fazer em cima dele
  const flown = useMemo(() => {
    if (missionMode !== 'area') return null
    const ground = flownGround(unmatched)
    if (ground.length === 0) return null
    const skip = new Set((blocks ?? []).filter((b) => b.calibrationOnly).map((b) => b.id))
    return { ground, over: overFlown(ground, log.plan, { done, skip }) }
  }, [missionMode, unmatched, blocks, log.plan, done])
  // o que o mapa desenha: os voos feitos e, com o painel aberto, o voo em foco (o
  // contorno do bloco, o anel na base e o rótulo)
  const map = useMemo(() => {
    if (!open || !focus)
      return doneIds.length || open || flown ? { focus: null, done: doneIds, flown } : null
    const vars = { base: focus.base.label, flight: focus.label }
    const cal = focus.base.calibration ? 'Cal' : ''
    const text = t(`day.${focus === next ? 'mapNext' : 'mapFlight'}${cal}`, vars)
    return {
      done: doneIds,
      flown,
      focus: {
        blockIds: [focus.blockId],
        // o anel no sítio de onde descola: a base, ou o ponto de calibração
        point: focus.base.point,
        label: done.has(focus.label) ? t('day.mapDone', { text }) : text,
        // só «Ver no mapa» enquadra; o seguinte por omissão fica onde está
        key: shown.blockId == null ? 0 : shown.key,
      },
    }
  }, [open, doneIds, done, flown, focus, next, shown, t])
  return {
    available,
    open,
    setOpen,
    flights,
    done,
    // o registo e o plano, para a pergunta antes de se perderem marcas (useFlownLoss)
    log,
    // registos feitos que não contam: sem voo no plano, ou só com o rótulo
    unmatched,
    labelOnly,
    confirm,
    next,
    focusId: focus?.blockId ?? null,
    show,
    toggle,
    mark,
    // quanto de cada voo por fazer já se voou com outro plano
    over: flown?.over ?? null,
    map,
  }
}
