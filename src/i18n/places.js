// De onde descola um voo, em texto: a base, ou o ponto de calibração do voo só com
// a figura do magnetómetro, que não é de nenhuma (`calibration`, baseFieldSheets).

/** «Base A», ou «Ponto de calibração». */
export const placeName = (t, sheet) =>
  sheet.calibration ? t('bases.calPoint') : t('bases.label', { label: sheet.label })

/** O que vai no círculo da cor do sítio: o rótulo da base, ou um alvo. */
export const placeBadge = (sheet) => (sheet.calibration ? '◎' : sheet.label)
