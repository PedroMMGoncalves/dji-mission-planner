// De onde descola um voo, em texto: a base, ou o ponto de calibração do voo só com
// a figura do magnetómetro, que não é de nenhuma (`calibration`, baseFieldSheets).

/** «Base A», «Ponto de calibração», ou «Sem base marcada» na face e na órbita sem ela. */
export const placeName = (t, sheet) =>
  sheet.target
    ? t('bases.noBase')
    : sheet.calibration
      ? t('bases.calPoint')
      : t('bases.label', { label: sheet.label })

/** O que vai no círculo da cor do sítio: o rótulo da base, ou um alvo. */
export const placeBadge = (sheet) => (sheet.calibration || sheet.target ? '◎' : sheet.label)
