/**
 * A pergunta antes de uma mudança que ponha por voar voos marcados feitos
 * (#279, useFlownGuard): quantos estão feitos, e quantos e quais deixam de contar. Com `what`, a
 * frase diz o que se está a mudar.
 */
import { useState } from 'react'
import { useT } from '../i18n.jsx'
import { flightNames, flightsByMode, tCount } from '../i18n/format.js'
import { AskDialog } from './ui/AskDialog.jsx'

/**
 * @param {{question: import('../hooks/useFlownGuard.js').Question, onAnswer: (yes: boolean|'carry') => void}} props
 */
export default function FlownMarksDialog(props) {
  return props.question.rename ? <RenameQuestion {...props} /> : <LossQuestion {...props} />
}

/** O nome da missão com a checklist preenchida: vai com ela, ou começa-se outra. */
function RenameQuestion({ question, onAnswer }) {
  const t = useT()
  const { from: field, lost, total } = question
  const { from, to, flights, items, taken } = question.rename
  const names = { from: from.trim(), to: to.trim() || t('flownMarks.rename.unnamed') }
  const has = [
    flights > 0 && tCount(t, 'flownMarks.rename.flights', flights, { n: flights }),
    items > 0 && tCount(t, 'flownMarks.rename.items', items, { n: items }),
  ].filter(Boolean)
  return (
    <AskDialog
      id="flown-marks"
      tone="warning"
      title={t(taken ? 'flownMarks.rename.takenAsk' : 'flownMarks.rename.ask', names)}
      confirmLabel={t(taken ? 'flownMarks.rename.takenUse' : 'flownMarks.rename.empty')}
      cancelLabel={t('flownMarks.cancel')}
      onConfirm={() => onAnswer(true)}
      onCancel={() => onAnswer(false)}
      other={
        taken ? null : { label: t('flownMarks.rename.carry'), onClick: () => onAnswer('carry') }
      }
      back={field}
    >
      <p className="m-0 text-[14px] leading-normal wrap-anywhere text-slate-100">
        {t(taken ? 'flownMarks.rename.takenBody' : 'flownMarks.rename.body', names)}
        {has.length > 0 && ` ${t('flownMarks.rename.has', { ...names, list: has.join(', ') })}`}
        {taken && lost > 0 && ` ${t('flownMarks.rename.lost', { m: lost, n: total })}`}
      </p>
      <Changed question={question} />
      <p className="m-0 text-[13px] leading-normal wrap-anywhere text-slate-300">
        {t('flownMarks.rename.hint', names)}
      </p>
    </AskDialog>
  )
}

/** A lista não é a que se leu ao abrir a pergunta: marcou-se um voo noutro separador. */
function Changed({ question }) {
  const t = useT()
  return (
    <div role="status">
      {question.changed && (
        <p className="m-0 text-[13px] leading-normal text-amber-200">{t('flownMarks.changed')}</p>
      )}
    </div>
  )
}

/** O que fica guardado, e como os voos voltam a contar. */
function hintOf({ labels, what }) {
  // o Ctrl+Z não repõe um relevo
  if (what === 'relief') return 'flownMarks.hintRelief'
  // o mapa só mostra o que já se voou na área
  if (labels.length === 0) return 'flownMarks.hintModes'
  return what && what !== 'undo' ? 'flownMarks.hintSettings' : 'flownMarks.hint'
}

/** Os voos feitos que uma mudança põe por voar. */
function LossQuestion({ question, onAnswer }) {
  const t = useT()
  const { total, lost, labels, modes, what, label, from } = question
  const [all, setAll] = useState(false)
  /** Os da área e, com o nome do modo, os dos outros. */
  const names = (/** @type {(labels: string[]) => string} */ of) =>
    flightsByMode(t, [{ mode: 'area', labels }, ...modes], of)
  const short = names((list) => flightNames(t, list))
  const whole = names((list) => tCount(t, 'flights.named', list.length, { list: list.join(', ') }))
  return (
    <AskDialog
      id="flown-marks"
      tone="warning"
      title={t('flownMarks.ask')}
      width="max-w-[460px]"
      confirmLabel={t('flownMarks.confirm')}
      cancelLabel={t('flownMarks.cancel')}
      onConfirm={() => onAnswer(true)}
      onCancel={() => onAnswer(false)}
      back={from}
    >
      <p className="m-0 text-[14px] leading-normal text-slate-100">
        {what
          ? tCount(t, 'flownMarks.named', total, {
              what: t(`flownMarks.what.${what}`, { label: label ? t(label) : '' }),
              m: lost,
              n: total,
            })
          : `${tCount(t, 'flownMarks.done', total, { n: total })} ${tCount(t, 'flownMarks.loses', lost, { m: lost })}`}{' '}
        {t('flownMarks.continue')}
      </p>
      <Changed question={question} />
      {/* quais: numa campanha grande, os primeiros, e o resto a pedido */}
      <p
        data-testid="flown-marks-list"
        className="m-0 max-h-40 overflow-y-auto text-[13px] leading-normal text-slate-100"
      >
        {t('flownMarks.which', { list: all ? whole : short })}{' '}
        {short !== whole && (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll(!all)}
            className="rounded-sm font-medium text-sky-300 underline underline-offset-2 hover:text-sky-200"
          >
            {t(all ? 'flownMarks.fewer' : 'flownMarks.all', { n: lost })}
          </button>
        )}
      </p>
      <p className="m-0 text-[13px] leading-normal text-slate-300">{t(hintOf(question))}</p>
    </AskDialog>
  )
}
