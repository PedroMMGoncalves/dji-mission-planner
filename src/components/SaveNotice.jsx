/**
 * O que é preciso saber da gravação automática, em qualquer separador e até se resolver: outro
 * separador do browser gravou outra coisa, e é preciso dizer qual fica.
 */
import { useEffect, useState } from 'react'
import { useUnsavedChecklist } from '../hooks/useFlightLog.js'
import { useT } from '../i18n.jsx'
import { dropRejected, rejectedCopies } from '../mission/autosave.js'
import { roughly } from '../mission/planSize.js'
import { IconWarning } from './Icons.jsx'
import { Button } from './ui/Button.jsx'

const STRIP =
  'flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#6B4E16] bg-[#2A1F0B] px-4 py-2 text-[13px] text-amber-100'

/** @param {{testId: string, children: any}} props */
export const Strip = ({ testId, children }) => (
  <div role="alert" data-testid={testId} className={STRIP}>
    <IconWarning className="h-4 w-4 flex-none text-amber-300" />
    {children}
  </div>
)

/** Com trabalho por gravar, o browser pergunta antes de fechar a página. */
function useAskBeforeLeaving() {
  useEffect(() => {
    const ask = (/** @type {BeforeUnloadEvent} */ e) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [])
}

/** O browser não grava: o que fazer, até voltar a gravar. @param {{session: any}} props */
function UnsavedNotice({ session }) {
  const t = useT()
  useAskBeforeLeaving()
  const [copies, setCopies] = useState(rejectedCopies)
  const { retry } = session.autosave
  return (
    <Strip testId="save-failed">
      <span className="min-w-0 flex-1 basis-80">
        <b>{t('app.unsaved.title')}</b> {t('app.unsaved.body')}
      </span>
      <Button size="sm" variant="primary" onClick={session.exportProject}>
        {t('app.unsaved.save')}
      </Button>
      {copies.length > 0 && (
        <Button
          size="sm"
          data-testid="save-drop-copies"
          onClick={() => {
            dropRejected(copies)
            setCopies(rejectedCopies())
            retry()
          }}
        >
          {copies.length === 1
            ? t('app.unsaved.copies.one')
            : t('app.unsaved.copies', { n: copies.length })}
        </Button>
      )}
      <Button size="sm" onClick={retry}>
        {t('app.unsaved.retry')}
      </Button>
    </Strip>
  )
}

function UnsavedChecklist() {
  const t = useT()
  useAskBeforeLeaving()
  return (
    <Strip testId="checklist-unsaved">
      <span className="min-w-0 flex-1 basis-80">
        <b>{t('app.unsaved.title')}</b> {t('app.unsaved.checklist')}
      </span>
    </Strip>
  )
}
/** O mesmo na página da checklist, onde não há projecto a guardar. */
export const UnsavedChecklistNotice = () => (useUnsavedChecklist() ? <UnsavedChecklist /> : null)

/**
 * Um plano de milhares de voos, por calcular: os números antes, e só depois a página parada.
 * @param {{dense: {size: import('../mission/planSize.js').PlanSize}|null,
 *   onAccept: (size: any) => void}} props
 */
export function DensePlanNotice({ dense, onAccept }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  if (!dense) return null
  const { flights, lines, km } = dense.size
  const go = () => {
    setBusy(true)
    // o «a calcular» desenha-se antes de a página parar
    setTimeout(() => {
      setBusy(false)
      onAccept(dense.size)
    }, 50)
  }
  return (
    <Strip testId="dense-plan">
      <span className="min-w-0 flex-1 basis-80">
        <b>{t('app.dense.title')}</b>{' '}
        {t('app.dense.body', {
          flights: roughly(flights),
          lines: roughly(lines),
          km: roughly(km),
        })}
      </span>
      <Button size="sm" disabled={busy} data-testid="dense-go" onClick={go}>
        {busy ? t('app.dense.busy') : t('app.dense.go')}
      </Button>
    </Strip>
  )
}

/** @param {{session: any}} props */
export default function SaveNotice({ session }) {
  const t = useT()
  const { saving, conflict, keepThis, loadOther } = session.autosave
  const unsavedLog = useUnsavedChecklist()
  // o que o outro gravou não se lê (uma versão mais recente da aplicação)
  const [unread, setUnread] = useState(false)
  if (!conflict)
    return saving === 'failed' || unsavedLog ? <UnsavedNotice session={session} /> : null
  const at = conflict.at ? new Date(conflict.at) : null
  const time =
    at && !Number.isNaN(at.getTime())
      ? [at.getHours(), at.getMinutes()].map((v) => String(v).padStart(2, '0')).join(':')
      : null
  return (
    <Strip testId="save-conflict">
      <span className="min-w-0 flex-1 basis-80">
        <b>{t('app.conflict.title')}</b>{' '}
        {time
          ? t('app.conflict.bodyAt', { time, name: conflict.name || '—' })
          : t('app.conflict.body')}
        {unread && ` ${t('app.conflict.unread')}`}
      </span>
      <Button size="sm" data-testid="save-load" onClick={() => setUnread(!loadOther())}>
        {t('app.conflict.load')}
      </Button>
      <Button size="sm" data-testid="save-keep" onClick={keepThis}>
        {t('app.conflict.keep')}
      </Button>
    </Strip>
  )
}
