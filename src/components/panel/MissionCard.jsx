// Cartão 1 do painel da área: missão (nome, projecto, aeronave e sensor).
import { useState } from 'react'
import {
  PAYLOADS,
  aircraftLabel,
  aircraftOfKind,
  payloadDesc,
  payloadLabel,
  payloadPositionFor,
  withPayloadPosition,
} from '../../data/drones.js'
import { notesSince } from '../../data/versionNotes.js'
import { MISSION_NAME_MAX } from '../../mission/missionName.js'
import { versionBefore } from '../../mission/project.js'
import { errorText } from '../../utils/appError.js'
import { tCount } from '../../i18n/format.js'
import { droneForAircraft, payloadPositionOptions } from '../AircraftPicker.jsx'
import { SelectChevron, selectInput } from '../Cards.jsx'
import { IconReset } from '../Icons.jsx'
import MissionTemplates from '../MissionTemplates.jsx'
import NumberInput from '../NumberInput.jsx'
import { Button, buttonClass } from '../ui/Button.jsx'
import { Field, fieldInput } from '../ui/Field.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Section } from '../ui/Section.jsx'
import { Switch } from '../ui/Switch.jsx'
import { BOX, SMALL } from '../ui/boxes.js'
import { useHeldEdit } from '../ui/editGesture.js'
import LidarPhotos from './LidarPhotos.jsx'
import { correctedField } from './correctedField.js'

/** O que se diz da divisão de um projecto anterior (projectMigration.js, `divisionNote`). */
const DIVISION_TEXT = {
  dropped: 'cards.divisionDropped',
  redone: 'cards.divisionRedone',
  linked: 'cards.divisionLinked',
}

/** O nome da missão: com voos feitos só muda ao sair do campo ou com Enter. */
function MissionName({ t, name, onChange }) {
  const [draft, setDraft] = useState(/** @type {string|null} */ (null))
  const held = useHeldEdit()
  const finish = (/** @type {HTMLInputElement} */ el) => {
    setDraft(null)
    held.end(el)
  }
  return (
    <input
      type="text"
      className={fieldInput}
      value={draft ?? name}
      maxLength={MISSION_NAME_MAX}
      onChange={(e) => {
        const text = e.target.value
        setDraft(text)
        held.during(() => onChange(text))
      }}
      onBlur={(e) => finish(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        // não chega à pergunta que isto pode abrir (AskDialog)
        e.preventDefault()
        finish(e.currentTarget)
      }}
      placeholder={t('cp.mission.namePlaceholder')}
    />
  )
}

/** Uma nota sobre o projecto que se abriu, até ser dispensada. */
function OpenedNote({ t, testId, onDismiss, children }) {
  return (
    <div data-testid={testId} className={`${SMALL} ${BOX.warn}`}>
      {children}
      <button
        type="button"
        onClick={onDismiss}
        className={`${buttonClass('secondary', 'sm')} mt-2`}
      >
        {t('cards.versionNoteClose')}
      </button>
    </div>
  )
}

/**
 * Cartão 1 do painel: o nome e o projecto da missão, os modelos, a aeronave e o sensor.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   lang: string,
 *   sec: Function,
 *   missionSummary: any,
 *   isCustom: boolean,
 *   more: (...args: any[]) => any,
 *   missionName: string,
 *   setMissionName: (...args: any[]) => any,
 *   onProjectExport: (...args: any[]) => any,
 *   projectFileRef: any,
 *   onProjectImport: (...args: any[]) => any,
 *   onProjectReset: () => void,
 *   choicesNote: any,
 *   onDismissChoicesNote: (...args: any[]) => any,
 *   divisionNote: 'dropped'|'redone'|'linked'|null,
 *   onDismissDivisionNote: (...args: any[]) => any,
 *   corrected: import('../../mission/projectMigration.js').CorrectedField[],
 *   onDismissCorrected: (...args: any[]) => any,
 *   fileLog?: any,
 *   projectVersion: any,
 *   onDismissVersionNote: (...args: any[]) => any,
 *   projectError: any,
 *   templates: any,
 *   drone: any,
 *   setDrone: (...args: any[]) => any,
 *   geo: boolean,
 *   kindPayloads: any,
 *   aircraft: any,
 *   payload: any,
 *   lensMm: number|null,
 *   onLens: (mm: number) => any,
 *   effectiveFov: any,
 *   onEffectiveFov: (...args: any[]) => any,
 *   acquisition: any,
 *   onAcquisition: (...args: any[]) => any,
 *   isMag: boolean,
 *   pair: any,
 *   presets: any,
 *   params: any,
 *   setParam: (key: string, value: any) => any,
 *   speed: number,
 *   speedRange: {min: number, max: number},
 *   onApplyPreset: (...args: any[]) => any,
 * }} props
 */
