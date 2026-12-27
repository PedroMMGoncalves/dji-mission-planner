import { useState } from 'react'
import { useT } from '../i18n.jsx'
import {
  DECLARED_AIRCRAFT,
  DECLARED_CAMERAS,
  customEnumsStatus,
  declareEnums,
  declaredEntry,
} from '../data/drones.js'
import NumberInput from './NumberInput.jsx'
import { Note, Select } from './ModePanel.jsx'
import { Button } from './ui/Button.jsx'
import { Field, fieldInput } from './ui/Field.jsx'

const isEnum = (v) => Number.isInteger(v) && v >= 0
/** Um enum é inteiro: com casas decimais, o projecto reabria sem ele. */
const whole = (v) => (v == null ? null : Math.round(v))

/**
 * Uma escolha pelo nome (a lista da DJI) ou, em «Outra», pelos dois números
 * que vão para o ficheiro. Vazia enquanto não se escolhe: não há omissão.
 */
function DeclaredSelect({ label, list, value, sub, testId, enumLabel, subLabel, onPick }) {
  const t = useT()
  const entry = declaredEntry(list, value, sub)
  // «Outra» fica escolhida mesmo antes de haver número escrito
  const [other, setOther] = useState(false)
  const isOther = other || (isEnum(value) && !entry)
  const selected = isOther ? 'other' : (entry?.id ?? '')
  return (
    <div className="flex flex-col gap-2">
      <Select
        label={label}
        value={selected}
        testId={testId}
        onChange={(id) => {
          if (id === 'other') {
            setOther(true)
            return
          }
          setOther(false)
          const e = list.find((x) => x.id === id)
          onPick(e ? { value: e.value, sub: e.sub } : { value: null, sub: null })
        }}
      >
        <option value="">{t('cp.drone.declareChoose')}</option>
        {list.map((e) => (
          <option key={e.id} value={e.id}>
            {`${e.label} (${e.value}/${e.sub})`}
          </option>
        ))}
        <option value="other">{t('cp.drone.declareOther')}</option>
      </Select>
      {isOther && (
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label={enumLabel}>
            <NumberInput
              className={fieldInput}
              value={value}
              min={0}
              allowEmpty
              onChange={(v) => onPick({ value: whole(v), sub: isEnum(sub) ? sub : 0 })}
            />
          </Field>
          <Field label={subLabel}>
            <NumberInput
              className={fieldInput}
              value={isEnum(sub) ? sub : 0}
              min={0}
              onChange={(v) => onPick({ value, sub: whole(v) })}
            />
          </Field>
        </div>
      )}
    </div>
  )
}

/**
 * «O que o KMZ declara»: a aeronave e a câmara que o Pilot 2 mostra ao
 * abrir a missão, quando o payload (e a aeronave) são «Personalizado». Não
 * há omissão — eram o M300 RTK e a Zenmuse P1, num grupo fechado, e uma
 * missão exportada assim abria no comando com eles. A exportação fica
 * bloqueada (preflight e fronteira do exportador) até se escolher; um
 * projecto de uma versão anterior fica por confirmar.
 * @param {{aircraft: {id: string}, payload: {type: string},
 *   custom: Record<string, any>, setCustom: (c: any) => void}} props
 */
export default function DeclaredEnums({ aircraft, payload, custom, setCustom }) {
  const t = useT()
  const status = customEnumsStatus(aircraft, payload, custom)
  if (!status) return null
  const { needsAircraft } = status
  const pending = !status.ok && status.aircraftSet && status.payloadSet
  return (
    <div data-testid="declared-enums" className="flex flex-col gap-3">
      <Note tone={status.ok ? 'neutral' : 'warn'} testId="declared-enums-note">
        {t('cp.drone.declaresHint')}
      </Note>
      {needsAircraft && (
        <DeclaredSelect
          label={t('cp.drone.declaredAircraft')}
          list={DECLARED_AIRCRAFT}
          value={custom.droneEnumValue}
          sub={custom.droneSubEnumValue}
          testId="declared-aircraft"
          enumLabel="droneEnumValue"
          subLabel="droneSubEnumValue"
          onPick={({ value, sub }) =>
            setCustom(
              declareEnums(
                custom,
                { droneEnumValue: value, droneSubEnumValue: sub },
                needsAircraft,
              ),
            )
          }
        />
      )}
      <DeclaredSelect
        label={t('cp.drone.declaredCamera')}
        list={DECLARED_CAMERAS}
        value={custom.payloadEnumValue}
        sub={custom.payloadSubEnumValue}
        testId="declared-camera"
        enumLabel="payloadEnumValue"
        subLabel="payloadSubEnumValue"
        onPick={({ value, sub }) =>
          setCustom(
            declareEnums(
              custom,
              { payloadEnumValue: value, payloadSubEnumValue: sub },
              needsAircraft,
            ),
          )
        }
      />
      {pending && (
        <>
          <Note tone="warn" testId="declared-enums-pending">
            {t('cp.drone.declaresPending')}
          </Note>
          <Button
            data-testid="declared-enums-confirm"
            onClick={() => setCustom(declareEnums(custom, {}, needsAircraft))}
          >
            {t('cp.drone.declaresConfirm')}
          </Button>
        </>
      )}
    </div>
  )
}
