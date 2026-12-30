/**
 * Preflight no cabeçalho: uma pastilha com o estado (sem plano, bloqueios,
 * avisos, pronto) e, aberta, a lista por cima do mapa, sem o empurrar: no topo
 * se se pode exportar, os bloqueios primeiro, depois os avisos e as notas, e
 * os itens do mesmo código juntos num só assunto (src/mission/preflightGroups.js).
 * Os itens vêm de src/mission/preflight.js; as mensagens soltas são as de
 * i18n/dict.preflight.js, palavra por palavra.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { preflightText } from '../i18n/preflight.js'
import { preflightCounts } from '../mission/preflight.js'
import {
  PREFLIGHT_COLUMNS,
  PREFLIGHT_SUGGESTIONS,
  groupPreflight,
} from '../mission/preflightGroups.js'
import {
  IconBlocked,
  IconCheck,
  IconCheckCircle,
  IconChevronDown,
  IconClose,
  IconInfo,
  IconWarning,
} from './Icons.jsx'
import { pillClass } from './ui/Pill.jsx'
import { Table } from './ui/Table.jsx'

/** Sem plano ainda: nada a verificar, a pastilha diz o passo seguinte (M3-U12). */
const isNoPlan = (items) => items.length === 1 && items[0].code === 'no-plan'

const PILL = {
  none: { tone: 'neutral', Icon: IconInfo, icon: 'text-slate-300', label: 'text-slate-300' },
  block: { tone: 'block', Icon: IconBlocked, icon: 'text-red-400', label: 'text-[#FBC4C4]' },
  warn: { tone: 'warn', Icon: IconWarning, icon: 'text-amber-500', label: 'text-[#F2D58A]' },
  ok: { tone: 'ok', Icon: IconCheck, icon: 'text-emerald-400', label: 'text-emerald-200' },
}

// por nível: o cartão, o texto das frases, o título e a nota de um grupo
const LEVEL = {
  block: {
    card: 'border-[#7A2530] bg-[#1C0E11]',
    text: 'text-red-100',
    title: 'text-red-300',
    note: 'text-[#E8C4C7]',
    Icon: IconBlocked,
    icon: 'text-red-400',
  },
  warn: {
    card: 'border-[#5C4214] bg-[#17120A]',
    text: 'text-[#E9D8AE]',
    title: 'text-amber-300',
    note: 'text-[#D9CBA6]',
    Icon: IconWarning,
    icon: 'text-amber-500',
  },
  info: {
    card: 'border-[#1E2E4A] bg-[#0F1A2E]',
    text: 'text-slate-200',
    title: 'text-blue-200',
    note: 'text-slate-300',
    Icon: IconInfo,
    icon: 'text-blue-300',
  },
}

/** «3 avisos», «1 bloqueio»: o número e a palavra no singular ou no plural. */
function counted(t, n, one, many) {
  return `${n} ${t(n === 1 ? one : many)}`
}

/**
 * A pastilha do preflight no cabeçalho: o estado numa palavra e as
 * contagens; abre e fecha a lista. `tall`: 44 px de altura (o tablet).
 * @param {{items: any[], open: boolean, onToggle: () => void, mode?: string,
 *   buttonRef?: any, tall?: boolean, short?: boolean}} props `short`: a palavra «Preflight» só
 *   para o leitor de ecrã
 */
export function PreflightPill({
  items,
  open,
  onToggle,
  mode = 'area',
  buttonRef = null,
  tall = false,
  short = false,
}) {
  const t = useT()
  const c = preflightCounts(items)
  const state = isNoPlan(items) ? 'none' : c.block > 0 ? 'block' : c.warn > 0 ? 'warn' : 'ok'
  const word = (n, one, many) => t(n === 1 ? one : many)
  const bw = word(c.block, 'preflight.word.blocker', 'preflight.word.blockers')
  const ww = word(c.warn, 'preflight.word.warning', 'preflight.word.warnings')
  // como no desenho, só o que há: «3 avisos», sem «0 bloqueios» à frente
  const label =
    state === 'none'
      ? t(mode === 'area' ? 'preflight.noPlanArea' : 'preflight.noPlan')
      : state === 'block'
        ? c.warn > 0
          ? t('preflight.summary', { b: c.block, bw, w: c.warn, ww })
          : `${c.block} ${bw}`
        : state === 'warn'
          ? `${c.warn} ${ww}`
          : t('preflight.ok')
  const s = PILL[state]
  return (
    <button
      type="button"
      ref={buttonRef}
      onClick={onToggle}
      aria-expanded={open}
      aria-haspopup="dialog"
      aria-controls={open ? 'preflight-dialog' : undefined}
      title={t('preflight.pillTitle')}
      data-testid="preflight-pill"
      className={`${pillClass(s.tone)} transition-[filter] hover:brightness-125 ${tall ? 'h-11!' : ''}`}
    >
      <s.Icon className={`h-4 w-4 ${s.icon}`} />
      <span className={short ? 'sr-only' : undefined}>{t('preflight.title')}</span>
      <span className={`font-medium ${s.label}`}>{label}</span>
    </button>
  )
}

