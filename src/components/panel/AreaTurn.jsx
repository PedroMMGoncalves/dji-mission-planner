// Cartão 2 do painel da área: rodar a área inteira por um ângulo escrito (#274).
import { useState } from 'react'
import { turnOf } from '../../mission/angles.js'
import NumberInput from '../NumberInput.jsx'
import { Button } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'

/**
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   onRotate: (deg: number) => void,
 * }} props
 */
export default function AreaTurn({ t, onRotate }) {
  const [deg, setDeg] = useState(0)
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
      data-testid="area-turn"
      onKeyDown={(e) => {
        const el = /** @type {HTMLInputElement} */ (e.target)
        // Enter no campo roda por ele, sem esperar que o valor chegue ao estado
        if (e.key !== 'Enter' || el.type !== 'number' || el.value === '') return
        e.preventDefault()
        onRotate(turnOf(Number(el.value)))
      }}
    >
      <Field label={t('cp.area.turn')} unit="°" help={t('cp.area.turnHelp')}>
        <NumberInput
          className={fieldInput}
          value={deg}
          min={-180}
          max={180}
          wrap={turnOf}
          onChange={setDeg}
        />
      </Field>
      <Button size="field" disabled={deg === 0} onClick={() => onRotate(deg)}>
        {t('cp.area.turnApply')}
      </Button>
    </div>
  )
}
