/**
 * O relatório de uma missão de tests/lib/missao-com-zonas.mjs, montado como no App:
 * as fichas das bases, os totais da operação e o componente inteiro, em texto corrido.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import MissionReport from '../../src/components/MissionReport.jsx'
import { LangContext } from '../../src/i18n.jsx'
import { summarizeBases } from '../../src/mission/baseLayout.js'
import { baseFieldSheets } from '../../src/mission/fieldSheet.js'
import { timeModelFor } from '../../src/mission/magnetometer.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { withRouteLengths } from '../../src/mission/reliefTimes.js'

/** As propriedades do relatório de `mission()`, com os voos como o painel os mostra. */
export function reportProps({ m, layout, project }, extra = {}) {
  const blocks = withRouteLengths(m.blocks, m.terrainResult)
  const { groundS } = timeModelFor(m.params, m.sensor.type)
  const rows = layout?.hasBases
    ? summarizeBases({ bases: project.bases, layout, zones: {}, defaultRadiusM: 20 })
    : []
  return {
    missionName: 'm',
    params: m.params,
    sensor: m.sensor,
    spacing: m.spacingM,
    interval: m.intervalM,
    gsd: m.gsdCm,
    footprint: m.footprint,
    stats: m.planOk.stats,
    lines: m.planOk.lines,
    ring: project.ring,
    blocks,
    bases: rows,
    baseLayout: layout,
    baseSheets: layout?.hasBases ? baseFieldSheets({ rows, layout, blocks, vlosM: 1000 }) : [],
    ops: opsSummary({
      blocks,
      byBlock: layout?.byBlock ?? null,
      groundS,
      bases: project.bases.length,
      usefulMin: m.batteryMin,
      sets: null,
    }),
    ...extra,
  }
}

/** O texto de um componente, com um espaço entre elementos. */
export function textOf(component, props, lang = 'pt') {
  const html = renderToStaticMarkup(
    createElement(LangContext.Provider, { value: lang }, createElement(component, props)),
  )
  return html
    .replace(/<style>.*?<\/style>/gs, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
}

/** O texto do relatório. */
export const reportText = (props, lang = 'pt') => textOf(MissionReport, props, lang)