/**
 * Tinta legível sobre a cor da base: branca nas escuras, quase preta nas
 * claras (também a letra das bases no relatório).
 * @param {string} hex
 */
export function inkOn(hex) {
  const v = parseInt(String(hex).slice(1), 16)
  if (!Number.isFinite(v)) return '#0A0F1C'
  const lin = (c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const L = 0.2126 * lin(v >> 16) + 0.7152 * lin((v >> 8) & 255) + 0.0722 * lin(v & 255)
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0549 ? '#FFFFFF' : '#0A0F1C'
}

/**
 * A lista por baixo da pastilha, com o lado direito 120 px além dela (como
 * no desenho), mas sempre dentro do ecrã: com o cabeçalho partido em duas
 * linhas a pastilha pode ficar encostada à esquerda. No telemóvel, por baixo do
 * cabeçalho todo: a segunda linha tapava-lhe o topo, com o estado e o ✕.
 */
function placeDialog(el) {
  const anchor = el?.parentElement
  if (!anchor) return
  const r = anchor.getBoundingClientRect()
  const vw = document.documentElement.clientWidth
  const w = Math.min(520, vw - 32)
  const right = Math.min(vw - 16, Math.max(16 + w, r.right + 120))
  el.style.width = `${w}px`
  el.style.right = `${Math.round(r.right - right)}px`
  const header = w < 520 ? anchor.closest('header') : null
  el.style.top = header ? `${Math.round(header.getBoundingClientRect().bottom - r.top)}px` : ''
}

/**
 * O botão que resolve um item ou leva ao sítio (usePreflightActions), ou, em
 * `link`, a ligação ao lado dele. O que leva ao mapa ou ao painel fecha a
 * lista (`onLeave`), que ficava por cima. Com `busy` ainda se procura o que o botão faz.
 */
function ActionButton({ action, onLeave, link = action.link }) {
  const { busy = false, onShow } = action
  useEffect(() => onShow?.(), [onShow])
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy || undefined}
      data-testid={action.link ? 'preflight-link' : 'preflight-action'}
      onClick={() => {
        if (action.leaves) onLeave?.(action.leaves)
        action.onClick()
      }}
      className={link ? LINK : BUTTON}
    >
      {action.label}
    </button>
  )
}

/** Botões de contorno, e ligações, de 44 px; um rótulo comprido parte-se. */
const TOUCH = 'min-h-11 rounded-lg text-left text-[13px] font-semibold text-slate-100'
const BUTTON = `${TOUCH} border border-slate-500 bg-slate-950/40 px-3.5 py-1.5 transition-colors enabled:hover:border-slate-400 enabled:hover:bg-white/10 disabled:cursor-progress disabled:border-dashed disabled:text-slate-300`
const LINK = `${TOUCH} px-1.5 py-1.5 underline underline-offset-4 hover:text-white`

/** As acções de um item, sempre em lista: nenhuma, uma ou várias. */
const actionsOf = (actionFor, item, items = [item]) => actionFor?.(item, items) ?? []

/** Uma frase: a primeira oração, que diz o problema, em destaque se há mais. */
function Sentence({ text, title }) {
  const end = text.search(/[.:] /)
  if (end < 0) return text
  return (
    <>
      <strong className={`font-semibold ${title}`}>{text.slice(0, end + 1)}</strong>
      {text.slice(end + 1)}
    </>
  )
}

/**
 * Um item sozinho: a frase de sempre, e os botões das acções que houver. `more`:
 * outros do mesmo código, cada um com a sua frase, no mesmo cartão.
 */
