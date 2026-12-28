// Cartão 2 do painel da área: importar zonas de exclusão para a área que já existe (#274).
import { useState } from 'react'
import { errorText } from '../../utils/appError.js'
import { CRS_OPTIONS, crsNote, crsOfCode } from '../../utils/crs.js'
import { skippedNote } from '../../utils/archive.js'
import { SelectBox } from '../Cards.jsx'
import { ImportButton } from '../GeometryImport.jsx'
import { Button } from '../ui/Button.jsx'
import { Notice } from '../ui/Notice.jsx'
import { Switch } from '../ui/Switch.jsx'
import { BOX, SMALL } from '../ui/boxes.js'

/**
 * O ficheiro lido, antes de entrar: o sistema de coordenadas, se falta, e se as
 * zonas são a não sobrevoar. Essa escolha é sempre do operador, em cada ficheiro.
 */
function ZoneFileBox({ t, zoneImport }) {
  const { file, add, cancel } = zoneImport
  const [crs, setCrs] = useState(CRS_OPTIONS[0].code)
  const [noFly, setNoFly] = useState(false)
  const note = crsNote(file.needsCrs ? crsOfCode(Number(crs.replace('EPSG:', ''))) : file.crs)
  const skipped = skippedNote(file.skipped)
  return (
    <div className={`flex flex-col gap-2.5 ${SMALL} ${BOX.info}`} data-testid="zone-import">
      <p>
        <strong className="wrap-anywhere text-[#E0F2FE]">{file.filename}</strong>:{' '}
        {t('cp.zones.import.found', { n: file.parts.length })}
      </p>
      {file.needsCrs && (
        <>
          <p>
            {t('cp.zones.import.crs')}
            {file.crsHint && ` ${t('cp.area.importCrsHint', { crs: file.crsHint })}`}
          </p>
          <SelectBox
            value={crs}
            aria-label={t('cards.crs')}
            data-testid="zone-import-crs"
            onChange={(e) => setCrs(e.target.value)}
          >
            {CRS_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </SelectBox>
        </>
      )}
      {note && <p>{t(note.key, note.vars)}</p>}
      {skipped && <p data-testid="zone-import-skipped">{t(skipped.key, skipped.vars)}</p>}
      <Switch
        label={t('cp.zones.import.nofly')}
        description={t('cp.zones.import.noflyHint')}
        checked={noFly}
        onChange={setNoFly}
        testId="zone-import-nofly"
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="primary" onClick={() => add({ noFly, crs })}>
          {t('cp.zones.import.add')}
        </Button>
        <Button onClick={cancel}>{t('cp.area.cancel')}</Button>
      </div>
    </div>
  )
}

/** @param {{t: (key: string, vars?: Record<string, any>) => string, zoneImport: any}} props */
export default function ZoneImport({ t, zoneImport }) {
  const { file, error, left, dismissLeft, read } = zoneImport
  return (
    <>
      {file ? (
        <ZoneFileBox t={t} zoneImport={zoneImport} />
      ) : (
        <ImportButton
          label={t('cp.zones.import')}
          title={t('cp.zones.importTitle')}
          onFile={read}
          accept=".kml,.kmz,.geojson,.json,.zip"
          testId="zone-import-file"
        />
      )}
      {left.length > 0 && (
        <Notice testId="zone-import-left">
          <div className="flex flex-col items-start gap-1">
            {left.map(({ code, vars }) => (
              <p key={code}>{t(`cp.zones.note.${code}`, vars)}</p>
            ))}
            <Button variant="ghost" size="sm" onClick={dismissLeft}>
              {t('cp.zones.closeNote')}
            </Button>
          </div>
        </Notice>
      )}
      {error && (
        <Notice tone="error" testId="zone-import-error">
          {errorText(error, t)}
        </Notice>
      )}
    </>
  )
}
