/**
 * A pergunta antes de uma mudança da geometria que ponha por voar voos marcados
 * feitos (#279): um toque numa pega da área, a meio da campanha, apagava as marcas
 * sem se dar por isso.
 *
 * A geometria (useAreaGeometry) vem antes do plano e do registo de voos, que é quem
 * sabe quantos se perdem: `useFlownGuard` tem a pergunta e passa-se a ela;
 * `useFlownLoss`, depois do plano, liga-lhe a conta.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flownLoss } from '../mission/flownLoss.js'
import { terrainCoversBox } from './useTerrain.js'

/**
 * @typedef {{total: number, lost: number, go: () => void, cancel?: () => void}} Question
 * @typedef {{rows: any, loss: (change: import('../mission/flownLoss.js').AreaChange) =>
 *   {total: number, lost: number}}} Counter
 */

export function useFlownGuard() {
  const [question, setQuestion] = useState(/** @type {Question|null} */ (null))
  const counter = useRef(/** @type {Counter|null} */ (null))
  // a sequência (setas seguidas, um campo tecla a tecla) a que já se respondeu
  // «Continuar», com o registo de voos desse momento: um voo marcado depois volta a
  // perguntar
  const agreed = useRef(/** @type {{run: string, rows: any}|null} */ (null))

  const connect = useCallback((/** @type {Counter|null} */ c) => {
    counter.current = c
  }, [])
  /** Acaba a sequência, salvo se for a `run`. */
  const endRun = useCallback((/** @type {string|null} */ run = null) => {
    if (agreed.current?.run !== run) agreed.current = null
  }, [])

  /**
   * Faz `go` já, se a mudança não põe nenhum voo feito por voar; senão pergunta, e só
   * o faz com «Continuar». `cancel`: o que repõe o mapa.
   */
  const ask = useCallback(
    (
      /** @type {import('../mission/flownLoss.js').AreaChange} */ change,
      /** @type {() => void} */ go,
      /** @type {{run?: string|null, cancel?: () => void}} */ { run = null, cancel } = {},
    ) => {
      endRun(run)
      const c = counter.current
      if (!c || (agreed.current && agreed.current.rows === c.rows)) {
        go()
        return
      }
      const { total, lost } = c.loss(change)
      if (lost === 0) {
        go()
        return
      }
      setQuestion({
        total,
        lost,
        cancel,
        go: () => {
          if (run) agreed.current = { run, rows: c.rows }
          go()
        },
      })
    },
    [endRun],
  )

  const answer = (/** @type {boolean} */ yes) => {
    setQuestion(null)
    if (yes) question?.go()
    else question?.cancel?.()
  }
  // estável, para a geometria não se refazer com cada pergunta
  const guard = useMemo(() => ({ ask, endRun }), [ask, endRun])
  return { guard, connect, question, answer }
}

const boxOf = (/** @type {number[][]|null} */ ring) => {
  if (!ring) return null
  const [xs, ys] = [0, 1].map((k) => ring.map((p) => p[k]))
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/**
 * Liga à pergunta a conta dos voos feitos que uma mudança perde, com a missão de
 * agora: a mesma que o painel planeia (useAreaMission), pelo motor a partir do projecto.
 * Fora do relevo carregado conta-se sem ele, como o painel enquanto não chega outro.
 * @param {{connect: (c: Counter|null) => void, log: {rows: any, plan: any[]}, hw: any,
 *   areaParams: any, geom: any, basesState: any, terrainState: any, area: any,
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
  safety = null,
  covers = terrainCoversBox,
}) {
  useEffect(() => {
    const { terrain, terrainFollow } = terrainState
    const { bases, blockBaseState } = basesState
    const { split, tileSel, ring, holes, gridCells } = geom
    connect({
      rows: log.rows,
      loss: (change) =>
        flownLoss(
          {
            ...log,
            project: {
              drone: hw.drone,
              payloadTuning: hw.payloadTuning,
              custom: hw.custom,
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
            },
            optsFor: (next) => ({
              zoneRadiusM: hw.zoneConfig.radiusM,
              zoneMaxReliefM: hw.zoneConfig.maxReliefM,
              vlosM: hw.vlosM,
              zones: area.zones,
              terrain: terrainFollow.enabled && covers(terrain, boxOf(next)) ? terrain.data : null,
            }),
          },
          change,
        ),
    })
    return () => connect(null)
  }, [connect, log, hw, areaParams, geom, basesState, terrainState, area, safety, covers])
}
