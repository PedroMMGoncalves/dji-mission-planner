/*
 * Pacote R-C da revisao do codigo (M3-T13): o dicionario PT/EN contra o
 * codigo. Hoje esta coerente so por cuidado — retirar uma chave usada num
 * componente ou acrescentar uma {variavel} so numa lingua passava em tudo e
 * o operador via a chave crua ou um {x} por substituir.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import DICT from '../../src/i18n.jsx'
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
import { PAYLOADS } from '../../src/data/drones.js'
import { MODE_CONFIGS } from '../../src/mission/missionTemplates.js'
import { PREFLIGHT_COLUMNS, PREFLIGHT_TABLES } from '../../src/mission/preflightGroups.js'
import {
  FINISH_ACTIONS,
  RC_LOST_ACTIONS,
  RC_LOST_MODES,
  WPML_VERSIONS,
} from '../../src/utils/exporters.js'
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
  areaCircular: 'todo pick',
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
  'preflight.*': items.map((x) => x.code).filter((c) => !c.includes('*')),
  'preflight.takeoff-*': errorsIn('mission/takeoffRef.js'),
  'preflight.p1-focus-*': ['unset', 'first'],
  'preflight.section.*': ['block', 'warn', 'info'],
  'preflight.group.*': Object.keys(PREFLIGHT_TABLES),
  'preflight.groupNote.*': Object.keys(PREFLIGHT_TABLES).filter((c) => PREFLIGHT_TABLES[c].note),
  'preflight.col.*': Object.keys(PREFLIGHT_COLUMNS),
  'preflight.cell.*': Object.keys(PREFLIGHT_COLUMNS),
  // os codigos dos erros sao usos por inteiro (`new AppError('x')`)
  'err.*': [],
  'export.err.*': ['unknown', ...thrownTexts(read('utils/exporters.js'), 'MissionExportError')],
  'takeoff.err.*': errorsIn('mission/takeoffRef.js'),
  'lidar.error.*': errorsIn('mission/lidarProposal.js'),
  'cp.area.planError.*': [
    ...errorsIn('utils/geo.js', 'mission/splitChoices.js').filter(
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
  'cp.drone.position.*': ['0', '1', '2'],
  'cp.drone.positionShort.*': ['0', '1', '2'],
  'cp.acq.scan.*': PAYLOADS.L3.acquisition.scanModes,
  'cp.acq.photo.*': PAYLOADS.L3.acquisition.photoSizes,
  'cards.sum.trigger.*': ['distance', 'time', 'waypoint'],
  'mode.*': ['area', 'geo', ...MODES],
  'tpl.figures.*': MODES,
  'tpl.menuTitle.*': MODES,
  'tpl.nameHint.*': MODES,
  'tpl.check.*': MODES,
  'fp.short.*': ['bottom', 'unverified', 'clearance', 'noData'],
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
  'guide.obj.*': ['map', 'derivatives', 'modelling'],
  'guide.side.*': ['left', 'right'],
}
const keysOf = (family) => FAMILIES[family].map((v) => family.split('*').join(v))

/** Entradas que nenhum codigo usa. */
const UNUSED = ['safety.checklistLine']

/**
 * As {variaveis} dos textos em que nenhuma chamada diz quais passa (vem de
 * outro ficheiro ou de um objecto espalhado). Quem mudar uma aqui confirma
 * quem a passa, indicado em cada grupo.
 */
const PINNED = {
  // planError.js
  'cp.area.planError.cell-uncovered': 'cells',
  'ci.err.too-many-circles': 'max n',
  'ci.terrain.err.terrain-nodata': 'n',
  // pickLine (useLineImport.js)
  'li.simplified': 'from m to',
  // flightsVsSets (equipment.js), por sets.js
  'sets.short': 'battery flights sets',
  'sets.shortDays': 'battery capacity days flights recharged sets',
  'sets.shortDaysHint': 'capacity days',
  // o aviso da zona da base (fieldSheet.js)
  'bases.a4.warnDrop': 'at drop relief req',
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
    : [`preflight.${x.code}`]
  const table = PREFLIGHT_TABLES[x.code]
  const shared = table
    ? [
        ...(table.note ? [`preflight.groupNote.${x.code}`] : []),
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
