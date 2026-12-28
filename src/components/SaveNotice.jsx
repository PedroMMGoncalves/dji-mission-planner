/**
 * O que é preciso saber da gravação automática, em qualquer separador e até se resolver: outro
 * separador do browser gravou outra coisa, e é preciso dizer qual fica.
 */
import { useState } from 'react'
import { useT } from '../i18n.jsx'
import { IconWarning } from './Icons.jsx'
import { Button } from './ui/Button.jsx'

const STRIP =
  'flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#6B4E16] bg-[#2A1F0B] px-4 py-2 text-[13px] text-amber-100'

/** @param {{session: any}} props */
export default function SaveNotice({ session }) {
  const t = useT()
  const { conflict, keepThis, loadOther } = session.autosave
  // o que o outro gravou não se lê (uma versão mais recente da aplicação)
  const [unread, setUnread] = useState(false)
  if (!conflict) return null
  const at = conflict.at ? new Date(conflict.at) : null
  const time =
    at && !Number.isNaN(at.getTime())
      ? [at.getHours(), at.getMinutes()].map((v) => String(v).padStart(2, '0')).join(':')
      : null
  return (
    <div role="alert" data-testid="save-conflict" className={STRIP}>
      <IconWarning className="h-4 w-4 flex-none text-amber-300" />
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
    </div>
  )
}
