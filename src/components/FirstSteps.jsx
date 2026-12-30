import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { CARD, FOCUS, ICON_BUTTON, Icon, PILL, useToggleFocus } from './MapOverlay.jsx'

const HIDDEN_KEY = 'dji-mission-planner:firstSteps:hidden'

/**
 * O estado do guia: à vista ou escondido (a escolha fica neste aparelho), a
 * lista toda ou só o passo actual, os passos opcionais que se saltaram em
 * cada modo e os valores por omissão que o operador confirmou (guarda-se o
 * valor: a confirmação cai quando ele muda).
 * O que se saltou e confirmou é do projecto (`epoch`, useProjectSession):
 * aberto outro, ou reposto tudo, o guia recomeça, e desfazer trá-lo de volta.
 * Vive em quem o mostra, porque o guia muda de sítio quando a área entra.
 */
export function useGuide(epoch = 0) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) !== '1'
    } catch {
      return true
    }
  })
  const [expanded, setExpanded] = useState(false)
  const [skipped, setSkipped] = useState(
    /** @type {Record<number, Record<string, string[]>>} */ ({}),
  )
  const [confirmed, setConfirmed] = useState(
    /** @type {Record<number, Record<string, string>>} */ ({}),
  )
  const mine = skipped[epoch] ?? {}
  return {
    open,
    setOpen: (v) => {
      setOpen(v)
      try {
        localStorage.setItem(HIDDEN_KEY, v ? '0' : '1')
      } catch {
        /* sem armazenamento: fica só nesta sessão */
      }
    },
    expanded,
    setExpanded,
    skipped: mine,
    skip: (mode, key) =>
      setSkipped((s) => ({ ...s, [epoch]: { ...mine, [mode]: [...(mine[mode] ?? []), key] } })),
    confirmed: confirmed[epoch] ?? {},
    confirm: (key, value) =>
      setConfirmed((c) => ({ ...c, [epoch]: { ...c[epoch], [key]: value } })),
  }
}

const ACTION = `flex-none rounded-md bg-sky-400/15 px-[7px] py-1 text-[12.5px] font-medium text-sky-200 transition-colors hover:bg-sky-400/25 ${FOCUS}`
const LINK = `flex-none rounded-md px-2 py-1 text-[12.5px] font-medium text-sky-300 transition-colors hover:bg-slate-800 ${FOCUS}`
const CHECK = 'M20 6 9 17l-5-5'

