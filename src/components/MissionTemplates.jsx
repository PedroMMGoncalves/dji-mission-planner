/**
 * Modelos de missão no cartão da aeronave de cada modo (#163, #168): aplicar um modelo (menu), gravar a
 * configuração corrente com um nome e, em «Gerir modelos», exportar,
 * importar e apagar. As perguntas (substituir, apagar) e os avisos abrem
 * aqui mesmo, por baixo dos botões; só um painel de cada vez.
 */
import { useEffect, useRef, useState } from 'react'
import { AIRCRAFT, PAYLOADS, aircraftShortLabel, payloadLabel } from '../data/drones.js'
import { useT } from '../i18n.jsx'
import { batteryLabel } from '../mission/equipment.js'
import { MAX_NAME_LENGTH, cleanTemplateName, templateKey } from '../mission/missionTemplates.js'
import { errorText } from '../utils/appError.js'
import { IconChevronDown, IconClose, IconTrash } from './Icons.jsx'
import { Button, buttonClass, buttonWrap } from './ui/Button.jsx'
import { Field, fieldInput } from './ui/Field.jsx'
import { Menu, useMenu } from './ui/Menu.jsx'

const BOX = 'rounded-[9px] border px-3 py-2.5 text-xs leading-relaxed'
const TONE = {
  info: 'border-[#1D3A55] bg-[#0B1D2E] text-[#C9E6F7]',
  warn: 'border-[#5C4214] bg-[#1C160B] text-[#E9D8AE]',
  error: 'border-[#7A2530] bg-[#2B1215] text-red-200',
  plain: 'border-slate-800 bg-sunken text-slate-300',
}
const SPLIT_KEY = {
  none: 'cp.split.modeNone',
  area: 'cp.split.modeArea',
  lines: 'cp.split.modeLines',
  blocks: 'cp.split.modeBlocks',
  battery: 'cp.split.modeBattery',
  tiles: 'cp.split.modeTiles',
}

const hardware = (drone, t) => {
  const aircraft = AIRCRAFT[drone.aircraftId]
  const name = aircraftShortLabel(aircraft, t)
  return aircraft.payloads.length > 1
    ? `${name} + ${payloadLabel(PAYLOADS[drone.payloadId], t)}`
    : name
}
/** Os números que distinguem um modelo, para a descrição e para o nome proposto. */
const figures = (tpl, t) =>
  tpl.mode ? t(`tpl.figures.${tpl.mode}`, tpl.config) : `${tpl.params.altitude} m`
/** O que distingue um modelo, numa linha: aeronave, números do modo e, na área, a divisão. */
const describe = (tpl, t) =>
  [hardware(tpl.drone, t), figures(tpl, t), tpl.split && t(SPLIT_KEY[tpl.split.mode])]
    .filter(Boolean)
    .join(' · ')

/**
 * Caixa de texto com os botões da resposta por baixo.
 * @param {{tone?: 'info'|'warn'|'error'|'plain', testId?: string, role?: string,
 *   actions?: any, children?: any}} props
 */
