/**
 * As baterias da divisão em voos (#177), para o cartão 4: o uso das baterias
 * no plano de agora, o mínimo da área e a comparação das divisões. A conta do
 * mínimo pede um plano sem divisão e corre depois de se parar de mexer; a
 * comparação planeia cada divisão pelo motor da aplicação e só corre a pedido,
 * uma divisão de cada vez, para a página responder entre elas. As contas estão
 * em src/mission/batteryPlan.js.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { batteryUse, comparableModes, planSplit, projectMinimum } from '../mission/batteryPlan.js'
import { isLineSurvey } from '../mission/magnetometer.js'
import { blocksAsBattery } from '../mission/plannedSplit.js'
import { SETTLE_MS } from '../mission/limits/interface.js'

export function useSplitBatteries({ hw, areaParams, geom, terrainState, area, bases, active }) {
  const { drone, payloadTuning, custom, batteryMin, vlosM, zoneConfig, sensor } = hw
  const { rawParams } = areaParams
  const { ring, holes, gridCells, split, tileSel, disabledTiles, activeCells } = geom
  const { planOk, blocks, baseLayout, zones } = area
  // com o seguimento de terreno, os voos da comparação contam o relevo como os
  // do plano (#178); o mínimo fica em planta, que é sempre menos
  const { terrainFollow, terrainCovers } = terrainState
  const terrain = terrainFollow.enabled && terrainCovers ? terrainState.terrain.data : null
  const measured = isLineSurvey(sensor.type)
  const mode = split.mode

  // tudo o que o plano lê, menos a divisão escolhida: mudá-la não apaga a comparação
  const splitKey = JSON.stringify({ ...split, mode: 'none' })
  const project = useMemo(
    () => ({
      drone,
      payloadTuning,
      custom,
      params: rawParams,
      battery: { usefulMin: batteryMin },
      ring,
      holes,
      cells: gridCells,
      bases,
      split: JSON.parse(splitKey),
    }),
    [drone, payloadTuning, custom, rawParams, batteryMin, ring, holes, gridCells, bases, splitKey],
  )
  const ctx = useMemo(
    () => ({ zoneRadiusM: zoneConfig.radiusM, vlosM, zones }),
    [zoneConfig.radiusM, vlosM, zones],
  )
  const hasPlan = Boolean(planOk)

  /* ------------------------------ mínimo ------------------------------ */
  const off = disabledTiles?.size > 0 && activeCells ? activeCells : null
  const minKey = useMemo(() => ({ project, ctx, off }), [project, ctx, off])
  const [minimum, setMinimum] = useState(() => ({
    key: /** @type {any} */ (null),
    value: /** @type {import('../mission/batteryPlan.js').Minimum|null} */ (null),
  }))
  const wanted = active && hasPlan && !measured
  useEffect(() => {
    if (!wanted) return undefined
    const id = setTimeout(() => {
      const value = projectMinimum(minKey.project, { ...minKey.ctx, activeCells: minKey.off })
      setMinimum({ key: minKey, value })
    }, SETTLE_MS)
    return () => clearTimeout(id)
  }, [wanted, minKey])

  /* ---------------------------- comparação ---------------------------- */
  const selection = tileSel.disabled.size > 0 ? tileSel : null
  const cmpKey = useMemo(
    () => ({
      project: { ...project, terrainFollow },
      ctx: { ...ctx, terrain },
      selection,
    }),
    [project, ctx, selection, terrain, terrainFollow],
  )
  const [cmp, setCmp] = useState(() => ({
    key: /** @type {any} */ (null),
    modes: /** @type {string[]} */ ([]),
    rows: /** @type {Record<string, ReturnType<typeof planSplit>>} */ ({}),
  }))
  const runRef = useRef(/** @type {ReturnType<typeof setTimeout>|null} */ (null))
  const stop = useCallback(() => {
    if (runRef.current) clearTimeout(runRef.current)
    runRef.current = null
  }, [])
  // o que mudou deixa a comparação sem efeito; a que estiver a correr pára
  useEffect(() => stop, [stop, cmpKey])
  const sameBlocks = blocksAsBattery(split, { lineSurvey: measured, gridCells })
  const compare = useCallback(() => {
    stop()
    const modes = comparableModes(sensor.type, mode, { sameBlocks })
    setCmp({ key: cmpKey, modes, rows: {} })
    const step = (i) => {
      if (i >= modes.length) {
        runRef.current = null
        return
      }
      const row = planSplit(cmpKey.project, modes[i], {
        ...cmpKey.ctx,
        tileSel: cmpKey.selection,
      })
      setCmp((c) => (c.key === cmpKey ? { ...c, rows: { ...c.rows, [modes[i]]: row } } : c))
      runRef.current = setTimeout(() => step(i + 1), 0)
    }
    runRef.current = setTimeout(() => step(0), 30)
  }, [stop, sensor.type, mode, sameBlocks, cmpKey])

  const usableS = batteryMin > 0 ? batteryMin * 60 * (1 - (split.reservePct || 0) / 100) : 0
  const areaHa = planOk?.stats?.areaHa ?? null
  const use = useMemo(
    () => batteryUse(blocks, baseLayout?.byBlock, usableS, areaHa),
    [blocks, baseLayout, usableS, areaHa],
  )
  const fresh = cmp.key === cmpKey && hasPlan
  // as de agora: a escolhida depois de comparar entra com os números do plano, e
  // «Blocos» sai quando deixa de o ser
  const shown = comparableModes(sensor.type, mode, { sameBlocks }).filter(
    (m) => cmp.modes.includes(m) || (m === mode && use),
  )
  return {
    use,
    areaHa,
    measured,
    minimum: wanted && minimum.key === minKey ? minimum.value : null,
    cellsOff: Boolean(off),
    canCompare: hasPlan && !gridCells,
    compare,
    comparing: fresh && cmp.modes.some((m) => !cmp.rows[m]),
    // a divisão em uso com os números do plano que está no ecrã
    comparison: fresh
      ? shown.map((m) =>
          m === mode && use
            ? { mode: m, error: null, use }
            : (cmp.rows[m] ?? { mode: m, error: null, use: null }),
        )
      : null,
  }
}
