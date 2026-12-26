/**
 * Ajuda: um índice de tópicos à esquerda, com uma pesquisa por cima, e o
 * tópico aberto à direita. Os textos são os de sempre (a documentação da
 * aplicação, em PT e em EN), só arrumados em tópicos e grupos; a pesquisa
 * procura na língua aberta, sem distinguir maiúsculas nem acentos, deixa no
 * índice só os tópicos que têm todas as palavras e realça-as no tópico.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang, useT } from '../i18n.jsx'
import { findTerms, searchTerms } from '../utils/textSearch.js'
import HelpIndex from './help/HelpIndex.jsx'
import HelpTopic from './help/HelpTopic.jsx'
import { bodyText, hitsOf, leavesOf, markText, markTree } from './help/search.jsx'
import { SEE_ALSO } from './help/seeAlso.js'
import { topicsEn } from './help/topicsEn.jsx'
import { topicsPt } from './help/topicsPt.jsx'
import { Icon, useMedia } from './MapOverlay.jsx'
import { BACKDROP, CloseIconButton, useDialogFocus, WINDOW, WindowHeader } from './ui/Window.jsx'

/**
 * @param {{onClose: () => void, onShowDisclaimer?: (() => void)|null}} props
 */
export default function HelpModal({ onClose, onShowDisclaimer = null }) {
  const t = useT()
  const lang = useLang()
  const boxRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  const searchRef = useRef(/** @type {HTMLInputElement|null} */ (null))
  const articleRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  const navRef = useRef(/** @type {HTMLElement|null} */ (null))
  // com rato, o foco vai para a pesquisa; num ecrã táctil fica na janela,
  // para o teclado do ecrã não abrir sem se pedir
  const finePointer = useMedia('(pointer: fine)')
  useDialogFocus(boxRef, finePointer ? searchRef : undefined)

  const topics = useMemo(
    () => (lang === 'en' ? topicsEn : topicsPt)({ onShowDisclaimer, t }),
    [lang, onShowDisclaimer, t],
  )
  const leaves = useMemo(() => leavesOf(topics), [topics])
  const texts = useMemo(() => new Map(leaves.map((l) => [l.id, bodyText(l.body)])), [leaves])

  const [current, setCurrent] = useState('fluxo')
  const [query, setQuery] = useState('')
  // os grupos abertos no índice (com a pesquisa, abrem-se os que têm resultados)
  const [openGroups, setOpenGroups] = useState(() => new Set())

  const terms = useMemo(() => searchTerms(query), [query])
  const hits = useMemo(() => hitsOf(terms, leaves, texts), [terms, leaves, texts])

  const show = (id) => {
    setCurrent(id)
    const leaf = leaves.find((l) => l.id === id)
    if (leaf?.group) setOpenGroups((s) => new Set(s).add(leaf.group.id))
  }
  const search = (q) => {
    setQuery(q)
    // o tópico aberto fica se tiver as palavras; senão abre o primeiro que as tem
    const h = hitsOf(searchTerms(q), leaves, texts)
    const first = h?.size && !h.has(current) ? leaves.find((l) => h.has(l.id)) : null
    if (first) show(first.id)
  }
  /** Enter na pesquisa: o tópico seguinte com resultados. */
  const nextHit = () => {
    if (!hits?.size) return
    const ids = leaves.filter((l) => hits.has(l.id)).map((l) => l.id)
    show(ids[(ids.indexOf(current) + 1) % ids.length])
  }

  // Escape: com a pesquisa escrita, limpa-a; senão fecha a ajuda. Na captura,
  // antes das gavetas e da base seleccionada, que ficam por baixo
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      const input = searchRef.current
      if (input && e.target === input && input.value) {
        setQuery('')
        return
      }
      closeRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const noResults = hits != null && hits.size === 0
  const shown = noResults ? null : (leaves.find((l) => l.id === current) ?? leaves[0])

  // um tópico novo abre no princípio; com a pesquisa, no primeiro resultado
  useEffect(() => {
    const box = articleRef.current
    if (!box) return
    const first = box.querySelector('mark')
    if (first?.scrollIntoView) first.scrollIntoView({ block: 'center' })
    else box.scrollTop = 0
  }, [shown?.id, query])

  const bodyRanges = shown && terms.length ? findTerms(texts.get(shown.id), terms).ranges : []
  const body = !shown
    ? null
    : bodyRanges.length
      ? markTree(shown.body, bodyRanges, { off: 0 })
      : shown.body
  const title = !shown
    ? null
    : terms.length
      ? markText(shown.title, 0, findTerms(shown.title, terms).ranges)
      : shown.title

  // Setas no índice: a entrada anterior e a seguinte (Home e End, as pontas)
  const navKeys = (e) => {
    const items = [...(navRef.current?.querySelectorAll('button') ?? [])]
    const i = items.indexOf(/** @type {any} */ (document.activeElement))
    const to =
      e.key === 'ArrowDown'
        ? items[Math.min(items.length - 1, i + 1)]
        : e.key === 'ArrowUp'
          ? i <= 0
            ? searchRef.current
            : items[i - 1]
          : e.key === 'Home'
            ? items[0]
            : e.key === 'End'
              ? items[items.length - 1]
              : null
    if (!to) return
    e.preventDefault()
    to.focus()
  }

  const version = import.meta.env.APP_VERSION
  const totalHits = hits ? [...hits.values()].reduce((s, n) => s + n, 0) : 0
  const seeAlso = shown
    ? (SEE_ALSO[shown.id] ?? []).map((id) => leaves.find((l) => l.id === id)).filter(Boolean)
    : []

  return (
    <div className={`${BACKDROP} z-3000 bg-[rgba(3,6,14,0.74)]`} onClick={onClose}>
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        data-testid="help"
        tabIndex={-1}
        className={`${WINDOW} h-[816px] max-w-[1080px] border-slate-700`}
        onClick={(e) => e.stopPropagation()}
      >
        <WindowHeader
          id="help-title"
          inline
          className="py-[11px] pl-5 pr-3.5"
          icon={
            <Icon size={18} sw={1.8}>
              <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
              <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
            </Icon>
          }
          title={t('app.help')}
          subtitle={`DJI Mission Planner${version ? ` v${version}` : ''}`}
        >
          <CloseIconButton label={t('help.close')} title={t('help.closeTitle')} onClick={onClose} />
        </WindowHeader>

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] md:grid-cols-[284px_minmax(0,1fr)] md:grid-rows-1">
          <HelpIndex
            t={t}
            searchRef={searchRef}
            query={query}
            search={search}
            nextHit={nextHit}
            navRef={navRef}
            hits={hits}
            totalHits={totalHits}
            navKeys={navKeys}
            topics={topics}
            shown={shown}
            show={show}
            openGroups={openGroups}
            setOpenGroups={setOpenGroups}
          />

          <div ref={articleRef} className="min-h-0 overflow-y-auto px-5 py-5 md:px-10">
            {shown ? (
              <HelpTopic
                t={t}
                shown={shown}
                title={title}
                body={body}
                seeAlso={seeAlso}
                show={show}
              />
            ) : (
              <div className="max-w-[700px] pt-6 text-sm leading-relaxed text-slate-300">
                <p className="m-0 text-[15px] font-semibold text-slate-100">
                  {t('help.noResults', { q: query.trim() })}
                </p>
                <p className="m-0 mt-1.5 text-slate-400">{t('help.noResultsHint')}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
