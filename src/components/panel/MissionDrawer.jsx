// Gaveta do cartão 1 do painel da área: o sensor e os valores declarados da aeronave própria.
import { useState } from 'react'
import { payloadLabel } from '../../data/drones.js'
import { Drawer, DrawerGroup } from '../Cards.jsx'
import DeclaredEnums from '../DeclaredEnums.jsx'
import NumberInput from '../NumberInput.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Segmented } from '../ui/Segmented.jsx'

/**
 * Gaveta do cartão 1: só com a aeronave própria, o sensor e o que ela declara no KMZ.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   d: any,
 *   isCustom: boolean,
 *   payload: any,
 *   custom: any,
 *   setCustom: (...args: any[]) => any,
 *   declared: any,
 *   aircraft: any,
 * }} props
 */
export default function MissionDrawer({
  t,
  d,
  isCustom,
  payload,
  custom,
  setCustom,
  declared,
  aircraft,
}) {
  // só um projecto antigo traz o sensor próprio como LiDAR: enquanto ele estiver aberto,
  // também se pode voltar atrás depois de o passar a câmara
  const [hadLidar, setHadLidar] = useState(false)
  const lidar = isCustom && custom.mode === 'lidar'
  if (lidar && !hadLidar) setHadLidar(true)
  if (!isCustom && hadLidar) setHadLidar(false)
  return (
    <Drawer id="missao" n={1} title={t('cards.mission')} {...d.drawer('missao')}>
      {isCustom && (
        <DrawerGroup title={t('cards.sensor')} summary={payloadLabel(payload, t)}>
          {(lidar || hadLidar) && (
            <Segmented
              label={t('cards.sensorKind')}
              value={custom.mode}
              onChange={(v) => setCustom({ ...custom, mode: v })}
              options={[
                { value: 'camera', label: t('cp.drone.camera') },
                { value: 'lidar', label: t('cp.drone.lidar') },
              ]}
            />
          )}
          {custom.mode === 'camera' && (
            <p className="text-xs text-slate-400">{t('cp.drone.opticsDefault')}</p>
          )}
          {custom.mode === 'camera' ? (
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label={t('cp.drone.sensorWidth')} unit="mm">
                <NumberInput
                  className={fieldInput}
                  value={custom.sensorWidth}
                  step={0.1}
                  min={1}
                  onChange={(v) => setCustom({ ...custom, sensorWidth: v })}
                />
              </Field>
              <Field label={t('cp.drone.sensorHeight')} unit="mm">
                <NumberInput
                  className={fieldInput}
                  value={custom.sensorHeight}
                  step={0.1}
                  min={1}
                  onChange={(v) => setCustom({ ...custom, sensorHeight: v })}
                />
              </Field>
              <Field label={t('cp.drone.focalLength')} unit="mm">
                <NumberInput
                  className={fieldInput}
                  value={custom.focalLength}
                  step={0.1}
                  min={1}
                  onChange={(v) => setCustom({ ...custom, focalLength: v })}
                />
              </Field>
              <Field label={t('cp.drone.imageWidth')} unit="px">
                <NumberInput
                  className={fieldInput}
                  value={custom.imageWidth}
                  min={100}
                  onChange={(v) => setCustom({ ...custom, imageWidth: v })}
                />
              </Field>
            </div>
          ) : (
            <Field label={t('cp.drone.fov')} unit="°" className="w-40">
              <NumberInput
                className={fieldInput}
                value={custom.fov}
                min={1}
                max={179}
                onChange={(v) => setCustom({ ...custom, fov: v })}
              />
            </Field>
          )}
        </DrawerGroup>
      )}
      {isCustom && (
        <DrawerGroup
          title={t('cp.drone.declares')}
          summary={
            declared.ok
              ? [declared.aircraftName, declared.payloadName].filter(Boolean).join(' + ')
              : t('cp.drone.declaresMissing')
          }
          testId="drawer-declares"
        >
          <DeclaredEnums
            aircraft={aircraft}
            payload={payload}
            custom={custom}
            setCustom={setCustom}
          />
        </DrawerGroup>
      )}
    </Drawer>
  )
}
