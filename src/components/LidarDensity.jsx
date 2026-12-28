/**
 * Densidade de pontos pretendida (#176), no cartão dos parâmetros de voo de
 * um LiDAR: escreve-se a densidade e o painel propõe a velocidade e o
 * espaçamento que a dão com menos voos. Só entra na missão no botão.
 */
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { proposalCost } from '../mission/lidarProposal.js'
import NumberInput from './NumberInput.jsx'
import { Button } from './ui/Button.jsx'
import { Field, fieldInput } from './ui/Field.jsx'

/** @param {{lidar: any, density: any}} props `lidar`: useLidarPlanning */
export default function LidarDensity({ lidar, density }) {
  const t = useT()
  const { context, propose, apply } = lidar
  // a proposta é a da missão em que se pediu (`context`): se algo mudou
  // entretanto, pede-se outra em vez de a refazer a cada tecla
  const [asked, setAsked] = useState(/** @type {any} */ (null))
  // só o último pedido conta; com um mosaico a conta leva segundos
  const last = useRef(0)
  useEffect(
    () => () => {
      last.current += 1
    },
    [context],
  )
  const ask = async (wanted) => {
    const id = ++last.current
    setAsked(wanted ? { wanted, context, p: null } : null)
    if (!wanted) return
    const result = await propose(wanted, () => last.current !== id)
    if (last.current === id) setAsked({ wanted, context, p: result })
  }
  const p = asked?.p
  const fresh = asked?.context === context
  const cost = p && !p.error ? proposalCost(p) : null
  return (
    <div className="flex flex-col gap-2.5" data-testid="lidar-density">
      <Field label={t('lidar.wanted')} unit="pts/m²" help={t('lidar.wantedHelp')}>
        <NumberInput
          className={fieldInput}
          testId="lidar-density-wanted"
          value={asked?.wanted ?? null}
          placeholder={String(Math.round(density.mean))}
          allowEmpty
          min={1}
          max={100000}
          holdBelow={10}
          onChange={ask}
        />
      </Field>
      {asked && !fresh && (
        <Button data-testid="lidar-density-again" onClick={() => ask(asked.wanted)}>
          {t('lidar.again', { d: asked.wanted })}
        </Button>
      )}
      {asked && fresh && !p && (
        <p className="text-xs leading-relaxed text-slate-400" role="status">
          {t('lidar.working')}
        </p>
      )}
      {fresh && p && (
        <p
          className="text-xs leading-relaxed text-slate-300"
          data-testid="lidar-density-proposal"
          role="status"
        >
          {p.error
            ? t(`lidar.error.${p.error}`, { cap: p.capM ?? '', max: p.maxDensity ?? '' })
            : t(p.same ? 'lidar.same' : 'lidar.proposal', {
                v: p.speed.toFixed(1),
                s: p.spacingM.toFixed(1),
                d: Math.round(p.density),
                cost: t(cost.key, cost.params),
              })}
          {p.limit && ` ${t(`lidar.limit.${p.limit}`, { w: asked.wanted, v: p.speed.toFixed(1) })}`}
          {p.faster && (
            <>
              {' '}
              {t('lidar.faster', {
                khz: p.faster.khz,
                cap: p.faster.capM,
                v: p.faster.speed.toFixed(1),
                s: p.faster.spacingM.toFixed(1),
              })}
            </>
          )}
        </p>
      )}
      {fresh && p && !p.error && !p.same && (
        <Button
          data-testid="lidar-density-apply"
          onClick={() => {
            apply(p.patch)
            setAsked(null)
          }}
        >
          {t('lidar.apply')}
        </Button>
      )}
    </div>
  )
}
