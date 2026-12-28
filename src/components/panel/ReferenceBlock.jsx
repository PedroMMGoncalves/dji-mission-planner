// Cartão 2 do painel da área: as camadas de referência, só para ver e prender (#280).
import { useRef, useState } from 'react'
import { errorText } from '../../utils/appError.js'
import { CRS_OPTIONS } from '../../utils/importArea.js'
import { SelectBox } from '../Cards.jsx'
import { ImportButton } from '../GeometryImport.jsx'
import { IconTrash } from '../Icons.jsx'
import { Button } from '../ui/Button.jsx'
import { Help } from '../ui/Help.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Switch } from '../ui/Switch.jsx'
import { BOX, SMALL } from '../ui/boxes.js'
import { GroupLabel } from './shared.jsx'

/** O ficheiro lido à espera do sistema de coordenadas. */
function PendingBox({ t, reference }) {
  const { pending, chooseCrs, cancel } = reference
  const [crs, setCrs] = useState(CRS_OPTIONS[0].code)
  return (
    <div className={`flex flex-col gap-2 ${SMALL} ${BOX.info}`} data-testid="reference-pending">
      <p>
        <strong className="wrap-anywhere text-[#E0F2FE]">{pending.filename}</strong>:{' '}
        {t('cp.area.crsPrompt')}
        {pending.crsHint && ` ${t('cp.area.importCrsHint', { crs: pending.crsHint })}`}
      </p>
      <SelectBox
        value={crs}
        aria-label={t('cards.crs')}
        data-testid="reference-crs"
        onChange={(e) => setCrs(e.target.value)}
      >
        {CRS_OPTIONS.map((c) => (
          <option key={c.code} value={c.code}>
            {c.label}
          </option>
        ))}
      </SelectBox>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="primary" onClick={() => chooseCrs(crs)}>
          {t('cp.area.convert')}
        </Button>
        <Button onClick={cancel}>{t('cp.area.cancel')}</Button>
      </div>
    </div>
  )
}

/**
 * @param {{t: (key: string, vars?: Record<string, any>) => string, reference: any}} props
 *   `reference`: o que useReferenceLayers dá
 */
export default function ReferenceBlock({ t, reference }) {
  const { layers, pending, error, reading, read, toggle, remove, show } = reference
  const box = useRef(/** @type {HTMLDivElement|null} */ (null))
  // a linha apagada leva o foco com ela: passa ao botão de carregar
  const drop = (id) => {
    remove(id)
    const load = box.current?.querySelector(':scope > button')
    if (load instanceof HTMLElement) load.focus()
  }
  return (
    <div ref={box} className="flex flex-col gap-2" data-testid="reference-layers">
      <Help about={t('cp.ref.title')} text={t('cp.ref.help')}>
        <GroupLabel>{t('cp.ref.title')}</GroupLabel>
      </Help>
      {layers.map((l) => (
        <div key={l.id} className={`flex flex-col gap-2 ${BOX.plain}`} data-testid="reference-row">
          <Switch
            label={<span className="wrap-anywhere">{l.name}</span>}
            description={t('cp.ref.counts', {
              lines: l.lines.length,
              points: l.points.length,
            })}
            checked={l.visible}
            onChange={() => toggle(l.id)}
          />
          {[l.note, l.skipped].map(
            (n) =>
              n && (
                <p key={n.key} className={SMALL}>
                  {t(n.key, n.vars)}
                </p>
              ),
          )}
          <div className="flex items-center justify-between gap-2">
            <Button size="sm" onClick={() => show(l.box)} disabled={!l.visible}>
              {t('cp.ref.show')}
            </Button>
            <Button
              variant="danger"
              size="icon"
              icon={<IconTrash />}
              aria-label={t('cp.ref.remove', { name: l.name })}
              title={t('cp.ref.remove', { name: l.name })}
              onClick={() => drop(l.id)}
            />
          </div>
        </div>
      ))}
      {pending ? (
        <PendingBox t={t} reference={reference} />
      ) : (
        <ImportButton
          label={t(reading ? 'cp.ref.reading' : 'cp.ref.load')}
          title={t('cp.ref.loadTitle')}
          onFile={read}
          accept=".kml,.kmz,.geojson,.json,.zip"
          testId="reference-file"
        />
      )}
      {error && (
        <Notice tone="error" testId="reference-error">
          {errorText(error, t)}
        </Notice>
      )}
      {layers.length > 0 && <p className={SMALL}>{t('cp.ref.session')}</p>}
    </div>
  )
}
