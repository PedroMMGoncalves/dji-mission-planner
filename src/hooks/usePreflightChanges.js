/**
 * O que mudou a partir do preflight, ou sozinho, e se repõe lá: o espaçamento do
 * magnetómetro, que um botão do aviso ajusta ao objectivo («Usar 40 m»), e a versão do
 * WPML, que segue a aeronave (src/mission/wpmlChoice.js). Os voos de antes são os que
 * havia ao carregar no botão; os de depois, os do plano que daí saiu: nada se planeia
 * à parte.
 */
import { useMemo, useState } from 'react'
import { isMagnetometer, magMaxSpacingM } from '../mission/magnetometer.js'

/**
 * @typedef {{from: number, to: number, before: number, after: number|null, epoch: number}} SpacingChange
 *   `after`: null até o plano novo chegar
 */

/**
 * @param {{t: (key: string, vars?: any) => string, hw: any, areaParams: any,
 *   setParam: (key: string, value: any, how?: {then?: () => void}) => void,
 *   area: any, missionMode: string, projectEpoch: number}} o `areaParams`: os de agora;
 *   `setParam`: o que pergunta antes de perder voos feitos (useGuardedSettings)
 */
export function usePreflightChanges({
  t,
  hw,
  areaParams,
  setParam,
  area,
  missionMode,
  projectEpoch,
}) {
  const [change, setChange] = useState(/** @type {SpacingChange|null} */ (null))
  const { params, rawParams } = areaParams
  const spacing = rawParams.manualSpacing
  const flights = area.blocks?.length || (area.planOk ? 1 : 0)
  const isMag = missionMode === 'area' && isMagnetometer(hw.sensor.type)

  // o plano novo faz-se no mesmo render em que o espaçamento entra: guardam-se já os
  // voos dele, para uma mudança seguinte não passar por este toque
  if (change?.after === null && change.to === spacing) setChange({ ...change, after: flights })

  /** O espaçamento que serve o objectivo, ou null se não há nenhum a propor. */
  const wanted = useMemo(() => {
    if (!isMag) return null
    const m = magMaxSpacingM({ objective: params.magObjective, altitudeM: params.altitude })
    return m != null && m < params.manualSpacing ? m : null
  }, [isMag, params.magObjective, params.altitude, params.manualSpacing])

  const applySpacing = () => {
    if (wanted == null) return
    const made = { from: spacing, to: wanted, before: flights, after: null, epoch: projectEpoch }
    setParam('manualSpacing', wanted, { then: () => setChange(made) })
  }

  // a frase é a daquele toque: mudado outra vez o espaçamento ou os voos, sai
  const said =
    change &&
    isMag &&
    change.epoch === projectEpoch &&
    change.to === spacing &&
    (change.after === null || change.after === flights)
      ? change
      : null
  const after = said ? (said.after ?? flights) : 0

  const { wpmlChoice, wpmlVersion, setWpmlVersion } = hw
  const wpmlFrom = wpmlChoice.from
  const changes = []
  if (said) {
    // sem plano (demasiados voos por calcular), só o espaçamento
    const effect =
      after === 0 || said.before === 0
        ? null
        : after === said.before
          ? t('preflight.change.flightsSame', { to: after })
          : after === 1
            ? t('preflight.change.flightsOne', { from: said.before })
            : t('preflight.change.flights', { from: said.before, to: after })
    changes.push({
      key: 'spacing',
      text: [t('preflight.change.spacing', { s: said.to }), effect].filter(Boolean).join(' '),
      action: {
        label: t('preflight.change.undo'),
        onClick: () => setParam('manualSpacing', said.from, { then: () => setChange(null) }),
      },
    })
  }
  if (wpmlFrom)
    changes.push({
      key: 'wpml',
      text: t('preflight.change.wpml', { v: wpmlVersion }),
      action: {
        label: t('preflight.change.restore'),
        onClick: () => setWpmlVersion(wpmlFrom),
      },
    })
  return { changes, spacing: { wanted, apply: applySpacing } }
}
