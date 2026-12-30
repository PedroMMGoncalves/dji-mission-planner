/**
 * Densidade de pontos pretendida (#176), no cartão dos parâmetros de voo de
 * um LiDAR: escreve-se a densidade e o painel propõe a velocidade e o
 * espaçamento que a dão com menos voos. Só entra na missão no botão. O campo ocupa uma
 * coluna da grelha do cartão, vazio até se escrever; a proposta, a linha de baixo.
 */
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { rangeText } from '../i18n/format.js'
import { proposalCost } from '../mission/lidarProposal.js'
import { fileNumber } from '../utils/units.js'
import NumberInput from './NumberInput.jsx'
import { Button } from './ui/Button.jsx'
import { Field, fieldInput } from './ui/Field.jsx'
import { byKeyboard } from './ui/focus.js'
import { Units } from './ui/Units.jsx'

/**
 * @param {{lidar: any, acrossM: number|null, hasArea: boolean}} props `lidar`:
 *   useLidarPlanning; `acrossM`: a largura da faixa, para a sobreposição que a proposta dá
 */
export default function LidarDensity({ lidar, acrossM, hasArea }) {
  const t = useT()
  const { context, propose, apply } = lidar
  // a proposta é a da missão em que se pediu (`context`): se algo mudou
  // entretanto, pede-se outra em vez de a refazer a cada tecla
  const [asked, setAsked] = useState(/** @type {any} */ (null))
  // só o último pedido conta; com um mosaico a conta leva segundos
  const last = useRef(0)
  const fieldRef = useRef(/** @type {HTMLInputElement|null} */ (null))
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
  const below = 'col-span-2 text-xs leading-relaxed'
  return (
    <>
      <Field label={t('lidar.wanted')} unit="pts/m²" help={t('lidar.wantedHelp')} helpAlign="top">
        <NumberInput
          ref={fieldRef}
          className={fieldInput}
          testId="lidar-density-wanted"
          value={asked?.wanted ?? null}
          allowEmpty
          min={1}
          max={100000}
          holdBelow={10}
          // sem plano não há missão para experimentar
          disabled={!context}
          onChange={ask}
        />
      </Field>
      {!hasArea && (
        <p className={`${below} text-slate-400`} data-testid="lidar-density-no-area">
          {t('lidar.noArea')}
        </p>
      )}
      {asked && context && !fresh && (
        <Button
          size="lg"
          className="col-span-2"
          data-testid="lidar-density-again"
          onClick={() => ask(asked.wanted)}
        >
          {t('lidar.again', { d: asked.wanted })}
        </Button>
      )}
      {asked && fresh && !p && (
        <p className={`${below} text-slate-400`} role="status">
          {t('lidar.working')}
        </p>
      )}
      {fresh && p && (
        <p className={`${below} text-slate-300`} data-testid="lidar-density-proposal" role="status">
          <Units>
            {p.error
              ? t(`lidar.error.${p.error}`, { cap: p.capM ?? '', max: p.maxDensity ?? '' })
              : t(p.same ? 'lidar.same' : 'lidar.proposal', {
                  v: fileNumber(p.speed),
                  s: p.spacingM.toFixed(1),
                  pct: Math.round(100 * (1 - p.spacingM / acrossM)),
                  d: Math.round(p.density),
                  min:
                    p.minimum == null
                      ? ''
                      : t('lidar.minimum', {
                          min: rangeText(p.minimum[0], p.minimum[1], Math.round),
                        }),
                  cost: t(cost.key, cost.params),
                })}
          </Units>
          {p.limit && (
            <Units>
              {` ${t(`lidar.limit.${p.limit}`, { w: asked.wanted, v: fileNumber(p.speed) })}`}
            </Units>
          )}
          {p.faster && (
            <>
              {' '}
              <Units>
                {t('lidar.faster', {
                  khz: p.faster.khz,
                  cap: p.faster.capM,
                  v: fileNumber(p.faster.speed),
                  s: p.faster.spacingM.toFixed(1),
                })}
              </Units>
            </>
          )}
        </p>
      )}
      {fresh && p && !p.error && !p.same && (
        <Button
          size="lg"
          className="col-span-2"
          data-testid="lidar-density-apply"
          onClick={(e) => {
            if (byKeyboard(e)) fieldRef.current?.focus()
            apply(p.patch)
            setAsked(null)
          }}
        >
          {t('lidar.apply')}
        </Button>
      )}
    </>
  )
}
