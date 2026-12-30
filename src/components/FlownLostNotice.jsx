/**
 * Os voos feitos que deixaram de contar sem ninguém o ter pedido (useFlownMarks): quais, porquê
 * e o que os repõe. Fica em todos os separadores até se resolver ou se fechar.
 */
import { useT } from '../i18n.jsx'
import { flightsByMode, tCount } from '../i18n/format.js'
import { Strip } from './SaveNotice.jsx'
import { Button } from './ui/Button.jsx'

/**
 * @param {{notice: import('../hooks/useFlownMarks.js').LostNotice|null, dismiss: () => void,
 *   restore: () => void, onLoadTerrain: () => void}} props
 */
export default function FlownLostNotice({ notice, dismiss, restore, onLoadTerrain }) {
  const t = useT()
  if (!notice) return null
  const { flights, why, back = {}, now, dem } = notice
  const modes = [...new Set(flights.map((f) => f.mode))]
  const list = flightsByMode(
    t,
    modes.map((mode) => ({
      mode,
      labels: flights.filter((f) => f.mode === mode).map((f) => f.label),
    })),
  )
  const values = Object.entries(back)
  // os botões desaparecem com o aviso: o foco passa para o do projecto
  const then = (/** @type {() => void} */ act) => () => {
    act()
    document.getElementById('project-button')?.focus()
  }
  return (
    <Strip testId="flown-lost">
      <span className="min-w-0 flex-1 basis-80">
        <b>{tCount(t, 'flownLost.title', flights.length, { n: flights.length })}</b>: {list}.{' '}
        {why === 'limits'
          ? values.map(([k, was]) => t(`flownLost.limit.${k}`, { was, now: now?.[k] })).join(' ')
          : t(`flownLost.why.${why}`, { name: dem })}{' '}
        {t('flownLost.kept')}
      </span>
      {why === 'limits' && (
        <Button size="sm" data-testid="flown-lost-restore" onClick={then(restore)}>
          {values.length === 1
            ? t('flownLost.restore', { was: values[0][1] })
            : t('flownLost.restoreAll')}
        </Button>
      )}
      {why === 'dem' && (
        <Button size="sm" data-testid="flown-lost-terrain" onClick={onLoadTerrain}>
          {t('flownLost.terrain')}
        </Button>
      )}
      <Button size="sm" variant="ghost" data-testid="flown-lost-close" onClick={then(dismiss)}>
        {t('flownLost.close')}
      </Button>
    </Strip>
  )
}