/** O marcador de um passo: feito com um visto, o actual cheio, os outros vazios. */
function Marker({ step }) {
  const tone = step.done
    ? 'border-emerald-400 bg-emerald-400/10 text-emerald-300'
    : step.current
      ? 'border-sky-400 bg-sky-400/10'
      : 'border-slate-700 bg-slate-950'
  return (
    <span
      aria-hidden="true"
      className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 ${tone}`}
    >
      {step.done && <Icon d={CHECK} size={12} sw={3} />}
      {step.current && <span className="h-2 w-2 rounded-full bg-sky-400" />}
    </span>
  )
}

/** O texto `suffix` do passo: o do modo, ou o comum a todos. */
function stepSay(t, step, suffix, vars = {}) {
  const own = `guide.${step.text}.${suffix}`
  const text = t(own, vars)
  return text === own ? t(`guide.${step.key}.${suffix}`, vars) : text
}

/** O texto de um passo, pela nota que a missão lhe dá; sem área, as maneiras de a fazer. */
function StepText({ step }) {
  const t = useT()
  const { note, vars } = step
  if (step.text === 'area' && note === 'todo') {
    const lead = (s) => <strong className="font-semibold text-slate-100">{s}</strong>
    return (
      <div className="mt-2 flex flex-col gap-1.5 text-[12.5px] leading-normal text-slate-200">
        <div>
          {lead(`${t('cp.area.polygon')}:`)} {t('guide.s1Polygon')}
        </div>
        <div>
          {lead(`${t('cp.area.rect')}:`)} {t('guide.s1Rect')}
        </div>
        <div>
          {lead(`${t('cp.area.square')}:`)} {t('guide.s1Square')}
        </div>
        <div className="text-slate-300">{t('guide.s1Import')}</div>
      </div>
    )
  }
  // as palavras que entram na frase, na língua da interface
  const words = { ...vars }
  if (vars.objective) words.objective = t(`guide.obj.${vars.objective}`)
  if (vars.side) words.side = t(`guide.side.${vars.side}`)
  return (
    <div className="mt-1 text-[12.5px] leading-normal text-slate-300">
      {note === 'blocked'
        ? tCount(t, 'guide.export.blocked', vars.n, vars)
        : stepSay(t, step, note, words)}
    </div>
  )
}

/** O número do passo e em que ponto está: «Passo 5 · agora · opcional». */
function stepStatus(step, n, t) {
  if (step.done) return t('guide.stepDone', { n })
  if (step.current) return t(step.optional ? 'guide.nowOptional' : 'guide.now', { n })
  return t(step.optional ? 'guide.stepOptional' : 'guide.step', { n })
}

/**
 * Primeiros passos (#162, #167), em todos os modos, da página vazia ao
 * ficheiro exportado. Os passos e os vistos vêm da missão (`guide`,
 * src/mission/guide.js) e o que os botões fazem de useMissionGuide; aqui só
 * se desenham. Sem geometria é um cartão: na Área por baixo da barra de
 * desenho, a apontar para ela; nos outros modos, que desenham pelo painel,
 * no canto e com o botão de desenhar. Com geometria (`compact`) é uma linha com o passo actual, na coluna da direita do mapa, que se abre na
 * lista toda. Esconde-se no ✕ e fica um botão no mesmo sítio para o
 * reabrir. Some enquanto se desenha, para não tapar os cliques; ao marcar
 * a base ou a calibração fica só a instrução, que os deixa passar.
 */
export default function FirstSteps({
  guide,
  ui,
  mode,
  missionMode,
  compact = false,
  cardRef = null,
  actions: act,
  onShowPreflight,
}) {
  const t = useT()
  const { ref: toggleRef, mark: markToggle } = useToggleFocus(ui.open)
  const { steps, current, n, total, finished } = guide
  const demRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  // a lista aberta mostra logo o passo actual, que num ecrã baixo ficava abaixo do corte
  const listRef = useRef(/** @type {HTMLOListElement|null} */ (null))
  useEffect(() => {
    if (ui.expanded)
      listRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [ui.expanded, current?.key])

  if (mode !== 'idle') {
    const picking = { magcal: 'calibration', base: 'base', takeoff: 'base' }[mode]
    if (!compact || !ui.open || !picking) return null
    return (
      <div
        role="status"
        data-testid="first-steps-picking"
        className={`pointer-events-none w-72 flex-none px-3 py-2 text-[12.5px] leading-snug ${CARD}`}
      >
        {t(`guide.${picking}.picking`)}
      </div>
    )
  }

  const change = (v) => {
    markToggle()
    ui.setOpen(v)
  }
  // só a Área tem a barra de desenho sobre o mapa
  const inArea = missionMode === 'area'
  const place = compact
    ? 'pointer-events-auto flex-none'
    : `absolute left-[72px] z-1000 ${inArea ? 'top-[72px]' : 'top-4'}`
  const count = finished ? t('guide.finished') : t('guide.count', { n, total })
  if (!ui.open)
    return (
      <div ref={cardRef} className={place}>
        <button
          type="button"
          ref={toggleRef}
          onClick={() => change(true)}
          aria-expanded="false"
          data-testid="first-steps-show"
          className={PILL}
        >
          <Icon className="text-sky-300">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4M12 8h.01" />
          </Icon>
          {t('guide.title')}
          <span className="text-slate-400">· {count}</span>
        </button>
      </div>
    )

  // o que se pode fazer daqui num passo por fazer: desenhar ou marcar no
  // mapa, confirmar o valor por omissão, seguir sem ele (os opcionais) ou
  // abrir o preflight; na linha compacta, com o rótulo curto e sem a segunda
  // acção. O que se confirma lê-se antes: aí a linha só abre a lista
  const actions = (step, short) => {
    if (step.done || (!compact && !step.current)) return null
    const { key, note, vars } = step
    if (note === 'blocked')
      return (
        <button
          type="button"
          onClick={onShowPreflight}
          title={t('guide.export.openPreflight')}
          data-testid="first-steps-preflight"
          className={ACTION}
        >
          {short
            ? tCount(t, 'guide.export.blockers', vars.n, vars)
            : t('guide.export.openPreflight')}
        </button>
      )
    const { run, skip, when = null, read = false } = act[key] ?? {}
    if (!run || (when && !when.includes(note))) return null
    if (short && read)
      return (
        <button
          type="button"
          onClick={() => ui.setExpanded(true)}
          data-testid={`first-steps-${key}-read`}
          className={ACTION}
        >
          {t('guide.read')}
        </button>
      )
    const pick = stepSay(t, step, 'pick')
    return (
      <>
        <button
          type="button"
          onClick={key === 'clearance' ? () => demRef.current?.click() : run}
          title={pick}
          aria-label={pick}
          data-testid={`first-steps-${key}`}
          className={ACTION}
        >
          {short ? t('guide.mark') : pick}
        </button>
        {!short && step.current && skip && (
          <button
            type="button"
            onClick={skip}
            data-testid={`first-steps-${key}-skip`}
            className={LINK}
          >
            {stepSay(t, step, 'skip')}
          </button>
        )}
      </>
    )
  }

  const list = (
    <ol ref={listRef} className="m-0 list-none px-4 pb-1.5 pt-3.5">
      {steps.map((s, i) => {
        const last = i === steps.length - 1
        const buttons = actions(s, false)
        return (
          <li
            key={s.key}
            data-step={s.key}
            data-done={s.done}
            data-note={s.note}
            aria-current={s.current ? 'step' : undefined}
            className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-3"
          >
            <div className="flex flex-col items-center">
              <Marker step={s} />
              {!last && <span aria-hidden="true" className="my-1 w-0.5 flex-1 bg-slate-800" />}
            </div>
            <div className={last || compact ? 'pb-3' : 'pb-4'}>
              <div
                className={`text-[11px] font-semibold uppercase leading-tight tracking-[0.06em] ${
                  s.done ? 'text-emerald-300' : s.current ? 'text-sky-300' : 'text-slate-400'
                }`}
              >
                {stepStatus(s, i + 1, t)}
              </div>
              <div
                className={`mt-0.5 text-[13.5px] font-semibold leading-tight ${s.current ? 'text-slate-100' : 'text-slate-200'}`}
              >
                {t(i === 0 && s.note === 'todo' ? `guide.${s.key}.first` : `guide.${s.key}`)}
              </div>
              <StepText step={s} />
              {buttons && <div className="mt-1.5 flex flex-wrap gap-1.5">{buttons}</div>}
            </div>
          </li>
        )
      })}
    </ol>
  )
  const hide = (
    <button
      type="button"
      ref={toggleRef}
      onClick={() => change(false)}
      aria-label={t('guide.hide')}
      title={t('guide.hide')}
      className={`h-8 w-7 shrink-0 ${ICON_BUTTON}`}
    >
      <Icon d="M18 6 6 18M6 6l12 12" />
    </button>
  )

  if (compact) {
    const toggle = t(ui.expanded ? 'guide.collapse' : 'guide.expand')
    return (
      <section
        ref={cardRef}
        aria-label={t('guide.title')}
        data-testid="first-steps"
        // num telemóvel, por baixo do botão das camadas, que ele tapava
        className={`flex w-72 flex-col max-[439px]:mt-[58px] max-[439px]:w-[264px] ${place} ${CARD}`}
      >
        <div className="flex h-10 shrink-0 items-center gap-0.5 pl-2.5 pr-1">
          <div
            data-testid="first-steps-line"
            data-step={current?.key ?? 'finished'}
            // sem largura para o «opcional», ele passa à linha de baixo, que não se vê
            className="flex h-5 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 overflow-hidden text-[13px] font-medium leading-5"
          >
            {finished ? (
              <Icon d={CHECK} className="text-emerald-300" />
            ) : (
              <span className="flex-none text-xs tabular-nums text-slate-400">
                <span aria-hidden="true">
                  {n}/{total}
                </span>
                <span className="sr-only">{count}</span>
              </span>
            )}
            <span className="max-w-full truncate">
              {current ? t(`guide.${current.key}`) : t('guide.finished')}
            </span>
            {current?.optional && (
              <span className="flex-none text-xs leading-5 text-slate-400">
                {t('guide.optional')}
              </span>
            )}
          </div>
          {current && !ui.expanded && actions(current, true)}
          <button
            type="button"
            onClick={() => ui.setExpanded(!ui.expanded)}
            aria-expanded={ui.expanded}
            aria-label={toggle}
            title={toggle}
            data-testid="first-steps-expand"
            className={`h-8 w-7 shrink-0 ${ICON_BUTTON}`}
          >
            <Icon d={ui.expanded ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'} />
          </button>
          {hide}
        </div>
        {ui.expanded && (
          <div className="max-h-[42vh] overflow-y-auto border-t border-slate-800">{list}</div>
        )}
        {/* o relevo local da face importa-se daqui, recortado para ela */}
        {act.clearance && (
          <input
            ref={demRef}
            type="file"
            accept=".tif,.tiff"
            className="hidden"
            data-testid="first-steps-dem"
            onChange={(e) => {
              act.clearance.run(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        )}
      </section>
    )
  }

  return (
    <section
      aria-labelledby="first-steps-title"
      data-testid="first-steps"
      className={`flex max-h-[calc(100%-88px)] [main:has(.map-legend)_&]:max-h-[calc(100%-140px)] w-[404px] max-w-[calc(100%-88px)] flex-col ${place} ${CARD}`}
    >
      {/* a seta aponta para as formas, na barra de desenho por cima */}
      {inArea && (
        <span
          aria-hidden="true"
          className="absolute top-[-6px] left-[52px] h-2.5 w-2.5 rotate-45 border-l border-t border-slate-700 bg-slate-900"
        />
      )}
      <div className="flex shrink-0 items-center gap-2 border-b border-slate-800 py-2.5 pl-4 pr-2">
        <h2 id="first-steps-title" className="m-0 flex-1 text-sm font-semibold">
          {t('guide.title')}
        </h2>
        <span className="text-xs tabular-nums text-slate-400">{count}</span>
        {hide}
      </div>
      {/* num mapa baixo rola o conteúdo, e a seta fica de fora do corte */}
      <div className="min-h-0 overflow-y-auto">
        {list}
        <div className="border-t border-slate-800 px-4 pb-3 pt-2.5 text-xs leading-normal text-slate-400">
          {t('guide.project')}{' '}
          <strong className="font-semibold text-slate-200">{t('cp.mission.open')}</strong>.
        </div>
      </div>
    </section>
  )
}
