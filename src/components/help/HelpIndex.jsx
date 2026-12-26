// Ajuda: a coluna da esquerda, com a pesquisa e o índice dos tópicos.
import { tCount } from '../../i18n/format.js'
import { IconChevronRight } from '../Icons.jsx'
import { Icon } from '../MapOverlay.jsx'

/** A classe de uma entrada do índice. */
const navItem = (current, child) =>
  `flex min-h-[34px] w-full items-center gap-2 rounded-lg pr-2.5 text-left text-[13px] transition-colors ${
    child ? 'pl-11' : 'pl-8'
  } ${
    current
      ? 'bg-[#16223A] font-semibold text-slate-100'
      : 'font-medium text-slate-200 hover:bg-raised hover:text-slate-100'
  }`

/**
 * A pesquisa e o índice; `navRef` e `searchRef` são da janela, que move o foco entre eles.
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   searchRef: any,
 *   query: string,
 *   search: (...args: any[]) => any,
 *   nextHit: (...args: any[]) => any,
 *   navRef: any,
 *   hits: any,
 *   totalHits: number,
 *   navKeys: (...args: any[]) => any,
 *   topics: any,
 *   shown: any,
 *   show: (...args: any[]) => any,
 *   openGroups: any,
 *   setOpenGroups: (...args: any[]) => any,
 * }} props
 */
export default function HelpIndex({
  t,
  searchRef,
  query,
  search,
  nextHit,
  navRef,
  hits,
  totalHits,
  navKeys,
  topics,
  shown,
  show,
  openGroups,
  setOpenGroups,
}) {
  return (
    <div className="flex min-h-0 flex-col border-b border-slate-800 bg-slate-950 md:border-b-0 md:border-r">
      <div className="px-3 pb-2.5 pt-3.5">
        <label className="relative flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-field px-2.5 text-slate-400 focus-within:border-sky-400">
          <Icon size={16}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </Icon>
          <span className="sr-only">{t('help.search')}</span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            placeholder={t('help.searchPlaceholder')}
            aria-describedby="help-search-status"
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                nextHit()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                navRef.current?.querySelector('button')?.focus()
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-slate-100 outline-hidden placeholder:text-slate-500"
          />
        </label>
        <p
          id="help-search-status"
          role="status"
          className={`m-0 px-1 text-xs text-slate-400 ${hits ? 'mt-2' : 'sr-only'}`}
        >
          {hits
            ? hits.size
              ? t('help.results', {
                  results: tCount(t, 'help.resultCount', totalHits, { n: totalHits }),
                  topics: tCount(t, 'help.topicCount', hits.size, { n: hits.size }),
                })
              : t('help.noResults', { q: query.trim() })
            : ''}
        </p>
      </div>
      <nav
        ref={navRef}
        aria-label={t('help.topics')}
        onKeyDown={navKeys}
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-3.5 pt-0.5"
      >
        {topics.map((x) => {
          if (!x.children) {
            if (hits && !hits.has(x.id)) return null
            const on = shown?.id === x.id
            return (
              <button
                key={x.id}
                type="button"
                aria-current={on ? 'true' : undefined}
                onClick={() => show(x.id)}
                className={navItem(on, false)}
              >
                <span className="flex-1">{x.title}</span>
                {hits && (
                  <span aria-hidden="true" className="text-xs font-medium text-slate-400">
                    {hits.get(x.id)}
                  </span>
                )}
              </button>
            )
          }
          const kids = hits ? x.children.filter((c) => hits.has(c.id)) : x.children
          if (!kids.length) return null
          const expanded = hits != null || openGroups.has(x.id)
          const hasCurrent = kids.some((c) => c.id === shown?.id)
          return (
            <div key={x.id}>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`help-group-${x.id}`}
                onClick={() =>
                  setOpenGroups((s) => {
                    const n = new Set(s)
                    if (n.has(x.id)) n.delete(x.id)
                    else n.add(x.id)
                    return n
                  })
                }
                className={`flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold transition-colors hover:bg-raised ${
                  hasCurrent ? 'text-slate-100' : 'text-slate-200'
                }`}
              >
                <IconChevronRight
                  className={`h-3.5 w-3.5 flex-none text-slate-400 transition-transform ${
                    expanded ? 'rotate-90' : ''
                  }`}
                />
                <span className="flex-1">{x.title}</span>
                <span aria-hidden="true" className="text-xs font-medium text-slate-400">
                  {hits ? kids.reduce((s, c) => s + hits.get(c.id), 0) : kids.length}
                </span>
              </button>
              {expanded && (
                <div
                  id={`help-group-${x.id}`}
                  role="group"
                  aria-label={x.title}
                  className="mb-1 mt-0.5 flex flex-col gap-0.5"
                >
                  {kids.map((c) => {
                    const on = shown?.id === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-current={on ? 'true' : undefined}
                        onClick={() => show(c.id)}
                        className={navItem(on, true)}
                      >
                        <span className="flex-1">{c.title}</span>
                        {hits && (
                          <span aria-hidden="true" className="text-xs font-medium text-slate-400">
                            {hits.get(c.id)}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>
    </div>
  )
}
