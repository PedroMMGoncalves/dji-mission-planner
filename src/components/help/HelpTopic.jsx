// Ajuda: o tópico aberto, com os relacionados no fim.
import { IconChevronRight } from '../Icons.jsx'

/**
 * O tópico aberto: o grupo, o título, o corpo e «Ver também».
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   shown: any,
 *   title: any,
 *   body: any,
 *   seeAlso: any,
 *   show: (...args: any[]) => any,
 * }} props
 */
export default function HelpTopic({ t, shown, title, body, seeAlso, show }) {
  return (
    <article
      aria-labelledby="help-topic"
      data-testid="help-topic"
      className="max-w-[700px] text-sm leading-[1.65] text-slate-200 [&_h3]:mb-1.5 [&_h3]:mt-[22px] [&_h3]:text-[14.5px] [&_h3]:font-semibold [&_h3]:text-slate-100 [&_li]:mt-1 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p+p]:mt-3 [&_p]:mt-2 [&_strong]:font-semibold [&_strong]:text-slate-100 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5"
    >
      <div className="flex items-center gap-1.5 text-xs text-slate-400">
        {t('app.help')}
        {shown.group && (
          <>
            <IconChevronRight className="h-3 w-3" />
            {shown.group.title}
          </>
        )}
      </div>
      <h2
        id="help-topic"
        className="m-0 mt-1.5 text-xl font-semibold leading-snug tracking-[-0.01em] text-slate-100"
      >
        {title}
      </h2>
      {body}
      {seeAlso.length > 0 && (
        <div className="mt-5 border-t border-slate-800 pt-3.5">
          <div className="text-xs text-slate-400">{t('help.seeAlso')}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {seeAlso.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => show(l.id)}
                className="inline-flex h-[34px] items-center rounded-full border border-slate-700 bg-surface px-3 text-[13px] font-medium text-slate-100 transition-colors hover:bg-raised"
              >
                {l.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </article>
  )
}