function Item({ item, more = [], actionFor = null, onLeave = null, tone }) {
  const t = useT()
  const s = LEVEL[tone] ?? LEVEL.info
  const all = [item, ...more]
  const actions = [
    ...new Map(all.flatMap((i) => actionsOf(actionFor, i)).map((a) => [a.label, a])).values(),
  ]
  return (
    <li
      data-level={item.level}
      data-code={item.code}
      className={`flex gap-2.5 rounded-[10px] border px-3 py-2.5 text-[13px] leading-normal ${s.card} ${s.text}`}
    >
      <s.Icon className={`mt-0.5 h-4 w-4 flex-none ${s.icon}`} />
      <div className="min-w-0">
        {all.map((i, n) => (
          <p key={n} className={n > 0 ? 'mt-1.5' : ''}>
            <Sentence text={preflightText(t, i)} title={s.title} />
          </p>
        ))}
        {actions.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {actions.map((a) => (
              <ActionButton key={a.label} action={a} onLeave={onLeave} />
            ))}
          </div>
        )}
      </div>
    </li>
  )
}

/**
 * Os itens do mesmo código: o título, o pior caso e a parte comum, os botões
 * (uma só vez, as acções são as mesmas em todos) e uma linha por item, na
 * tabela que «Ver voos» abre. Com `open` (o relatório, em papel) a tabela está
 * sempre à vista, e o pior caso é a sua primeira linha.
 */
