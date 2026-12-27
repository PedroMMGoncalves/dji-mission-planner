import { useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { errorText } from '../utils/appError.js'
import { CRS_OPTIONS } from '../utils/importArea.js'
import { SelectBox } from './Cards.jsx'
import { IconFolder } from './Icons.jsx'
import { Button } from './ui/Button.jsx'
import { Notice } from './ui/Notice.jsx'
import { BOX, SMALL } from './ui/boxes.js'

/**
 * Importar a geometria de um ficheiro, igual nos modos que a aceitam: a área
 * (Área, Geofísica e Circular), o eixo do Corredor e o pé da Face (#170).
 */

/**
 * O botão e o seu campo de ficheiro.
 * @param {{label: string, title: string, onFile: (file: File|undefined) => void,
 *   accept?: string, testId?: string}} props
 */
export function ImportButton({
  label,
  title,
  onFile,
  accept = '.kml,.geojson,.json,.zip,.kmz',
  testId,
}) {
  const ref = useRef(/** @type {HTMLInputElement|null} */ (null))
  return (
    <>
      <Button onClick={() => ref.current?.click()} title={title} icon={<IconFolder />} size="field">
        {label}
      </Button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        data-testid={testId}
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </>
  )
}

/**
 * O que a importação responde, por baixo do botão: a pergunta do sistema de
 * coordenadas (`pending`), o erro, e os avisos (`children`).
 * @param {{pending: {filename: string, crsHint?: string|null}|null, error: any,
 *   onCrs: (code: string) => void, onCancel: () => void, children?: any}} props
 */
export function ImportFeedback({ pending, error, onCrs, onCancel, children = null }) {
  const t = useT()
  const [crs, setCrs] = useState(CRS_OPTIONS[0].code)
  return (
    <>
      {pending && (
        <div className={`flex flex-col gap-2 ${SMALL} ${BOX.info}`}>
          <p>
            <strong className="text-[#E0F2FE]">{pending.filename}</strong>: {t('cp.area.crsPrompt')}
            {pending.crsHint && ` ${t('cp.area.importCrsHint', { crs: pending.crsHint })}`}
          </p>
          <SelectBox
            value={crs}
            id="crs-select"
            aria-label={t('cards.crs')}
            onChange={(e) => setCrs(e.target.value)}
          >
            {CRS_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </SelectBox>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" onClick={() => onCrs(crs)}>
              {t('cp.area.convert')}
            </Button>
            <Button onClick={onCancel}>{t('cp.area.cancel')}</Button>
          </div>
        </div>
      )}
      {error && (
        <Notice tone="error" testId="import-error">
          {errorText(error, t)}
        </Notice>
      )}
      {children}
    </>
  )
}

/** A resposta da importação de uma linha (useLineImport), com o que ficou de fora. */
export function LineImportFeedback({ lineImport }) {
  const t = useT()
  const { pending, error, notes, chooseCrs, reset } = lineImport
  return (
    <ImportFeedback pending={pending} error={error} onCrs={chooseCrs} onCancel={reset}>
      {notes.length > 0 && (
        <Notice testId="import-notes">
          {notes.map((n) => (
            <p key={n.key}>{t(n.key, n.vars)}</p>
          ))}
        </Notice>
      )}
    </ImportFeedback>
  )
}
