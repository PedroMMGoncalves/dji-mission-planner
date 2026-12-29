// O voo de calibração do magnetómetro no seu ficheiro avulso: na gaveta do cartão 3 e, onde
// ele não entra na missão, no próprio cartão.
import { Button } from '../ui/Button.jsx'

/**
 * @param {{
 *   t: (key: string, vars?: Record<string, any>) => string,
 *   id: string,
 *   onExport: () => void,
 *   blocked: boolean,
 *   from: import('../../mission/calibrationFile.js').TakeoffBase|null,
 *   file: import('../../mission/calibrationFile.js').CalibrationFile|null,
 * }} props `id`: o do botão, que a página pode ter nos dois sítios; `blocked`: o preflight
 *   da missão bloqueia a exportação
 */
export function CalibrationExport({ t, id, onExport, blocked, from, file }) {
  // o botão apagado diz porquê: o erro da própria figura, se o tem, ou o preflight da missão
  const whyNot = !blocked
    ? null
    : file?.error
      ? // (nenhum dos erros da figura tem {d}, a distância entre pontos)
        t(`export.err.${file.error}`, { d: '' })
      : t('bases.export.blocked')
  return (
    <>
      <Button
        onClick={onExport}
        disabled={blocked}
        title={whyNot ?? undefined}
        aria-describedby={`${whyNot ? `${id}-why ` : ''}${id}-hint`}
        data-testid={id}
      >
        {t('cp.mag.calExport')}
      </Button>
      {whyNot && (
        <p id={`${id}-why`} className="text-xs leading-relaxed text-red-200">
          {whyNot}
        </p>
      )}
      <p id={`${id}-hint`} className="text-xs leading-relaxed text-slate-400">
        {t(from ? 'cp.mag.calExportHintBase' : 'cp.mag.calExportHint', { base: from?.label })}
        {from &&
          Number.isFinite(file?.transitS) &&
          ` ${t('cp.mag.calTransit', { min: (Number(file?.transitS) / 60).toFixed(1) })}`}
      </p>
    </>
  )
}
