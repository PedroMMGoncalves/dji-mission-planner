/**
 * O relatório de uma missão de tests/lib/missao-com-zonas.mjs, montado como no App:
 * as fichas das bases, os totais da operação e o componente inteiro, em texto corrido.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import MissionReport from '../../src/components/MissionReport.jsx'
import { LangContext } from '../../src/i18n.jsx'
import { lidarAcquisition } from '../../src/data/drones.js'
import { summarizeBases } from '../../src/mission/baseLayout.js'
import { baseFieldSheets } from '../../src/mission/fieldSheet.js'
import { timeModelFor } from '../../src/mission/magnetometer.js'
import { opsSummary } from '../../src/mission/opsSummary.js'
import { midLineCalibrations } from '../../src/mission/pointCloud.js'
import { planSpec } from '../../src/mission/planSpec.js'
import { withRouteLengths } from '../../src/mission/reliefTimes.js'

/** O que o ficheiro da missão leva, como useFieldSheets o dá. */
export const specOf = ({ m, project }) =>
  planSpec({
    sensor: m.sensor,
    payload: m.payload,
    acquisition: lidarAcquisition(m.payload, m.tuning),
    params: m.params,
    speed: m.speed,
    spacingM: m.spacingM,
    footprint: m.footprint,
    pace: m.pace,
    gsdCm: m.gsdCm,
    terrainFollow: project.terrainFollow,
    midCalibrations: midLineCalibrations({
      plan: m.planOk,
      blocks: m.blocks,
      terrainResult: m.terrainResult,
    }),
  })

/** As propriedades do relatório de `mission()`, com os voos como o painel os mostra. */
export function reportProps(x, extra = {}) {
  const { m, layout, project } = x
  const spec = specOf(x)
  const blocks = withRouteLengths(m.blocks, m.terrainResult)
  const { groundS } = timeModelFor(m.params, m.sensor.type)
  const rows = layout?.hasBases
    ? summarizeBases({ bases: project.bases, layout, zones: {}, defaultRadiusM: 20 })
    : []
  return {
    missionName: 'm',
    // a velocidade que se voa, como a janela do relatório a recebe
    params: { ...m.params, speed: m.speed },
    sensor: m.sensor,
    spec,
    terrainFollowOn: Boolean(project.terrainFollow?.enabled),
    spacing: m.spacingM,
    gsd: m.gsdCm,
    footprint: m.footprint,
    stats: m.planOk.stats,
    lines: m.planOk.lines,
    ring: project.ring,
    blocks,
    bases: rows,
    baseLayout: layout,
    baseSheets: layout?.hasBases
      ? baseFieldSheets({ rows, layout, blocks, vlosM: 1000, params: spec })
      : [],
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
  return (
    html
      .replace(/<style>.*?<\/style>/gs, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|\u00a0/g, ' ')
      .replace(/&#x27;/g, "'")
      // por fim, para um «&amp;#x27;» não se descodificar duas vezes
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
  )
}

/** O texto do relatório. */
export const reportText = (props, lang = 'pt') => textOf(MissionReport, props, lang)
