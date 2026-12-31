/*
 * Pacote R-C da revisao do codigo (M3-T13): o dicionario PT/EN contra o
 * codigo. Hoje esta coerente so por cuidado — retirar uma chave usada num
 * componente ou acrescentar uma {variavel} so numa lingua passava em tudo e
 * o operador via a chave crua ou um {x} por substituir.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { LINK_WARNINGS } from '../../src/mission/linkFlights.js'
import { inspectRelief } from '../../src/mission/inspectRelief.js'
import DICT, { LangContext, translate } from '../../src/i18n.jsx'
import * as dicts from '../../src/i18n/dict.bases.js'
import cardsDict from '../../src/i18n/dict.cards.js'
import errorsDict from '../../src/i18n/dict.errors.js'
import controlPanelDict from '../../src/i18n/dict.controlPanel.js'
import missionModesDict from '../../src/i18n/dict.missionModes.js'
import preflightDict from '../../src/i18n/dict.preflight.js'
import settingsDict from '../../src/i18n/dict.settings.js'
import windowsDict from '../../src/i18n/dict.windows.js'
import operationDict from '../../src/i18n/dict.operation.js'
import templatesDict from '../../src/i18n/dict.templates.js'
import guideDict from '../../src/i18n/dict.guide.js'
import drawDict from '../../src/i18n/dict.draw.js'
import specDict from '../../src/i18n/dict.spec.js'
import importsDict from '../../src/i18n/dict.imports.js'
import airspaceDict from '../../src/i18n/dict.airspace.js'
import { CAPITANIAS } from '../../src/data/capitanias.js'
import { PLAN_ROUTES } from '../../src/data/planosNatureza.js'
import { ZONE_TYPES } from '../../src/mission/airspace/check.js'
import { capitaniaSaid, dateTime, zoneSaid } from '../../src/i18n/airspace.js'
import { AIRSPACE_CODES, airspaceItems } from '../../src/mission/airspace/preflightItems.js'
import { COUNTED_ITEMS, preflightText } from '../../src/i18n/preflight.js'
import { shortHint, shortText } from '../../src/i18n/sets.js'
import { BaseSheetPage } from '../../src/components/BaseFieldSheets.jsx'
import FirstSteps from '../../src/components/FirstSteps.jsx'
import MissionTemplates from '../../src/components/MissionTemplates.jsx'
import {
  AIRCRAFT,
  DEFAULT_CUSTOM_SENSOR,
  PAYLOADS,
  declaredStandIn,
} from '../../src/data/drones.js'
import { useMissionGuide } from '../../src/hooks/useMissionGuide.js'
import { paceWarning, speedLoweredText } from '../../src/i18n/pace.js'
import { demDoubtVars } from '../../src/mission/demCheck.js'
import { photoPace } from '../../src/mission/photoPace.js'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { magVerdict } from '../../src/mission/magnetometer.js'
import { defaultEquipment, flightsVsSets } from '../../src/mission/equipment.js'
import { zoneNotice } from '../../src/mission/fieldSheet.js'
import { MODE_CONFIGS, captureTemplate } from '../../src/mission/missionTemplates.js'
import { AREA_MIN_M2, AREA_MIN_WIDTH_M } from '../../src/mission/limits/geometry.js'
import { followErrorText, planErrorText } from '../../src/mission/planError.js'
import { DEFAULT_SAFETY } from '../../src/mission/safety.js'
import { zoneNames } from '../../src/mission/outsideZones.js'
import { ZONE_SHAPES, madeNote, makeZones, zoneLeftOut } from '../../src/mission/zones.js'
import { importNote } from '../../src/mission/zoneImport.js'
import { PREFLIGHT_COLUMNS, PREFLIGHT_TABLES } from '../../src/mission/preflightGroups.js'
import {
  FINISH_ACTIONS,
  RC_LOST_ACTIONS,
  RC_LOST_MODES,
  WPML_VERSIONS,
} from '../../src/utils/exporters.js'
import { errorText } from '../../src/utils/appError.js'
import { applyCircularTerrain, generateCircularPlan } from '../../src/utils/circular.js'
import { composeCellPlans } from '../../src/utils/geo.js'
import { parseAreaFile } from '../../src/utils/importArea.js'
import { pickLine } from '../../src/utils/importLine.js'
import { simplifyRing } from '../../src/utils/importArea.js'
import { importNotes } from '../../src/hooks/areaGeometry/importFile.js'
import { terrainFollowLines } from '../../src/utils/terrain.js'
import { itemUses, keyUses, literalsOf, propTexts, thrownTexts } from '../lib/i18n-uso.mjs'

const SRC = fileURLToPath(new URL('../../src/', import.meta.url))

/** Todos os ficheiros .js/.jsx de src, recursivamente. */
function sources(dir = SRC, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) sources(p, out)
    else if (/\.(js|jsx)$/.test(name)) out.push(p)
  }
  return out
}
const code = sources().map((p) => ({ p, text: readFileSync(p, 'utf8') }))
const vars = (s) => [...String(s).matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort()

const isDict = (p) => /[\\/]i18n[\\/]dict\.\w+\.js$/.test(p)
const where = (p, line) => `${p.slice(SRC.length)}:${line}`
/** O codigo de um ficheiro de src. */
const read = (p) => readFileSync(join(SRC, p), 'utf8')
const errorsIn = (...files) => files.flatMap((p) => propTexts(read(p), 'error'))
/** Os modulos de geo.js. */
const GEO = readdirSync(join(SRC, 'utils/geo')).map((f) => `utils/geo/${f}`)
const missing = (key, passed) => vars(DICT[key]?.pt).filter((v) => !passed.has(v))

// os usos com a chave por inteiro, e as familias (`x.*`) que so a correr se
// completam; um `*` sozinho e uma chave que vem de uma tabela, apanhada pelos
// textos escritos no codigo
const uses = code
  .filter(({ p }) => !isDict(p) && !/[\\/]i18n\.jsx$/.test(p))
  .flatMap(({ p, text }) => keyUses(text).map((u) => ({ ...u, at: where(p, u.line) })))
const whole = uses.filter((u) => !u.key.includes('*'))
const families = uses.filter((u) => u.key.includes('*') && /[a-z]/i.test(u.key))
const items = itemUses(read('mission/preflight.js'))

const MODES = Object.keys(MODE_CONFIGS)
/** Os textos de cada passo dos primeiros passos: `guide.<passo>.<nota>`. */
const GUIDE = {
  area: 'first invalid done',
  terrain: 'todo loading failed outside follow done',
  parameters: 'todo failed done',
  objective: 'todo unfit done',
  calibration: 'todo off done pick skip',
  base: 'todo done pick skip',
  export: 'todo ready done',
  foot: 'first todo done pick',
  faceParams: 'todo camera failed confirm done pick',
  clearance: 'todo loading failed outside short done pick skip',
  takeoff: 'loading failed onBase pick',
  poi: 'first todo done pick',
  orbitParams: 'todo failed confirm done pick',
  axis: 'first todo done pick',
  circles: 'todo tooMany failed done',
}
/** E os do modo que os diz de outra maneira, sem titulo proprio. */
const GUIDE_OWN = {
  takeoffFace: 'todo confirm done skip',
  takeoffOrbit: 'todo confirm done skip',
  terrainCorridor: 'todo failed outside done',
  parametersCorridor: 'todo failed done',
  baseCorridor: 'done',
  areaCircular: 'todo done pick',
  terrainCircular: 'todo failed outside',
  baseCircular: 'done',
}
const guideNotes = (steps) =>
  Object.entries(steps).flatMap(([k, notes]) => notes.split(' ').map((n) => `${k}.${n}`))

/**
 * O que completa cada familia: lido do codigo onde o ha, senao escrito aqui.
 * Uma familia nova no codigo tem de entrar nesta tabela.
 */
const FAMILIES = {
  'cp.mag.overlapUnused.*': ['cells', 'kept', 'area', 'grid'],
  // o que opsSummary contou das deslocações
  'time.transit.*': ['none', 'estimated', 'bases'],
  // porque a proposta deixou duas bases perto (BasesPanel)
  'bases.near.*': ['reach', 'max', 'spare', 'sight'],
  'preflight.*': [
    ...items.map((x) => x.code).filter((c) => !c.includes('*')),
    ...Object.values(AIRSPACE_CODES),
  ],
  'air.region.*': ['mainland', 'azores', 'madeira'],
  'air.group.*': ['air', 'nature', 'military', 'coast', 'notam'],
  'air.legend.*': ['prohibited', 'restricted', 'limited', 'small', 'coast', 'shore', 'mission'],
  'air.ask.*': ['icnf', 'aan', 'ifcn', 'anacSpec', 'anacAbove', 'azores'],
  'air.plan.*': [...new Set(Object.values(PLAN_ROUTES))],
  'air.worst.*': [...ZONE_TYPES.filter((x) => x !== 'info'), 'coast', 'none', 'unread'],
  'air.do.*': ZONE_TYPES.filter((x) => x !== 'info'),
  'air.msg.*': ['runway', 'aerodrome', 'heliport', 'afis'],
  'air.coast.*': [...new Set(CAPITANIAS.map((c) => c.rule))],
  'air.note.*': [...new Set(CAPITANIAS.flatMap((c) => c.notes ?? []))],
  // os que contam, no singular (i18n/preflight.js)
  'preflight.*One': COUNTED_ITEMS,
  'preflight.takeoff-*': errorsIn('mission/takeoffRef.js'),
  'preflight.p1-focus-*': ['unset', 'first'],
  'preflight.section.*': ['block', 'warn', 'info'],
  'preflight.group.*': Object.keys(PREFLIGHT_TABLES),
  'preflight.worst.*': Object.keys(PREFLIGHT_TABLES).filter((c) => PREFLIGHT_TABLES[c].worst),
  'preflight.groupNote.*': Object.keys(PREFLIGHT_TABLES).filter((c) => PREFLIGHT_TABLES[c].note),
  'preflight.col.*': Object.keys(PREFLIGHT_COLUMNS),
  'preflight.cell.*': Object.keys(PREFLIGHT_COLUMNS),
  // as duvidas de uma importacao (importCheck.js), as que nao se escrevem por inteiro
  'imp.ask.*': ['swapped', 'outside'],
  'imp.ask.far.*': ['area', 'base'],
  // as cotas duvidosas de um MDT (demCheck.js)
  'imp.dem.*': propTexts(read('mission/demCheck.js'), 'kind'),
  // os codigos dos erros sao usos por inteiro (`new AppError('x')`)
  'err.*': [],
  'export.err.*': [
    'unknown',
    ...thrownTexts(read('utils/exporters.js'), 'MissionExportError'),
    ...thrownTexts(read('hooks/useAreaMission.js'), 'MissionExportError'),
    ...thrownTexts(read('mission/exportParams.js'), 'MissionExportError'),
    ...errorsIn('mission/calibrationFile.js'),
  ],
  'takeoff.err.*': errorsIn('mission/takeoffRef.js'),
  'lidar.error.*': errorsIn('mission/lidarProposal.js'),
  'lidar.limit.*': ['photos', 'aircraft'],
  // lidarPointDensity.minimumWhy (src/utils/geo/sensor.js)
  'stats.densityMinNone.*': ['profile', 'overlap', 'edge', 'terrain'],
  // SensorControls.why (src/data/sensorTypes.js)
  'cp.flight.fixed.*': ['pointCloud', 'lidar'],
  'cp.area.planError.*': [
    ...errorsIn(
      ...GEO,
      'mission/splitChoices.js',
      'mission/areaPipeline/plan.js',
      'mission/planSize.js',
    ).filter(
      // com textos proprios: cp.area.tooManyLines e o aviso das celulas
      (c) => !['too-many-lines', 'too-many-cells'].includes(c),
    ),
  ],
  'co.err.*': errorsIn('utils/corridor.js'),
  'ci.err.*': errorsIn('utils/circular.js').filter((c) => !/terrain/.test(c)),
  'fp.error.*': errorsIn('utils/faceMode.js'),
  'orb.err.*': errorsIn('utils/orbit.js'),
  'co.split.err.*': ['too-many-flights'],
  'cp.terrain.err.*': ['ref-outside-terrain', 'no-plan', 'terrain-failed'],
  'co.terrain.err.*': ['terrain-not-loaded', 'ref-outside-terrain', 'no-plan', 'terrain-failed'],
  'ci.terrain.err.*': ['terrain-not-loaded', 'ref-outside-terrain', 'terrain-nodata'],
  'cp.split.cellGap.*': propTexts(read('mission/splitChoices.js'), 'kind'),
  'cp.split.outOfSight.*': ['cells', 'lines', 'zone', 'other'],
  'cp.zones.shape.*': ZONE_SHAPES,
  'cp.zones.how.*': ZONE_SHAPES,
  // os problemas de uma zona, e o que useZones diz do que fez
  'cp.zones.note.*': [
    ...propTexts(read('mission/zones.js'), 'code'),
    ...ZONE_SHAPES.map((s) => `few-${s}`),
    ...['made-survey', 'made-nofly', 'clipped', 'inset', 'as-drawn'],
    ...['whole-again', 'whole-merged', 'cut-unknown'],
    ...['made-outside', 'now-outside', 'import-beyond', 'import-far'],
    ...['left-out', 'min-vertices', 'bad-area', 'small-area', 'same-point'],
    // depois de importar (mission/zoneImport.js)
    ...['imported-survey', 'imported-nofly', 'import-none', 'import-ignored'],
    ...['clipped', 'inset', 'filled', 'outside', 'overlap', 'covers', 'bad'].map(
      (k) => `import-${k}`,
    ),
  ],
  // o que impede um ponto escrito, em coordenadas ou pelo lado
  'coord.err.*': [...propTexts(read('mission/coordinates.js'), 'error'), 'same', 'far'],
  'cp.drone.position.*': ['0', '1', '2'],
  'cp.drone.positionShort.*': ['0', '1', '2'],
  'cp.acq.scan.*': PAYLOADS.L3.acquisition.scanModes,
  'cp.acq.scanUse.*': PAYLOADS.L3.acquisition.scanModes,
  'cp.acq.photo.*': PAYLOADS.L3.acquisition.photoSizes,
  'cards.sum.trigger.*': ['distance', 'time', 'waypoint'],
  'mode.*': ['area', 'geo', ...MODES],
  'tpl.figures.*': MODES,
  'tpl.menuTitle.*': MODES,
  'tpl.nameHint.*': MODES,
  'tpl.check.*': MODES,
  'fp.short.*': ['bottom', 'corner', 'unverified', 'clearance', 'noData'],
  'op.capture.*': ['photo', 'video', 'multi'],
  'op.capture.*Desc': ['photo', 'video', 'multi'],
  'safety.finish.*': FINISH_ACTIONS,
  'safety.finishShort.*': FINISH_ACTIONS,
  'safety.rcLost.*': RC_LOST_MODES,
  'safety.rcAction.*': RC_LOST_ACTIONS,
  'safety.actionShort.*': RC_LOST_ACTIONS,
  'safety.wpmlVersion.*': WPML_VERSIONS.map((v) => v.replaceAll('.', '')),
  // o resumo das accoes de seguranca nos paineis da face, orbita, corredor e circular
  'mp.safety.end.*': FINISH_ACTIONS,
  'mp.safety.act.*': RC_LOST_ACTIONS,
  'guide.*': [...Object.keys(GUIDE), ...guideNotes(GUIDE), ...guideNotes(GUIDE_OWN)],
  // as chaves destas sao as de cima
  'guide.*.*': [],
  'guide.*.first': [],
  'guide.*.pick': [],
  'guide.*.skip': [],
  // os avisos que a mudanca que liga os voos traz (linkFlights.js)
  'preflight.act.linkWarn.*': LINK_WARNINGS.map(([name]) => name),
  'guide.obj.*': ['map', 'derivatives', 'modelling'],
  'guide.side.*': ['left', 'right'],
  // o que o Ctrl+Z desfez (undoText.js, e o que cada passo diz de si)
  'undo.what.*': [
    ...propTexts(read('mission/undoText.js'), 'code'),
    ...['baseAdded', 'baseRemoved', 'baseMoved', 'baseRadius'].flatMap((k) => [k, `${k}One`]),
    ...['zoneAdded', 'zoneRemoved', 'zoneEdited', 'zoneKind'].flatMap((k) => [k, `${k}One`]),
    ...['areaDrawn', 'areaCleared', 'field', 'params', 'split', 'drone', 'battery'],
    ...['equipment', 'terrain', 'safety', 'name', 'lidar', 'link', 'redivide'],
  ],
  // o que se muda, na pergunta dos voos feitos (useGuardedSettings e os que perguntam por si)
  'flownMarks.what.*': [
    ...['field', 'calibration', 'params', 'split', 'cells', 'drone', 'battery', 'equipment'],
    ...['terrain', 'safety', 'name', 'template', 'lidar', 'link', 'mode', 'baseMove', 'baseAdd'],
    ...['baseRemove', 'baseRadius', 'basesPropose', 'assign', 'automatic', 'redivide'],
    ...['axis', 'foot', 'poi', 'undo', 'redo', 'relief'],
  ],
  // porque deixaram de contar voos feitos (FlownLostNotice)
  'flownLost.limit.*': ['vlosM', 'zoneRadiusM', 'zoneMaxReliefM'],
  'flownLost.why.*': ['dem', 'relief', 'other'],
}
const keysOf = (family) => FAMILIES[family].map((v) => family.split('*').join(v))

/** Entradas que nenhum codigo usa. */
const UNUSED = ['safety.checklistLine']

/**
 * As {variaveis} dos textos em que nenhuma chamada diz quais passa (vem de
 * outro ficheiro ou de um objecto espalhado). Quem as passa, indicado em cada
 * grupo, e chamado a serio no fim (FORNECEDORES).
 */
const PINNED = {
  // zoneSaid e capitaniaSaid (i18n/airspace.js), por preflightItems.js
  'preflight.airspace-prohibited': 'name what',
  'preflight.airspace-restricted': 'name what',
  'preflight.airspace-authorization': 'name what',
  'preflight.airspace-conditional': 'name what',
  'preflight.airspace-notam': 'name what',
  'preflight.airspace-coast': 'name what',
  'preflight.airspace-know': 'names',
  'preflight.airspace-old': 'when',
  'preflight.airspace-aan-unread': 'names',
  // os avisos do relevo nos pontos de inspecção (inspectRelief.js)
  'cp.inspect.backCollision': 'base h m',
  'cp.inspect.backLow': 'base h m',
  'cp.inspect.collision': 'a b m',
  'cp.inspect.low': 'a b m',
  'cp.inspect.outCollision': 'base h m',
  'cp.inspect.outLow': 'base h m',
  'cp.inspect.returnCollision': 'm need rth',
  'cp.inspect.returnLow': 'm need rth',
  'cp.inspect.transitHoles': 'base',
  // o aviso por cima do mapa (useZones.js, em ZoneNote.jsx)
  'cp.zones.note.made-survey': 'zones',
  'cp.zones.note.made-nofly': 'zones',
  'cp.zones.note.made-outside': 'zones',
  'cp.zones.note.now-outside': 'zones',
  'cp.zones.note.whole-again': 'zones',
  'cp.zones.note.whole-merged': 'zones',
  'cp.zones.note.cut-unknown': 'n',
  'cp.zones.note.overlap': 'n',
  'cp.zones.note.left-out': 'n',
  'cp.zones.note.small-area': 'minM2 minWidthM',
  'cp.zones.note.same-point': 'm',
  // importNote (mission/zoneImport.js)
  'cp.zones.note.imported-survey': 'zones',
  'cp.zones.note.imported-nofly': 'zones',
  'cp.zones.note.import-clipped': 'n',
  'cp.zones.note.import-inset': 'n',
  'cp.zones.note.import-filled': 'n',
  'cp.zones.note.import-outside': 'n',
  'cp.zones.note.import-overlap': 'n',
  'cp.zones.note.import-covers': 'n',
  'cp.zones.note.import-bad': 'n',
  'cp.zones.note.import-far': 'n',
  'cp.zones.note.import-beyond': 'zones',
  'cp.zones.note.import-ignored': 'lines points',
  // demDoubtVars (mission/demCheck.js), em DemCheckDialog.jsx
  'imp.dem.offset': 'global m own',
  'imp.dem.relief': 'ratio',
  'imp.dem.range': 'max min',
  // o erro de parseAreaFile, com outro texto (useZoneImport.js)
  'err.import.zones-no-polygon': 'n points what',
  // paceText e loweredText (photoPace.js), por i18n/pace.js, nos quatro paineis com disparo
  // a avaliação do cartão 3 com o magnetómetro (magVerdict)
  'cp.mag.fitOver': 'h max',
  'cp.mag.fitOverDerivatives': 'h max',
  'cp.mag.fitOverModelling': 'h max',
  'cp.mag.fitSourceLost': 'src',
  'cp.flight.triggerFast': 'm min pct s v vmax',
  'cp.flight.triggerFastStep': 'm min s v vmax',
  'cp.flight.triggerMin': 'm min pct v',
  'cp.flight.triggerMinStep': 'm min v',
  'cp.flight.speedLowered': 'asked min v',
  // planError.js
  'cp.area.planError.cell-uncovered': 'cells',
  'cp.area.planError.small-area': 'minM2 minWidthM',
  'ci.err.too-many-circles': 'max n',
  'ci.terrain.err.terrain-nodata': 'n',
  // pickLine (useLineImport.js)
  'li.simplified': 'from m to',
  // importNotes (areaGeometry/importFile.js)
  'ci.area.importParts': 'n',
  'imp.simplified': 'from m to',
  // flightsVsSets (equipment.js), por sets.js
  'sets.short': 'battery flights sets',
  'sets.shortDays': 'battery capacity days flights recharged sets',
  'sets.shortDaysHint': 'capacity days',
  // o aviso da zona da base (fieldSheet.js)
  'bases.a4.warnDrop': 'at drop relief req',
  // declaredStandIn (drones.js), na ficha e no relatorio
  'bases.a4.standInFlown': 'enums standIn',
  'bases.a4.standInUnflown': 'enums standIn',
  'bases.a4.warnReduced': 'at relief req',
  'bases.a4.warnZero': 'at drop relief req',
  // warn(...) de terrain.js
  'err.tf.min-relative': 'min rec',
  'err.tf.no-data': 'n total',
  'err.tf.capped': 'cap half height min n rise total',
  // a configuracao do modo (MODE_CONFIGS, missionTemplates.js)
  'tpl.figures.face': 'heightM standoffM',
  'tpl.figures.orbit': 'levelCount radiusM',
  'tpl.figures.corridor': 'altitude bufferM',
  'tpl.figures.circular': 'altitude radiusM',
  // os passos (guide.js), com as palavras de FirstSteps.jsx
  'guide.objective.unfit': 'h objective s',
  'guide.objective.done': 'h objective s',
  'guide.export.blocked': 'n',
  'guide.export.blockers': 'n',
  'guide.faceParams.confirm': 'h s side',
  'guide.faceParams.done': 'h s side',
  'guide.clearance.short': 'min',
  'guide.clearance.done': 'min',
  'guide.takeoff.onBase': 'b',
  'guide.orbitParams.confirm': 'h0 n r',
  'guide.orbitParams.done': 'h h0 n r',
  'guide.circles.tooMany': 'max n',
  'guide.circles.done': 'n',
  // sem uso (UNUSED)
  'safety.checklistLine': 'finish lost',
}

/**
 * Cada texto que um item do preflight preenche: o seu e, nos codigos que se
 * juntam numa tabela, a nota e as celulas.
 */
const itemTexts = items.flatMap((x) => {
  const own = x.code.includes('*')
    ? FAMILIES[`preflight.${x.code}`] && keysOf(`preflight.${x.code}`)
    : [`preflight.${x.code}`, ...(COUNTED_ITEMS.includes(x.code) ? [`preflight.${x.code}One`] : [])]
  const table = PREFLIGHT_TABLES[x.code]
  const shared = table
    ? [
        ...(table.note ? [`preflight.groupNote.${x.code}`] : []),
        ...(table.worst ? [`preflight.worst.${x.code}`] : []),
        ...table.cols.map((col) => `preflight.cell.${col}`),
      ]
    : []
  return [...(own ?? []), ...shared].map((key) => ({ ...x, key }))
})

describe('M3-T13: o dicionario contra o codigo', () => {
  test('cada chave usada no codigo tem entrada: directa, por escolha, por constante ou por tabela', () => {
    expect(whole.filter((u) => !DICT[u.key]).map((u) => `${u.at}: ${u.key}`)).toEqual([])
    // as escritas em tabelas e propriedades, que se traduzem noutro sitio: os
    // textos com ponto cuja primeira parte e a de alguma chave
    const roots = new Set(Object.keys(DICT).map((k) => k.split('.')[0]))
    const faltam = []
    for (const { p, text } of code) {
      if (isDict(p) || /[\\/]i18n\.jsx$/.test(p)) continue
      for (const k of literalsOf(text))
        if (/^[a-z][\w-]*(\.[\w-]+)+$/i.test(k) && roots.has(k.split('.')[0]))
          if (!DICT[k] && !DICT[`err.${k}`]) faltam.push(`${where(p, 0)} ${k}`)
    }
    expect(faltam).toEqual([])
  })

  test('cada familia do codigo esta na tabela, e cada chave dela tem entrada', () => {
    expect([...new Set(families.map((u) => u.key))].filter((k) => !FAMILIES[k])).toEqual([])
    for (const family of Object.keys(FAMILIES))
      expect(
        keysOf(family).filter((k) => !DICT[k]),
        family,
      ).toEqual([])
    // as que se lem do codigo leram-se
    for (const f of ['takeoff.err.*', 'lidar.error.*', 'cp.split.cellGap.*', 'export.err.*'])
      expect(FAMILIES[f].length, f).toBeGreaterThan(2)
  })

  test('cada entrada do dicionario e usada: nenhuma chave escapa a estes testes', () => {
    const seen = new Set([...whole.map((u) => u.key), ...Object.keys(FAMILIES).flatMap(keysOf)])
    for (const { p, text } of code)
      if (!isDict(p) && !/[\\/]i18n\.jsx$/.test(p))
        for (const k of literalsOf(text)) seen.add(k).add(`err.${k}`)
    expect(Object.keys(DICT).filter((k) => !seen.has(k))).toEqual(UNUSED)
  })

  test('cada {variavel} do texto e passada por quem o usa', () => {
    const faltam = []
    const checked = new Set()
    const check = (key, passed, at) => {
      if (!passed) return
      checked.add(key)
      for (const v of missing(key, passed)) faltam.push(`${at}: ${key} {${v}}`)
    }
    for (const u of whole) check(u.key, u.vars, u.at)
    for (const u of families)
      // os do guia tentam o texto do modo e depois o comum: estao em PINNED
      if (!u.key.startsWith('guide.')) for (const k of keysOf(u.key)) check(k, u.vars, u.at)
    for (const x of itemTexts) check(x.key, x.vars, `preflight.js:${x.line}`)
    expect(faltam).toEqual([])
    // a leitura do codigo nao se perdeu: quase todos os usos dizem as variaveis
    expect(whole.filter((u) => u.vars).length).toBeGreaterThan(2000)

    // e os que ela nao alcanca estao todos em PINNED, e so eles: um texto novo
    // com variaveis ou se verifica acima, ou entra na tabela
    const semVer = Object.keys(DICT).filter(
      (k) => !checked.has(k) && (vars(DICT[k].pt).length || vars(DICT[k].en).length),
    )
    expect(semVer.sort()).toEqual(Object.keys(PINNED).sort())
    for (const [k, names] of Object.entries(PINNED))
      for (const lang of ['pt', 'en'])
        expect([...new Set(vars(DICT[k][lang]))].join(' '), `${k} (${lang})`).toBe(names)
  })

  test('todas as entradas tem PT e EN, e as mesmas {variaveis} nas duas linguas', () => {
    const problemas = []
    for (const [k, v] of Object.entries(DICT)) {
      if (!v || typeof v.pt !== 'string' || !v.pt.trim()) problemas.push(`${k}: sem pt`)
      if (!v || typeof v.en !== 'string' || !v.en.trim()) problemas.push(`${k}: sem en`)
      if (v?.pt && v?.en && vars(v.pt).join() !== vars(v.en).join())
        problemas.push(`${k}: {${vars(v.pt)}} vs {${vars(v.en)}}`)
    }
    expect(problemas).toEqual([])
  })

  test('nenhuma chave definida em dois ficheiros (o spread esconderia a primeira)', () => {
    const base = readFileSync(join(SRC, 'i18n.jsx'), 'utf8')
    const baseKeys = [...base.matchAll(/^\s{2}'([a-zA-Z0-9.-]+)':/gm)].map((m) => m[1])
    const parts = [
      ['i18n.jsx', baseKeys],
      ['dict.controlPanel.js', Object.keys(controlPanelDict)],
      ['dict.missionModes.js', Object.keys(missionModesDict)],
      ['dict.preflight.js', Object.keys(preflightDict)],
      ['dict.settings.js', Object.keys(settingsDict)],
      ['dict.bases.js', Object.keys(dicts.default ?? dicts)],
      ['dict.cards.js', Object.keys(cardsDict)],
      ['dict.errors.js', Object.keys(errorsDict)],
      ['dict.windows.js', Object.keys(windowsDict)],
      ['dict.operation.js', Object.keys(operationDict)],
      ['dict.templates.js', Object.keys(templatesDict)],
      ['dict.guide.js', Object.keys(guideDict)],
      ['dict.draw.js', Object.keys(drawDict)],
      ['dict.spec.js', Object.keys(specDict)],
      ['dict.imports.js', Object.keys(importsDict)],
      ['dict.airspace.js', Object.keys(airspaceDict)],
    ]
    const vistas = new Map()
    const duplicadas = []
    for (const [file, keys] of parts)
      for (const k of keys) {
        if (vistas.has(k)) duplicadas.push(`${k} em ${vistas.get(k)} e ${file}`)
        else vistas.set(k, file)
      }
    expect(duplicadas).toEqual([])
    expect(vistas.size).toBe(Object.keys(DICT).length)
  })

  test('M3-C11: cada erro com codigo (AppError, avisos do relevo) tem texto, e nenhum Error cru em portugues', () => {
    const codigos = new Set()
    const crus = []
    for (const { p, text } of code) {
      if (p.endsWith('appError.js')) continue
      for (const m of text.matchAll(/new AppError\(\s*'([a-z.-]+)'/g)) codigos.add(m[1])
      for (const m of text.matchAll(/\bwarn\(\s*'([a-z.-]+)'/g)) codigos.add(m[1])
      for (const m of text.matchAll(/parseXml\([^)]*,\s*'([a-z.-]+)'\s*\)/g)) codigos.add(m[1])
      // um Error com texto em portugues (acentos) chegava cru ao ecra, tambem em EN
      for (const m of text.matchAll(/new Error\(\s*[`']([^`']*)[`']/g))
        if (/[áéíóúâêôãõç]/i.test(m[1])) crus.push(`${p.slice(SRC.length)}: ${m[1].slice(0, 60)}`)
    }
    expect(codigos.size).toBeGreaterThan(30)
    for (const c of codigos) expect(DICT[`err.${c}`], `err.${c}`).toBeTruthy()
    expect(crus).toEqual([])
  })

  test('cada codigo do preflight tem mensagem, e o item diz as variaveis que lhe passa', () => {
    const open = items.filter((x) => x.code.includes('*'))
    expect(open.filter((x) => !FAMILIES[`preflight.${x.code}`])).toEqual([])
    expect(new Set(itemTexts.map((x) => x.key)).size).toBeGreaterThan(110)
    expect(itemTexts.filter((x) => !DICT[x.key]).map((x) => `${x.line}: ${x.key}`)).toEqual([])
    for (const x of itemTexts) expect(x.vars, `${x.line}: ${x.key}`).not.toBeNull()
  })
})

describe('o singular dos itens do preflight', () => {
  const params = { n: 1, total: 9, min: 8, base: 'A', flight: 'A-1', m: 600, r: 400 }
  const said = (lang, code, n) =>
    preflightText((k, v) => translate(lang, k, v), { code, params: { ...params, n } })
  test('com 1, a frase e a do singular nas duas linguas; com mais, a de sempre', () => {
    for (const code of COUNTED_ITEMS) {
      const [pt, en] = [said('pt', code, 1), said('en', code, 1)]
      expect(pt, code).not.toMatch(/\b1 (de \d+ )?(voos|linhas|pontos|passagens)\b/)
      expect(en, code).not.toMatch(/\b1 (of \d+ )?(flights|lines|points|passes)\b/)
      expect(said('pt', code, 2), code).toBe(
        translate('pt', `preflight.${code}`, { ...params, n: 2 }),
      )
    }
    expect(said('pt', 'mag-few-lines', 1)).toContain('tem 1 linha;')
    expect(said('pt', 'vlos-no-base', 1)).toMatch(/^1 voo excede /)
    expect(said('pt', 'corridor-uncovered', 1)).toMatch(/^1 passagem do corredor fica /)
    expect(said('pt', 'corridor-uncovered', 3)).toMatch(/^3 passagens do corredor ficam /)
  })
  test('nenhum singular fica por usar', () => {
    const singular = Object.keys(preflightDict)
      .map((k) => /^preflight\.([a-z0-9-]+)One$/.exec(k)?.[1])
      .filter(Boolean)
    expect(singular.sort()).toEqual([...COUNTED_ITEMS].sort())
  })
})

/*
 * Quem passa as variaveis dos textos de PINNED, chamado a serio: um campo com
 * outro nome (o `r` da orbita em guide.js, um dos de flightsVsSets) deixava um
 * {r} no ecra sem nenhum teste falhar.
 */
const P = ([x, y]) => [-8 + x / 87000, 39 + y / 111000]
const QUADRADO = [
  [0, 0],
  [400, 0],
  [400, 400],
  [0, 400],
].map(P)

/** Um `t` a serio que guarda o que lhe passam. */
function espia(lang) {
  const calls = []
  const t = (key, passed) => {
    calls.push({ key, passed: passed ?? {} })
    return translate(lang, key, passed)
  }
  return { t, calls }
}
/** Uma zona de 50 m com o canto em (d, d). */
const quadradinho = (d) =>
  [
    [d, d],
    [d + 50, d],
    [d + 50, d + 50],
    [d, d + 50],
  ].map(P)
/** Como o ZoneNote escreve uma nota. */
const notaDaZona = (t, { code, vars }) => t(`cp.zones.note.${code}`, vars)
/** Como os paineis escrevem uma nota de importacao. */
const notaDaImportacao = (t, { key, vars }) => t(key, vars)
/** O texto que um componente desenha, sem as etiquetas. */
function desenhado(lang, element) {
  const html = renderToStaticMarkup(createElement(LangContext.Provider, { value: lang }, element))
  const chars = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'" }
  return html.replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|#x27);/g, (_, c) => chars[c])
}
/** O que `fn(t)` traduz: a chave, o que lhe passou e o texto que saiu. */
const porT = (fn) => (lang) => {
  const { t, calls } = espia(lang)
  const text = fn(t)
  expect(calls).toHaveLength(1)
  return { ...calls[0], text }
}

const circulos = (over) =>
  generateCircularPlan(QUADRADO, {
    sensor: null,
    radiusM: 40,
    overlapPct: 30,
    altitude: 60,
    gimbalPitch: -45,
    frontOverlapPct: 70,
    speed: 5,
    ...over,
  })
const conjuntos = (battery) => {
  const eq = defaultEquipment()
  eq.aircraft.M300RTK.batteries = [{ ...eq.aircraft.M300RTK.batteries[0], ...battery }]
  return flightsVsSets(eq, 'M300RTK', eq.aircraft.M300RTK.batteries[0].id, 20)
}
const ficha = (radiusM, belowM) => ({
  base: { id: 'a', label: 'A', point: P([0, 0]) },
  flights: [],
  reduced: true,
  radiusM,
  requestedRadiusM: 100,
  cause: { atM: 20, reliefM: 11, belowM },
})
/** O aviso da folha A4 da base. */
const aviso = (sheet) => (lang) => {
  const el = createElement(BaseSheetPage, { sheet })
  return { passed: zoneNotice(sheet), text: desenhado(lang, el), inPage: true }
}
/** O primeiro aviso do seguimento de terreno com o codigo dado. */
const relevo = (code, elevationAt, opts) =>
  porT((t) => {
    const lines = [[P([0, 0]), P([300, 0])]]
    const { warnings } = terrainFollowLines({ elevationAt, resolutionM: 10 }, lines, {
      agl: 80,
      refElev: 100,
      ...opts,
    })
    return errorText(
      warnings.find((w) => w.code === code),
      t,
    )
  })

/** Um aviso do relevo dos pontos de inspecção: três a 40 m de altura, com a base a sul. */
const inspeccao = (key, cotaDe, safety = {}) =>
  porT((t) => {
    const pts = [P([0, 0]), P([300, 0]), P([0, 60])]
    const issue = inspectRelief(
      pts.map((point, i) => ({ label: `P${i + 1}`, point, heightM: 40 })),
      {
        base: { label: 'A', point: P([0, -260]) },
        elevationAt: (lon, lat) => cotaDe((lon + 8) * 87000, (lat - 39) * 111000),
        safety,
      },
    ).find((i) => i.key === key)
    return t(issue?.key, issue?.params)
  })
/** Uma cumeada entre a base e os pontos (ou noutro sítio), de `x0` para leste. */
const monte =
  (h, x0 = -Infinity, y0 = -140) =>
  (x, y) =>
    100 + (x > x0 ? h * Math.exp(-(((y - y0) / 15) ** 2)) : 0)
const ALTA = { takeOffSecurityHeightM: 160 }

/** A descricao de um modelo na lista de «Aplicar modelo». */
const modelo = (mode) => (lang) => {
  const tpl = captureTemplate('Modelo', {
    drone: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
    custom: DEFAULT_CUSTOM_SENSOR,
    payloadTuning: {},
    battery: defaultEquipment().aircraft.M3E.batteries[0],
    usefulMin: null,
    safety: DEFAULT_SAFETY,
    mode,
    config: MODE_CONFIGS[mode].defaults,
  })
  let text = ''
  // a lista so se desenha aberta: le-se do que o cartao passa ao menu
  const find = (node) => {
    if (Array.isArray(node)) node.forEach(find)
    else if (node?.props?.items) text = node.props.items[0].description
    else if (node?.props) find(node.props.children)
  }
  const Cartao = () => {
    find(MissionTemplates({ templates: { mode, list: [tpl], total: 1, unread: [] } }))
    return null
  }
  desenhado(lang, createElement(Cartao))
  return { passed: tpl.config, text, inPage: true }
}

const OK = { waypoints: [P([0, 0]), P([100, 0])] }
/**
 * O guia pelos hooks: o estado da missao que cada modo lhe da, com o que `over`
 * mudar, desenhado aberto (a lista) ou na linha compacta. Os textos do passo
 * `key`, com as palavras que o cartao traduz.
 */
const guia =
  (missionMode, key, over = {}, { expanded = true, confirmed = {} } = {}) =>
  (lang) => {
    const off = { isExported: () => false }
    const face = { ...MODE_CONFIGS.face.defaults, baseline: QUADRADO.slice(0, 2) }
    const orbit = { ...MODE_CONFIGS.orbit.defaults, poi: P([0, 0]) }
    const ui = { open: true, expanded, skipped: {}, confirmed }
    let guide
    const guarda = (g) => {
      guide = g.guide
    }
    const Guia = () => {
      const g = useMissionGuide({
        ui,
        missionMode,
        hw: { sensor: { type: 'camera' } },
        basesState: { bases: [{ id: 'a' }] },
        areaParams: { params: DEFAULT_PARAMS },
        geom: { ring: QUADRADO, validation: { valid: true } },
        area: { planOk: OK, exported: false },
        face: { ...off, faceConfig: face, facePlan: OK, sideConfirmed: false },
        orbit: { ...off, orbitConfig: orbit, orbitPlan: OK },
        corridor: { corridorConfig: {} },
        corridorOnTerrain: off,
        circular: { ...off, circularConfig: {}, circularPlan: null, circularCovers: true },
        routeView: { faceTakeoff: { mode: 'foot' }, orbitTakeoff: { mode: 'poi' } },
        terrainState: {
          terrain: { status: 'ready', data: { source: 'file' } },
          terrainCovers: true,
          terrainFollow: { enabled: true },
        },
        faceClearance: { ok: true },
        preflight: [],
        ...over,
      })
      guarda(g)
      return createElement(FirstSteps, { ...g, ui, mode: 'idle', missionMode })
    }
    const text = desenhado(lang, createElement(Guia))
    const { vars: passed, note } = guide.steps.find((x) => x.key === key)
    const words = { ...passed }
    for (const [k, dict] of [
      ['objective', 'obj'],
      ['side', 'side'],
    ])
      if (words[k]) words[k] = translate(lang, `guide.${dict}.${words[k]}`)
    return { passed, words, note, text, inPage: true }
  }
const mag = (over) => ({
  hw: { sensor: { type: PAYLOADS.R3.type } },
  areaParams: { params: { ...DEFAULT_PARAMS, altitude: 50, magObjective: 'map', ...over } },
})
const orbita = (poiHeightM) => ({
  orbit: {
    isExported: () => false,
    orbitConfig: { ...MODE_CONFIGS.orbit.defaults, poi: P([0, 0]), poiHeightM },
    orbitPlan: OK,
  },
})
const circular = (circularPlan) => ({
  circular: {
    isExported: () => false,
    circularConfig: {},
    circularCovers: true,
    circularPlan,
  },
})
const BLOQUEIOS = {
  preflight: ['x', 'y', 'x'].map((code) => ({ level: 'block', code })),
}
const NA_BASE = { mode: 'base', base: { label: 'B' } }

const ritmo = (mais) => photoPace({ askedM: 5, speed: 15, minS: 0.7, ...mais })

/** A frase de avaliação do cartão 3 com o magnetómetro, com 100 m de altura e linhas a 50 m. */
const avaliacao = (o) =>
  porT((t) => {
    const v = magVerdict({ altitudeM: 100, spacingM: 50, ...o })
    return t(v.key, v.vars)
  })

/**
 * Cada texto de PINNED: quem o preenche, e o que passa a mais (um objecto que
 * serve varios textos).
 * @type {Record<string, [(lang: string) => any, string?]>}
 */
/** O aviso do preflight do espaço aéreo com este código, como a missão o recebe. */
const espacoAereo = (code) => (lang) => {
  const now = Date.parse('2026-12-31T12:00:00Z')
  const tl = (k, v) => translate(lang, k, v)
  const zona = (type, group = 'air') => ({
    ...{ id: type, name: { pt: 'Zona', en: 'Zone' }, type, group, lowerM: 0, upperM: 120 },
    ...{ ref: 'AGL', message: { pt: 'Nota', en: 'Note' }, by: [], periods: [] },
  })
  const copy = { v: 1, at: '2026-12-01T00:00:00Z', zones: [] }
  const zones = [...ZONE_TYPES.map((x) => zona(x)), zona('prohibited', 'notam')]
  const found = /** @type {any} */ ({ zones, capitanias: [CAPITANIAS[0]] })
  const items = airspaceItems(
    found,
    { status: 'ready', copy, aan: { v: 1, at: copy.at, zones: [], unread: ['Leiria'] }, now },
    {
      zone: (z) => zoneSaid(tl, z, /** @type {any} */ (lang), now),
      capitania: (c) => capitaniaSaid(tl, c),
      when: (iso) => dateTime(iso, /** @type {any} */ (lang)),
    },
  )
  return porT((t) =>
    preflightText(
      t,
      items.find((i) => i.code === code),
    ),
  )(lang)
}
const FORNECEDORES = {
  ...Object.fromEntries(
    Object.values(AIRSPACE_CODES)
      .filter((c) => c !== AIRSPACE_CODES.unread && c !== AIRSPACE_CODES.aan)
      .map((c) => [`preflight.${c}`, [espacoAereo(c)]]),
  ),
  'bases.a4.standInFlown': [
    porT((t) => t('bases.a4.standInFlown', declaredStandIn(AIRCRAFT.M300RTK, PAYLOADS.R3))),
    'flown',
  ],
  'bases.a4.standInUnflown': [
    porT((t) => t('bases.a4.standInUnflown', declaredStandIn(AIRCRAFT.M400, PAYLOADS.R3))),
    'flown',
  ],
  // o texto do circular e da orbita serve-se dos mesmos valores, sem a percentagem
  'cp.mag.fitOver': [avaliacao({ altitudeM: 20 })],
  'cp.mag.fitOverDerivatives': [avaliacao({ spacingM: 150, objective: 'derivatives' })],
  'cp.mag.fitOverModelling': [avaliacao({ spacingM: 150, objective: 'modelling' })],
  'cp.mag.fitSourceLost': [avaliacao({ minSourceM: 50 })],
  'cp.flight.triggerFast': [porT((t) => paceWarning(t, ritmo({ alongM: 34 }).warn))],
  'cp.flight.triggerFastStep': [porT((t) => paceWarning(t, ritmo({}).warn)), 'pct'],
  'cp.flight.triggerMin': [
    porT((t) => paceWarning(t, ritmo({ alongM: 34, atMin: true }).warn)),
    's vmax',
  ],
  'cp.flight.triggerMinStep': [
    porT((t) => paceWarning(t, ritmo({ atMin: true }).warn)),
    'pct s vmax',
  ],
  'cp.flight.speedLowered': [
    porT((t) => speedLoweredText(t, ritmo({ speed: 7.1, askedSpeed: 15 }).lowered)),
  ],
  'cp.zones.note.made-nofly': [porT((t) => notaDaZona(t, madeNote(true, [2, 3])))],
  // como o useZones as diz, com os nomes de zoneNames
  ...Object.fromEntries(
    ['made-outside', 'now-outside', 'whole-again', 'whole-merged'].map((code) => [
      `cp.zones.note.${code}`,
      [porT((t) => notaDaZona(t, { code, vars: { zones: zoneNames([2, 3]) } }))],
    ]),
  ),
  'cp.zones.note.cut-unknown': [
    porT((t) => notaDaZona(t, { code: 'cut-unknown', vars: { n: 4 } })),
  ],
  'cp.zones.note.made-survey': [porT((t) => notaDaZona(t, madeNote(false, [1])))],
  'cp.zones.note.overlap': [
    porT((t) => {
      const points = quadradinho(100)
      const { error } = makeZones({ shape: 'polygon', points, ring: QUADRADO, holes: [points] })
      return notaDaZona(t, { code: error.code, vars: { n: error.n } })
    }),
  ],
  'cp.zones.note.left-out': [
    porT((t) => {
      // a area encolhe para sul da zona
      const nova = QUADRADO.map(([x, y]) => [x, 39 + (y - 39) / 8])
      const n = zoneLeftOut(QUADRADO, nova, [quadradinho(200)]) + 1
      return notaDaZona(t, { code: 'left-out', vars: { n } })
    }),
  ],
  ...Object.fromEntries(
    [
      ['imported-survey', 'zones', false],
      ['imported-nofly', 'zones', true],
      ...['clipped', 'inset', 'filled', 'outside', 'overlap', 'covers', 'bad', 'far'].map((k) => [
        `import-${k}`,
      ]),
      ['import-beyond'],
      ['import-ignored'],
    ].map(([code, , noFly = false]) => [
      `cp.zones.note.${code}`,
      [
        porT((t) => {
          const res = { rings: [quadradinho(100)], beyond: [quadradinho(-900)], far: 1 }
          for (const k of ['clipped', 'inset', 'filled', 'outside', 'overlap', 'covers', 'bad'])
            res[k] = 1
          const { items } = importNote(res, { noFly, last: 0, lines: 1, points: 2 })
          return notaDaZona(
            t,
            items.find((i) => i.code === code),
          )
        }),
      ],
    ]),
  ),
  ...Object.fromEntries(
    [
      { kind: 'offset', m: -300, own: 100, global: 400 },
      { kind: 'relief', ratio: 3.28 },
      { kind: 'range', min: 0, max: 40000 },
    ].map((d) => [
      `imp.dem.${d.kind}`,
      [porT((t) => t(`imp.dem.${d.kind}`, demDoubtVars(/** @type {any} */ (d))))],
    ]),
  ),
  'err.import.zones-no-polygon': [
    async (lang) => {
      const file = new File(['{"type":"Point","coordinates":[1,1]}'], 'z.geojson')
      const { params } = await parseAreaFile(file).catch((e) => e)
      return porT((t) => errorText({ code: 'import.zones-no-polygon', params }, t))(lang)
    },
  ],
  'cp.area.planError.cell-uncovered': [
    porT((t) => planErrorText('area', composeCellPlans(QUADRADO, [null, null]), t)),
    'max minM2 minWidthM n',
  ],
  'cp.area.planError.small-area': [
    porT((t) => planErrorText('area', { error: 'small-area' }, t)),
    'cells max n',
  ],
  'cp.zones.note.same-point': [
    porT((t) => notaDaZona(t, { code: 'same-point', vars: { m: 0.5 } })),
  ],
  'cp.zones.note.small-area': [
    porT((t) =>
      notaDaZona(t, {
        code: 'small-area',
        vars: { minM2: AREA_MIN_M2, minWidthM: AREA_MIN_WIDTH_M },
      }),
    ),
  ],
  'ci.err.too-many-circles': [
    porT((t) => planErrorText('circular', circulos({ radiusM: 2 }), t)),
    'cells minM2 minWidthM',
  ],
  'ci.terrain.err.terrain-nodata': [
    porT((t) => {
      const opts = { elevationAt: () => null, refElev: 100, agl: 60, speed: 5 }
      return followErrorText('circular', applyCircularTerrain(circulos(), opts), t)
    }),
    'msg',
  ],
  'li.simplified': [
    porT((t) => {
      const line = Array.from({ length: 900 }, (_, i) => P([i, 5 * Math.sin(i / 40)]))
      return t('li.simplified', pickLine([line]).simplified)
    }),
  ],
  'imp.simplified': [
    porT((t) => {
      const volta = Array.from({ length: 900 }, (_, i) => {
        const a = (i * Math.PI) / 450
        return P([400 * Math.cos(a), 400 * Math.sin(a)])
      })
      return notaDaImportacao(t, importNotes(simplifyRing(volta))[0])
    }),
  ],
  // o CircularPanel troca a nota das partes pela sua
  'ci.area.importParts': [
    porT((t) => t('ci.area.importParts', importNotes({ discardedParts: 2 })[0].vars)),
  ],
  'sets.short': [porT((t) => shortText(t, conjuntos({ count: 8 }), 'TB60')), 'short'],
  'sets.shortDays': [
    porT((t) => shortText(t, conjuntos({ count: 8, recharged: 4 }), 'TB60')),
    'short',
  ],
  'sets.shortDaysHint': [
    porT((t) => shortHint(t, conjuntos({ count: 8, recharged: 4 }))),
    'flights recharged sets short',
  ],
  'bases.a4.warnDrop': [aviso(ficha(10, 23)), 'kind r'],
  'bases.a4.warnReduced': [aviso(ficha(10, 0)), 'drop kind r'],
  'bases.a4.warnZero': [aviso(ficha(0, 23)), 'kind r'],
  'cp.inspect.collision': [inspeccao('cp.inspect.collision', monte(70, 50, 0))],
  'cp.inspect.low': [inspeccao('cp.inspect.low', monte(30, 50, 0))],
  'cp.inspect.outCollision': [inspeccao('cp.inspect.outCollision', monte(70))],
  'cp.inspect.outLow': [inspeccao('cp.inspect.outLow', monte(30))],
  'cp.inspect.backCollision': [inspeccao('cp.inspect.backCollision', monte(120), ALTA)],
  'cp.inspect.backLow': [inspeccao('cp.inspect.backLow', monte(95), ALTA)],
  'cp.inspect.returnCollision': [inspeccao('cp.inspect.returnCollision', monte(120, 60))],
  'cp.inspect.returnLow': [inspeccao('cp.inspect.returnLow', monte(90, 60))],
  'cp.inspect.transitHoles': [
    inspeccao('cp.inspect.transitHoles', (_, y) => (y > -150 && y < -120 ? null : 100)),
  ],
  'err.tf.min-relative': [relevo('tf.min-relative', () => 30)],
  'err.tf.no-data': [relevo('tf.no-data', () => null)],
  'err.tf.capped': [
    // um muro de 60 m a norte da linha
    relevo('tf.capped', (_, lat) => (lat > 39.0001 ? 160 : 100), { agl: 100, aglCapM: 120 }),
  ],
  ...Object.fromEntries(
    MODES.map((mode) => {
      const used = PINNED[`tpl.figures.${mode}`].split(' ')
      const rest = MODE_CONFIGS[mode].keys.filter((k) => !used.includes(k))
      return [`tpl.figures.${mode}`, [modelo(mode), rest.join(' ')]]
    }),
  ),
  'guide.objective.unfit': [guia('area', 'objective', mag({ manualSpacing: 400 }))],
  'guide.objective.done': [guia('area', 'objective', mag({ manualSpacing: 50 }))],
  'guide.export.blocked': [guia('area', 'export', BLOQUEIOS)],
  'guide.export.blockers': [guia('area', 'export', BLOQUEIOS, { expanded: false })],
  'guide.faceParams.confirm': [guia('face', 'faceParams')],
  'guide.faceParams.done': [
    guia('face', 'faceParams', {
      face: {
        isExported: () => false,
        faceConfig: { ...MODE_CONFIGS.face.defaults, baseline: QUADRADO.slice(0, 2) },
        facePlan: OK,
        sideConfirmed: true,
      },
    }),
  ],
  'guide.clearance.short': [guia('face', 'clearance', { faceClearance: { ok: false } })],
  'guide.clearance.done': [guia('face', 'clearance')],
  'guide.takeoff.onBase': [
    guia('face', 'takeoff', { routeView: { faceTakeoff: NA_BASE, orbitTakeoff: NA_BASE } }),
  ],
  'guide.orbitParams.confirm': [guia('orbit', 'orbitParams', orbita(0)), 'h'],
  'guide.orbitParams.done': [guia('orbit', 'orbitParams', orbita(12))],
  'guide.circles.tooMany': [guia('circular', 'circles', circular(circulos({ radiusM: 2 })))],
  'guide.circles.done': [guia('circular', 'circles', circular(circulos())), 'max'],
}

describe('quem preenche os textos de PINNED passa as variaveis que eles pedem', () => {
  test('todos tem quem os preencha, menos os que ninguem usa', () => {
    expect([...Object.keys(FORNECEDORES), ...UNUSED].sort()).toEqual(Object.keys(PINNED).sort())
  })

  for (const [key, [fornece, amais = '']] of Object.entries(FORNECEDORES))
    test.each(['pt', 'en'])(`${key} (%s)`, async (lang) => {
      const r = await fornece(lang)
      // o texto que se queria (e nao outro do mesmo sitio)
      if (r.key) expect(r.key).toBe(key)
      if (r.note) expect(key).toMatch(new RegExp(`^guide\\.\\w+\\.(${r.note}|blockers)$`))
      const names = [...PINNED[key].split(' '), ...amais.split(' ')].filter(Boolean).sort()
      expect(Object.keys(r.passed).sort()).toEqual(names)
      for (const v of vars(DICT[key][lang]))
        expect(String(r.passed[v]), v).not.toMatch(/^$|undef|NaN/)
      // e o que se le: o texto inteiro, sem nada por preencher
      const inteiro = translate(lang, key, r.words ?? r.passed)
      expect(vars(inteiro)).toEqual([])
      if (r.inPage) expect(r.text).toContain(inteiro)
      else expect(r.text).toBe(inteiro)
      expect(vars(r.text)).toEqual([])
    })
})