function Group({ group, baseColors, actionFor = null, onLeave = null, open = false }) {
  const t = useT()
  const [shown, setShown] = useState(false)
  const tableId = useId()
  const s = LEVEL[group.level]
  const actions = actionsOf(actionFor, group.items[0], group.items)
  const title = t(`preflight.group.${group.code}`, { count: group.items.length })
  const params = group.items[0].params
  const text = [
    group.worst && !open ? t(`preflight.worst.${group.code}`, params) : '',
    group.note ? t(`preflight.groupNote.${group.code}`, params) : '',
  ]
    .filter(Boolean)
    .join(' ')
  const columns = group.cols.map((col) => ({
    key: col,
    label: t(`preflight.col.${col}`),
    align: PREFLIGHT_COLUMNS[col],
  }))
  const rows = group.items.map((it, i) => ({
    key: `${i}`,
    cells: group.cols.map((col) => {
      const text = t(`preflight.cell.${col}`, it.params)
      const color = col === 'base' ? baseColors?.[it.params?.base] : null
      if (!color) return text
      // em linha (sem flex): a célula lê-se «A Base A», numa só linha
      return (
        <span className="whitespace-nowrap">
          <span
            aria-hidden="true"
            className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full align-middle text-[11px] font-bold shadow-[0_0_0_1.5px_#0A0F1C,0_0_0_2.5px_rgba(255,255,255,0.7)]"
            style={{ background: color, color: inkOn(color) }}
          >
            {it.params.base}
          </span>{' '}
          {text}
        </span>
      )
    }),
  }))
  return (
    <li
      data-level={group.level}
      data-code={group.code}
      data-group={group.items.length}
      className={`overflow-hidden rounded-[10px] border ${s.card}`}
    >
      <div className="flex gap-2.5 px-3 py-2.5">
        <s.Icon className={`mt-0.5 h-4 w-4 flex-none ${s.icon}`} />
        <div className="min-w-0">
          <p className={`text-[13px] font-semibold leading-normal ${s.title}`}>{title}</p>
          {text && <p className={`mt-0.5 text-[13px] leading-normal ${s.note}`}>{text}</p>}
          {!open && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {actions.map((a) => (
                <ActionButton key={a.label} action={a} onLeave={onLeave} />
              ))}
              <button
                type="button"
                data-testid="preflight-rows"
                aria-expanded={shown}
                aria-controls={tableId}
                onClick={() => setShown((v) => !v)}
                className={`${LINK} inline-flex items-center gap-1`}
              >
                {t(group.cols[0] === 'flight' ? 'preflight.rows.flights' : 'preflight.rows.bases')}
                <IconChevronDown
                  className={`h-4 w-4 flex-none transition-transform ${shown ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
          )}
        </div>
      </div>
      <div id={tableId} hidden={!open && !shown} className="overflow-x-auto">
        <Table bare tone={group.level} label={title} columns={columns} rows={rows} />
      </div>
    </li>
  )
}

/** Uma linha neutra, com uma ligação à direita: uma sugestão, ou o que a aplicação mudou. */
function Line({ children, action = null, onLeave = null, ...rest }) {
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-x-3 px-1 text-[13px] leading-normal text-slate-300"
      {...rest}
    >
      <span className="min-w-0 flex-[1_1_240px]">{children}</span>
      {action && <ActionButton action={action} onLeave={onLeave} link />}
    </li>
  )
}

/**
 * O estado no topo da lista: se se pode exportar, e quantos assuntos há.
 * @param {{counts: {block: number, warn: number}}} props
 */
function Verdict({ counts: c }) {
  const t = useT()
  const parts = [
    c.block > 0 && counted(t, c.block, 'preflight.word.blocker', 'preflight.word.blockers'),
    c.warn > 0 && counted(t, c.warn, 'preflight.word.warning', 'preflight.word.warnings'),
  ].filter(Boolean)
  const tone =
    c.block > 0
      ? 'font-semibold text-red-300'
      : c.warn > 0
        ? 'text-slate-300'
        : 'font-semibold text-emerald-300'
  return (
    <p
      data-testid="preflight-verdict"
      className={`flex min-w-0 items-center gap-1.5 text-[13px] ${tone}`}
    >
      {c.block > 0 && <IconBlocked className="h-4 w-4 flex-none" />}
      {parts.length === 0 && <IconCheckCircle className="h-4 w-4 flex-none" />}
      <span>
        {t(c.block > 0 ? 'preflight.head.cannot' : 'preflight.head.can')} ·{' '}
        {parts.length > 0 ? parts.join(', ') : t('preflight.head.clean')}
      </span>
    </p>
  )
}

// o relatório da missão (MissionReport) mostra o preflight com as mesmas peças
export { Group as PreflightGroup, Item as PreflightItem }

/**
 * A lista aberta, por cima do mapa e por baixo da pastilha (dentro do ecrã,
 * mesmo com o cabeçalho partido em duas linhas). `onClose(foco)`
 * fecha-a: no ✕ e com Esc, que é dela antes da gaveta e da base
 * seleccionada (com uma janela aberta, `inactive`, o Esc é da janela).
 * `actionFor(item)`, opcional, dá os botões de um item (uma lista de `{label,
 * onClick, leaves}`). Os bloqueios e os avisos estão sempre à vista; por
 * baixo, em linhas neutras, o que a aplicação mudou (`changes`, cada uma com a
 * acção que o repõe) e as sugestões; as notas vêm fechadas, com a contagem.
 * `baseColors`, `{ [rótulo]: cor }`, pinta as bases das tabelas.
 */
export function PreflightList({
  items,
  actionFor = null,
  changes = [],
  onClose,
  inactive = false,
  baseColors = null,
}) {
  const t = useT()
  const ref = useRef(/** @type {HTMLDivElement|null} */ (null))
  const noPlan = isNoPlan(items)
  // as notas, fechadas de cada vez que a lista se abre
  const [notesOpen, setNotesOpen] = useState(false)
  // uma ferramenta do mapa leva o foco para ele; no painel, vai para o cartão
  const onLeave = (to) => onClose(to === 'map' ? 'map' : false)

  // depois de cada mudança (a pastilha muda de largura com o estado) e ao
  // redimensionar a janela
  useLayoutEffect(() => placeDialog(ref.current))
  useEffect(() => {
    const onResize = () => placeDialog(ref.current)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // um botão que resolve o seu aviso sai com ele: o foco fica na lista
  const focused = useRef(/** @type {Element|null} */ (null))
  useEffect(() => {
    const was = focused.current
    if (!was || was.isConnected || document.activeElement !== document.body) return
    focused.current = null
    ref.current?.focus({ preventScroll: true })
  })

  // o que um botão da lista mudou diz-se por baixo dos avisos: fica à vista
  const changed = useRef(/** @type {HTMLUListElement|null} */ (null))
  const keys = changes.map((c) => c.key).join()
  const saidKeys = useRef(keys)
  useEffect(() => {
    if (keys.length > saidKeys.current.length)
      changed.current?.scrollIntoView?.({ block: 'nearest' })
    saidKeys.current = keys
  }, [keys])

  useEffect(() => {
    if (inactive) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      e.stopPropagation()
      onClose(Boolean(ref.current?.contains(document.activeElement)))
    }
    // na captura: antes da gaveta e da base seleccionada, que ficam por baixo
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [inactive, onClose])

  const sections = groupPreflight(items)
  const [notes] = sections.filter((s) => s.level === 'info')
  const isSuggestion = (code) => PREFLIGHT_SUGGESTIONS.includes(code)
  const suggestions = items.filter((i) => i.level === 'info' && isSuggestion(i.code))
  const quiet = notes.entries.filter((e) => !(e.kind === 'item' && isSuggestion(e.item.code)))
  // o que, nas notas, tem de se ler sem as abrir
  const rth = items.find((i) => i.code === 'open-category-rth')
  const entry = (e, i) =>
    e.kind === 'group' ? (
      <Group
        key={`g-${e.code}`}
        group={e}
        baseColors={baseColors}
        actionFor={actionFor}
        onLeave={onLeave}
      />
    ) : (
      <Item
        key={`${e.item.code}-${i}`}
        item={e.item}
        more={e.more}
        actionFor={actionFor}
        onLeave={onLeave}
        // sem plano não há bloqueio a pintar de vermelho: é o passo seguinte
        tone={noPlan ? 'info' : e.level}
      />
    )
  return (
    <div
      ref={ref}
      id="preflight-dialog"
      role="dialog"
      aria-labelledby="preflight-dialog-title"
      data-testid="preflight-list"
      tabIndex={-1}
      onFocus={(e) => {
        focused.current = e.target
      }}
      className="absolute top-full mt-2.5 w-[520px] overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-left shadow-[0_24px_60px_rgba(0,0,0,0.6)] outline-none"
    >
      <div className="flex items-center gap-2.5 border-b border-slate-800 py-1.5 pl-4 pr-1.5">
        <h2 id="preflight-dialog-title" className="text-[15px] font-semibold">
          {t('preflight.title')}
        </h2>
        {!noPlan && <Verdict counts={preflightCounts(items)} />}
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => onClose(true)}
          aria-label={t('preflight.close')}
          title={t('preflight.close')}
          className="flex h-11 w-11 flex-none items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-raised hover:text-slate-100"
        >
          <IconClose className="h-4 w-4" />
        </button>
      </div>
      <div className="flex max-h-[min(480px,calc(100vh-11rem))] flex-col gap-2.5 overflow-y-auto px-4 pb-4 pt-3.5 empty:hidden">
        {sections
          .filter((s) => s.level !== 'info' && s.count > 0)
          .map((s) => (
            <section key={s.level} aria-labelledby={noPlan ? undefined : `preflight-${s.level}`}>
              {!noPlan && (
                <h3 id={`preflight-${s.level}`} className="sr-only">
                  {t(`preflight.section.${s.level}`)}
                </h3>
              )}
              <ul className="flex flex-col gap-2">{s.entries.map(entry)}</ul>
            </section>
          ))}
        {/* sempre presente, para o leitor de ecrã dizer o que muda */}
        <ul ref={changed} aria-live="polite" className="flex flex-col empty:-mt-2.5">
          {changes.map((c) => (
            <Line key={c.key} data-testid={`preflight-change-${c.key}`} action={c.action}>
              {c.text}
            </Line>
          ))}
        </ul>
        {suggestions.length > 0 && (
          <ul aria-label={t('preflight.section.suggest')} className="flex flex-col">
            {suggestions.map((i) => (
              <Line
                key={i.code}
                data-level="info"
                data-code={i.code}
                action={actionsOf(actionFor, i)[0]}
                onLeave={onLeave}
              >
                {preflightText(t, i)}
              </Line>
            ))}
          </ul>
        )}
        {quiet.length > 0 && (
          <section aria-labelledby="preflight-info">
            <h3 id="preflight-info">
              <button
                type="button"
                data-testid="preflight-notes"
                aria-expanded={notesOpen}
                aria-controls="preflight-notes-list"
                onClick={() => setNotesOpen((v) => !v)}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-slate-800 px-3 py-1.5 text-left text-[13px] font-medium text-slate-300 hover:bg-raised"
              >
                <span className="min-w-0">
                  {t('preflight.section.info')} ({quiet.length})
                  {rth &&
                    ` · ${t('preflight.head.rth', { rth: rth.params.rth, cap: rth.params.cap })}`}
                </span>
                <IconChevronDown
                  className={`ml-auto h-4 w-4 flex-none text-slate-400 transition-transform ${notesOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </h3>
            <ul
              id="preflight-notes-list"
              hidden={!notesOpen}
              className={notesOpen ? 'mt-2 flex flex-col gap-2' : 'hidden'}
            >
              {quiet.map(entry)}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