export default function MissionCard({
  t,
  lang,
  sec,
  missionSummary,
  isCustom,
  more,
  missionName,
  setMissionName,
  onProjectExport,
  projectFileRef,
  onProjectImport,
  onProjectReset,
  choicesNote,
  onDismissChoicesNote,
  divisionNote,
  onDismissDivisionNote,
  corrected,
  onDismissCorrected,
  fileLog = null,
  projectVersion,
  onDismissVersionNote,
  projectError,
  templates,
  drone,
  setDrone,
  geo,
  kindPayloads,
  aircraft,
  payload,
  lensMm,
  onLens,
  effectiveFov,
  onEffectiveFov,
  acquisition,
  onAcquisition,
  isMag,
  pair,
  presets,
  params,
  setParam,
  speed,
  speedRange,
  onApplyPreset,
}) {
  return (
    <Section
      n={1}
      title={t('cards.mission')}
      summary={missionSummary}
      summaryOpen
      testId="card-missao"
      {...sec('missao')}
      more={isCustom ? more('missao', t('cards.moreAircraft')) : null}
    >
      <Field
        label={t('cards.missionName')}
        help={
          <>
            {t('cp.mission.nameHintA')} (<span className="font-mono">.kml</span> /{' '}
            <span className="font-mono">.kmz</span>) {t('cp.mission.nameHintB')}
          </>
        }
      >
        <MissionName t={t} name={missionName} onChange={setMissionName} />
      </Field>
      <Help about={t('cards.project')} text={t('cp.mission.autosave')}>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onProjectExport}
            title={t('cp.mission.saveTitle')}
            className={`${buttonClass('secondary', 'md')} px-2!`}
          >
            {t('cp.mission.save')}
          </button>
          <button
            type="button"
            onClick={() => projectFileRef.current?.click()}
            title={t('cp.mission.openTitle')}
            className={`${buttonClass('secondary', 'md')} px-2!`}
          >
            {t('cp.mission.open')}
          </button>
          <input
            ref={projectFileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              onProjectImport(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          {/* o mesmo do menu do projecto, no cabeçalho: pergunta antes */}
          <Button
            variant="danger"
            size="sm"
            className="col-span-2 -ml-2.5 justify-self-start"
            icon={<IconReset />}
            onClick={onProjectReset}
            title={t('reset.openHint')}
            data-testid="project-reset"
          >
            {t('reset.open')}
          </Button>
        </div>
      </Help>
      {/* por baixo do botão que o provocou, e não depois das notas do projecto aberto */}
      {projectError && (
        <Notice tone="error" testId="project-error">
          {errorText(projectError, t)}
        </Notice>
      )}
      {choicesNote && (
        <OpenedNote t={t} testId="project-choices-note" onDismiss={onDismissChoicesNote}>
          <p>{t('cards.choicesNote')}</p>
        </OpenedNote>
      )}
      {divisionNote && (
        <OpenedNote t={t} testId="project-division-note" onDismiss={onDismissDivisionNote}>
          <p>{t(DIVISION_TEXT[divisionNote] ?? DIVISION_TEXT.redone)}</p>
        </OpenedNote>
      )}
      {corrected.length > 0 && (
        <OpenedNote t={t} testId="project-corrected-note" onDismiss={onDismissCorrected}>
          <p>{t('cards.corrected')}</p>
          <ul className="mt-1 list-disc pl-4 break-words">
            {corrected.map((c) => {
              const { name, change } = correctedField(c, t)
              return (
                <li key={c.field} title={c.field}>
                  {name ?? <span className="font-mono">{c.field}</span>}
                  {change && `: ${change}`}
                </li>
              )
            })}
          </ul>
        </OpenedNote>
      )}
      {fileLog?.brought && (
        <OpenedNote t={t} testId="project-log-note" onDismiss={fileLog.dismiss}>
          <p>
            {tCount(t, 'fileLog.brought', fileLog.brought.flights, { n: fileLog.brought.flights })}
          </p>
        </OpenedNote>
      )}
      {projectVersion && (
        <div data-testid="project-version-note" className={`${SMALL} ${BOX.warn}`}>
          <p className="font-semibold text-amber-300">
            {projectVersion.saved
              ? t('cards.versionNote', { v: projectVersion.saved, now: projectVersion.now })
              : t('cards.versionNoteOld', { now: projectVersion.now })}
          </p>
          <ul className="mt-1 list-disc pl-4">
            {notesSince(projectVersion.saved, versionBefore).flatMap((n) =>
              (lang === 'en' ? n.en : n.pt).map((txt, i) => (
                <li key={`${n.version}-${i}`}>{txt}</li>
              )),
            )}
          </ul>
          <p className="mt-1">{t('cards.versionNoteHint')}</p>
          {onDismissVersionNote && (
            <button
              type="button"
              onClick={onDismissVersionNote}
              className={`${buttonClass('secondary', 'sm')} mt-2`}
            >
              {t('cards.versionNoteClose')}
            </button>
          )}
        </div>
      )}
      <MissionTemplates templates={templates} />
      <div className="border-t border-slate-800" />
      <Field label={t('cards.aircraft')} unit={<SelectChevron />}>
        <select
          className={selectInput}
          value={drone.aircraftId}
          // keep the payload when the new aircraft also mounts it
          onChange={(e) => setDrone(droneForAircraft(drone, e.target.value))}
        >
          {aircraftOfKind(geo).map((a) => (
            <option key={a.id} value={a.id}>
              {aircraftLabel(a, t)}
            </option>
          ))}
        </select>
      </Field>
      {/* na «Geofísica» o sensor fica sempre à vista, mesmo sendo o único */}
      {(kindPayloads.length > 1 || geo) && (
        <Field label={t('cp.drone.payload')} unit={<SelectChevron />}>
          <select
            className={selectInput}
            value={drone.payloadId}
            data-testid="area-payload"
            onChange={(e) => setDrone({ ...drone, payloadId: e.target.value })}
          >
            {kindPayloads.map((pid) => (
              <option key={pid} value={pid}>
                {payloadLabel(PAYLOADS[pid], t)}
              </option>
            ))}
          </select>
        </Field>
      )}
      {payload.lenses && onLens && (
        <Field label={t('cp.drone.lens')} unit={<SelectChevron />} hint={t('cp.drone.lensHint')}>
          <select
            className={selectInput}
            data-testid="payload-lens"
            value={String(lensMm)}
            onChange={(e) => onLens(Number(e.target.value))}
          >
            {payload.lenses.map((mm) => (
              <option key={mm} value={mm}>
                {`${mm} mm`}
              </option>
            ))}
          </select>
        </Field>
      )}
      {/* o suporte onde o payload está montado: só com mais do que um (M300, própria) */}
      {aircraft.payloadPositions.length > 1 && (
        <Field
          label={t('cp.drone.position')}
          unit={<SelectChevron />}
          hint={t('cp.drone.positionHint')}
        >
          <select
            className={selectInput}
            data-testid="payload-position"
            value={String(payloadPositionFor(aircraft, drone.payloadPositionIndex))}
            onChange={(e) => setDrone(withPayloadPosition(drone, Number(e.target.value)))}
          >
            {payloadPositionOptions(aircraft, t)}
          </select>
        </Field>
      )}
      {payload.type === 'camera' && (
        <p className="-mt-1 text-xs leading-relaxed text-slate-400">
          {t('cp.drone.specs', {
            camera: payloadDesc(payload, t),
            w: payload.sensorWidth,
            h: payload.sensorHeight,
            focal: lensMm ?? payload.focalLength,
            payload: payload.payloadLabel,
          })}
        </p>
      )}
      {payload.type === 'lidar' && (
        <>
          <p className="-mt-1 text-xs leading-relaxed text-slate-400">
            {t('cp.drone.lidarSpecs', {
              desc: payloadDesc(payload, t),
              fov: payload.fov,
              agl: payload.maxAglM ?? '—',
            })}
          </p>
          {/* o FOV de trabalho, sozinho na gaveta, veio para a secção */}
          <div className="flex items-start gap-3">
            <Field
              label={t('cp.drone.effectiveFov')}
              unit="°"
              help={t('cp.drone.effectiveFovHint')}
              className="flex-1"
            >
              <NumberInput
                className={fieldInput}
                value={effectiveFov ?? payload.fov}
                min={5}
                max={payload.fov}
                step={0.1}
                onChange={onEffectiveFov}
              />
            </Field>
            {effectiveFov != null && (
              <Button
                onClick={() => onEffectiveFov(payload.fov)}
                title={t('cp.drone.effectiveFovResetTitle', { fov: payload.fov })}
                size="field"
                className="mt-[22px]"
              >
                {t('cp.drone.effectiveFovReset')}
              </Button>
            )}
          </div>
        </>
      )}
      {acquisition && onAcquisition && (
        <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3" data-testid="lidar-acquisition">
          <Field label={t('cp.acq.rate')} unit={<SelectChevron />}>
            <select
              className={selectInput}
              data-testid="acq-rate"
              value={String(acquisition.rateKhz)}
              onChange={(e) => onAcquisition({ rateKhz: Number(e.target.value) })}
            >
              {payload.acquisition.rates.map((r) => (
                <option key={r.khz} value={r.khz}>
                  {t('cp.acq.rateOption', { khz: r.khz, agl: r.maxAglM })}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('cp.acq.returns')} unit={<SelectChevron />}>
            <select
              className={selectInput}
              data-testid="acq-returns"
              value={String(acquisition.returns)}
              onChange={(e) => onAcquisition({ returns: Number(e.target.value) })}
            >
              {acquisition.returnsAllowed.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('cp.acq.scan')} unit={<SelectChevron />} className="col-span-2">
            <select
              className={selectInput}
              value={acquisition.scanMode}
              onChange={(e) => onAcquisition({ scanMode: e.target.value })}
            >
              {payload.acquisition.scanModes.map((m) => (
                <option key={m} value={m}>
                  {t(`cp.acq.scan.${m}`)}
                </option>
              ))}
            </select>
          </Field>
          <LidarPhotos
            t={t}
            sizes={payload.acquisition.photoSizes}
            size={acquisition.photoSize}
            onSize={(photoSize) => onAcquisition({ photoSize })}
            params={params}
            setParam={setParam}
            speed={speed}
            speedRange={speedRange}
          />
          <div className="col-span-2">
            <Switch
              label={t('cp.acq.imu')}
              checked={acquisition.imuCalibration}
              onChange={(on) => onAcquisition({ imuCalibration: on })}
            />
          </div>
          <Help about={t('cp.acq.title')} text={t('cp.acq.help')} className="col-span-2 -mt-1">
            <p className="text-xs leading-relaxed text-slate-300">
              {t('cp.acq.hint', { agl: acquisition.maxAglM })}
            </p>
          </Help>
        </div>
      )}
      {isMag && (
        <p className="-mt-1 text-xs leading-relaxed text-slate-400" data-testid="mag-specs">
          {t('cp.mag.specs', { desc: payloadDesc(payload, t) })}{' '}
          {pair.standIn &&
            t(pair.flown ? 'cp.mag.standInFlown' : 'cp.mag.standInUnflown', {
              standIn: pair.standIn,
            })}
        </p>
      )}
      {pair.blocked && (
        <Notice tone="error" testId="pair-blocked">
          {t('preflight.pair-blocked', {
            aircraft: aircraftLabel(aircraft, t),
            payload: payloadLabel(payload, t),
          })}
        </Notice>
      )}
      <Switch
        label={t('cp.drone.rtk')}
        help={t('cp.drone.rtkHint')}
        checked={drone.rtk === true}
        onChange={(on) => setDrone({ ...drone, rtk: on })}
      />
      {presets?.length > 0 &&
        (() => {
          const activeId =
            presets.find((p) => Object.entries(p.values).every(([k, v]) => params[k] === v))?.id ??
            ''
          const chosen = presets.find((p) => p.id === activeId)
          return (
            <Field
              label={t('cp.preset.label')}
              unit={<SelectChevron />}
              helpAlign="top"
              help={chosen ? (chosen.desc[lang] ?? chosen.desc.pt) : t('cp.preset.hint')}
            >
              <select
                className={selectInput}
                value={activeId}
                onChange={(e) => {
                  if (e.target.value) onApplyPreset(e.target.value)
                }}
              >
                <option value="">{t('cp.preset.custom')}</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name[lang] ?? p.name.pt}
                  </option>
                ))}
              </select>
            </Field>
          )
        })()}
    </Section>
  )
}