function Box({ tone = 'plain', testId, role, actions = null, children = null }) {
  return (
    <div data-testid={testId} role={role} className={`${BOX} ${TONE[tone]}`}>
      {children}
      {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

/** As razões por que uns modelos não se leram. */
function Rejected({ title, errors, t }) {
  if (!errors?.length) return null
  return (
    <div className="mt-1 text-amber-300">
      <p>{title}</p>
      <ul className="list-disc pl-4">
        {errors.slice(0, 5).map((e, i) => (
          <li key={i} className="break-words">
            {errorText(e, t)}
          </li>
        ))}
        {errors.length > 5 && <li>+{errors.length - 5}</li>}
      </ul>
    </div>
  )
}

/**
 * @param {{templates: ReturnType<typeof import('../hooks/useMissionTemplates.js').useMissionTemplates>}} props
 */
export default function MissionTemplates({ templates }) {
  const t = useT()
  const { mode, list, pending, applied, imported, error } = templates
  // na Área e na Geofísica o modelo leva também a divisão e o relevo a seguir
  const ownMode = mode !== 'area' && mode !== 'geo'
  const [open, setOpen] = useState(/** @type {null|'save'|'manage'} */ (null))
  const [name, setName] = useState('')
  // a pergunta do nome repetido, e a chave do modelo que se vai apagar
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(/** @type {string|null} */ (null))
  const [saved, setSaved] = useState(/** @type {string|null} */ (null))
  const fileRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const nameRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const saveRef = useRef(/** @type {HTMLButtonElement|null} */ (null))
  const manageRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  const menu = useMenu({ onOpen: templates.refresh })

  // o painel que abre recebe o foco: o nome proposto, seleccionado, ou a lista
  useEffect(() => {
    if (open === 'save') nameRef.current?.select()
    if (open === 'manage') manageRef.current?.focus()
  }, [open])

  const show = (panel) => {
    templates.clearMessages()
    setAsking(false)
    setDeleting(null)
    setSaved(null)
    setOpen(panel)
  }
  const startSave = () => {
    setName(templates.suggestName((tpl) => `${hardware(tpl.drone, t)} ${figures(tpl, t)}`))
    show('save')
  }
  const closePanel = () => {
    show(null)
    ;(open === 'save' ? saveRef : menu.triggerRef).current?.focus()
  }
  const save = () => {
    const clean = cleanTemplateName(name)
    if (!clean) return
    // `asking`: a pergunta já está à vista, e o botão diz «Substituir»
    const res = templates.save(clean, asking)
    setAsking(res === 'exists')
    if (res !== 'saved') return
    setOpen(null)
    setSaved(clean)
    saveRef.current?.focus()
  }
  const onEscape = (e) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    closePanel()
  }
  const endDelete = () => {
    setDeleting(null)
    manageRef.current?.focus()
  }

  const items = [
    ...list.map((tpl) => ({
      key: templateKey(tpl),
      label: <span className="break-words">{tpl.name}</span>,
      description: describe(tpl, t),
      testId: 'template-apply',
      onSelect: () => {
        show(null)
        templates.apply(tpl)
      },
    })),
    ...(list.length === 0
      ? [
          {
            key: 'none',
            label: t('tpl.none'),
            description: t('tpl.noneHint'),
            disabled: true,
            onSelect: () => {},
          },
        ]
      : []),
    {
      key: 'manage',
      label: t('tpl.manage'),
      description: t('tpl.manageHint'),
      divider: true,
      testId: 'template-manage',
      onSelect: () => show('manage'),
    },
  ]

  return (
    <div
      data-testid="mission-templates"
      role="group"
      aria-label={t('tpl.title')}
      className="flex flex-col gap-2"
    >
      <div className="relative grid grid-cols-2 gap-2">
        <button
          type="button"
          {...menu.triggerProps}
          title={t(ownMode ? `tpl.menuTitle.${mode}` : 'tpl.menuTitle')}
          data-testid="template-menu"
          className={`${buttonClass('secondary', 'md')} ${buttonWrap} gap-1!`}
        >
          {t('tpl.menu')}
          <IconChevronDown className="h-4 w-4 flex-none text-slate-400" />
        </button>
        <button
          ref={saveRef}
          type="button"
          onClick={() => (open === 'save' ? closePanel() : startSave())}
          aria-expanded={open === 'save'}
          title={t(ownMode ? 'tpl.saveTitle.mode' : 'tpl.saveTitle')}
          data-testid="template-save"
          className={`${buttonClass('secondary', 'md')} ${buttonWrap}`}
        >
          {t('tpl.save')}
        </button>
        {/* na coluna, e não por cima dela: o cartão corta o que sai dele, e na
            Face ou na Órbita é baixo de mais para a lista */}
        <Menu
          open={menu.open}
          start={menu.start}
          close={menu.close}
          triggerRef={menu.triggerRef}
          label={t('tpl.menu')}
          items={items}
          tall
          className="static! col-span-2 mt-0! max-h-72 overflow-y-auto shadow-none!"
        />
      </div>

      {open === 'save' && (
        <form
          data-testid="template-save-form"
          className={`${BOX} ${TONE.plain} flex flex-col gap-2`}
          onKeyDown={onEscape}
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <Field label={t('tpl.name')} hint={t(ownMode ? `tpl.nameHint.${mode}` : 'tpl.nameHint')}>
            <input
              ref={nameRef}
              type="text"
              className={fieldInput}
              value={name}
              maxLength={MAX_NAME_LENGTH}
              onChange={(e) => {
                setName(e.target.value)
                setAsking(false)
              }}
            />
          </Field>
          {asking && (
            <p role="alert" className="break-words text-amber-300">
              {t('tpl.exists', { name: cleanTemplateName(name) })}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={!cleanTemplateName(name)}>
              {t(asking ? 'tpl.replace' : 'tpl.saveNow')}
            </Button>
            <Button variant="ghost" onClick={closePanel}>
              {t('tpl.cancel')}
            </Button>
          </div>
        </form>
      )}

      {open === 'manage' && (
        <div
          ref={manageRef}
          tabIndex={-1}
          role="group"
          aria-label={t('tpl.manage')}
          data-testid="template-manager"
          onKeyDown={onEscape}
          className={`${BOX} ${TONE.plain} outline-hidden`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-100">{t('tpl.manage')}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('tpl.close')}
              title={t('tpl.close')}
              onClick={closePanel}
            >
              <IconClose className="h-4 w-4" />
            </Button>
          </div>
          {templates.corrupt && <p className="text-amber-300">{t('tpl.corrupt')}</p>}
          {list.length === 0 && <p>{t('tpl.none')}</p>}
          <ul className="max-h-64 divide-y divide-slate-800 overflow-y-auto">
            {list.map((tpl) => {
              const key = templateKey(tpl)
              return (
                <li key={key} data-testid="template-row" className="py-1.5">
                  {deleting === key ? (
                    // com chave: os botões da linha não passam a ser estes
                    <div key="ask" className="flex flex-wrap items-center gap-2">
                      <p role="alert" className="w-full break-words">
                        {t('tpl.deleteAsk', { name: tpl.name })}
                      </p>
                      <Button
                        variant="dangerSolid"
                        onClick={() => {
                          templates.remove(tpl)
                          endDelete()
                        }}
                      >
                        {t('tpl.delete')}
                      </Button>
                      <Button variant="ghost" autoFocus onClick={endDelete}>
                        {t('tpl.cancel')}
                      </Button>
                    </div>
                  ) : (
                    <div key="row" className="flex items-center gap-1">
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-[13px] font-medium text-slate-100">
                          {tpl.name}
                        </span>
                        <span className="block text-slate-400">{describe(tpl, t)}</span>
                      </span>
                      <Button
                        variant="ghost"
                        className="px-2!"
                        aria-label={t('tpl.exportName', { name: tpl.name })}
                        onClick={() => templates.exportOne(tpl)}
                      >
                        {t('tpl.export')}
                      </Button>
                      <Button
                        variant="danger"
                        size="icon"
                        className="flex-none"
                        aria-label={t('tpl.deleteName', { name: tpl.name })}
                        title={t('tpl.delete')}
                        onClick={() => {
                          templates.clearMessages()
                          setDeleting(key)
                        }}
                      >
                        <IconTrash className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <Rejected title={t('tpl.unread')} errors={templates.unread} t={t} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button onClick={() => fileRef.current?.click()}>{t('tpl.import')}</Button>
            <Button
              onClick={templates.exportAll}
              disabled={templates.total === 0}
              title={t('tpl.exportAllTitle')}
            >
              {t('tpl.exportAll', { n: templates.total })}
            </Button>
          </div>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        data-testid="template-file"
        onChange={(e) => {
          templates.importFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {pending && (
        <Box
          tone="warn"
          role="alert"
          testId="template-conflict"
          actions={
            <>
              <Button onClick={() => templates.resolvePending('replace')}>
                {t('tpl.replace')}
              </Button>
              <Button onClick={() => templates.resolvePending('both')}>{t('tpl.keepBoth')}</Button>
              <Button variant="ghost" onClick={() => templates.resolvePending(null)}>
                {t('tpl.cancel')}
              </Button>
            </>
          }
        >
          <p className="break-words">
            {t('tpl.conflict', { names: pending.conflicts.map((c) => c.name).join(', ') })}
          </p>
        </Box>
      )}
      {error && (
        <Box tone="error" role="alert" testId="template-error">
          <p className="break-words">{errorText(error, t)}</p>
        </Box>
      )}
      <div role="status" className="flex flex-col gap-2 empty:hidden">
        {saved && (
          <Box tone="info" testId="template-saved">
            <p className="break-words">{t('tpl.saved', { name: saved })}</p>
          </Box>
        )}
        {imported && (
          <Box tone={imported.rejected.length ? 'warn' : 'info'} testId="template-imported">
            <p>
              {t('tpl.imported', { n: imported.n })}{' '}
              {imported.same > 0 && `${t('tpl.importedSame', { n: imported.same })} `}
              {imported.others.length > 0 &&
                t('tpl.otherModes', {
                  list: imported.others.map(([m, n]) => `${t(`mode.${m}`)} ${n}`).join(', '),
                })}
            </p>
            <Rejected title={t('tpl.rejected')} errors={imported.rejected} t={t} />
          </Box>
        )}
        {templates.undone && (
          <Box
            tone="info"
            testId="template-undone"
            actions={<Button onClick={templates.redo}>{t('tpl.redo')}</Button>}
          >
            <p className="break-words">{t('tpl.undone', { name: templates.undone.name })}</p>
          </Box>
        )}
        {applied && (
          <Box
            tone={applied.missingBattery ? 'warn' : 'info'}
            testId="template-applied"
            actions={
              <>
                {templates.canUndo && <Button onClick={templates.undo}>{t('tpl.undo')}</Button>}
                <Button variant="ghost" onClick={templates.dismissApplied}>
                  {t('tpl.close')}
                </Button>
              </>
            }
          >
            <p className="break-words">{t('tpl.applied', { name: applied.name })}</p>
            {ownMode && <p>{t(`tpl.check.${mode}`)}</p>}
            {applied.missingBattery && (
              <p className="mt-1">
                {t(ownMode ? 'tpl.batteryMissing.mode' : 'tpl.batteryMissing', {
                  battery: batteryLabel(applied.missingBattery, t),
                })}
              </p>
            )}
          </Box>
        )}
      </div>
    </div>
  )
}
