/**
 * A pergunta antes de aceitar um ficheiro que não parece certo, ou que deixava bases e zonas
 * a quilómetros (useImportCheck).
 */
import { useT } from '../i18n.jsx'
import { zoneNames } from '../mission/outsideZones.js'
import { IMPORT_LEFT_KM } from '../mission/limits/imports.js'
import { AskDialog } from './ui/AskDialog.jsx'

/** @param {{question: import('../hooks/useImportCheck.js').ImportQuestion}} props */
export default function ImportCheckDialog({ question }) {
  const t = useT()
  const { doubts, left, line, answer } = question
  const swapped = doubts.some((d) => d.kind === 'swapped')
  const leaves = left.bases.length + left.zones.length > 0
  const text = (/** @type {import('../mission/importCheck.js').Doubt} */ d) => {
    if (d.kind === 'huge') return t('imp.ask.huge', { ha: Math.round(d.ha) })
    if (d.kind === 'far') return t(`imp.ask.far.${d.from}`, { km: Math.round(d.km) })
    return t(`imp.ask.${d.kind}`, { lat: d.lat.toFixed(3), lon: d.lon.toFixed(3) })
  }
  /** @type {{label: string, onClick: () => void, variant: 'secondary'}|null} */
  const other = swapped
    ? { label: t('imp.ask.swap'), onClick: () => answer('swap'), variant: 'secondary' }
    : leaves
      ? { label: t('imp.ask.keep'), onClick: () => answer('yes'), variant: 'secondary' }
      : null
  return (
    <AskDialog
      id="import-check"
      tone="warning"
      title={t(
        doubts.length ? (line ? 'imp.ask.titleLine' : 'imp.ask.title') : 'imp.ask.titleLeft',
      )}
      width="max-w-[600px]"
      confirmLabel={t(!swapped && leaves ? 'imp.ask.remove' : 'imp.ask.yes')}
      cancelLabel={t('imp.ask.cancel')}
      onConfirm={() => answer(!swapped && leaves ? 'remove' : 'yes')}
      onCancel={() => answer(null)}
      other={other}
    >
      <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[14px] leading-normal text-slate-100">
        {doubts.map((d) => (
          <li key={d.kind}>{text(d)}</li>
        ))}
        {left.bases.length > 0 && (
          <li>{t('imp.ask.leftBases', { names: left.bases.join(', '), km: IMPORT_LEFT_KM })}</li>
        )}
        {left.zones.length > 0 && (
          <li>{t('imp.ask.leftZones', { names: zoneNames(left.zones), km: IMPORT_LEFT_KM })}</li>
        )}
      </ul>
    </AskDialog>
  )
}
