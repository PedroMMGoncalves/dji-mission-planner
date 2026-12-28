/**
 * Uma área sem tamanho para se levantar (src/mission/areaSize.js): três pontos em linha
 * davam 0,00 ha e «pode exportar». Recusa-se ao desenhar, editar e importar, e um projecto
 * que a traga não dá plano.
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { importAreaFile, importWithCrs } from '../../src/hooks/areaGeometry/importFile.js'
import { areaTooSmall } from '../../src/mission/areaSize.js'
import { planErrorText } from '../../src/mission/planError.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import { validateRing } from '../../src/utils/geo.js'
import { translate } from '../../src/i18n.jsx'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const EM_LINHA = [em(0, 0), em(200, 0), em(400, 0)]
const TIRA = rect(0, 0, 100, 0.05)
/** Uma tira de 5 cm em L: o contorno à volta é grande, e ela não. */
const TIRA_EM_L = [
  ...[em(0, 0), em(100, 0), em(100, 100), em(99.95, 100)],
  ...[em(99.95, 0.05), em(0, 0.05)],
]
const AREA = rect(0, 0, 300, 200)

describe('o tamanho de uma área', () => {
  test.each([
    ['três pontos em linha', EM_LINHA, true],
    ['0,002 m²', rect(0, 0, 0.05, 0.04), true],
    ['100 m por 5 cm', TIRA, true],
    ['uma tira de 5 cm em L', TIRA_EM_L, true],
    ['4 por 4 m', rect(0, 0, 4, 4), true],
    ['10 por 10 m', rect(0, 0, 10, 10), false],
    ['uma estrada de 100 por 3 m', rect(0, 0, 100, 3), false],
  ])('%s', (_, ring, pequena) => {
    expect(areaTooSmall(ring)).toBe(pequena)
    expect(validateRing(ring)).toMatchObject({ valid: !pequena, small: pequena })
  })

  test('uma área que se cruza é um cruzamento, e não uma área pequena', () => {
    const laco = [em(0, 0), em(300, 200), em(300, 0), em(0, 200)]
    expect(validateRing(laco)).toMatchObject({ valid: false, small: false })
  })
})

describe('recusa-se à entrada', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
  })
  afterEach(() => s.fechar())
  const nota = () => s.geom.zones.zoneNote

  test('ao desenhar: o desenho fica, para se acertar', async () => {
    await s.act(() => s.geom.startDraw())
    for (const p of EM_LINHA) await s.act(() => s.geom.handleAreaClick(p))
    await s.act(() => s.geom.handleFinishDraw())
    expect([s.geom.ring, s.mode, s.draftVertices]).toEqual([null, 'draw', EM_LINHA])
    expect(nota()).toMatchObject({ error: true, items: [{ code: 'small-area' }] })
    await s.act(() => s.geom.handleAreaClick(em(200, 300)))
    expect(nota()).toBeNull()
    await s.act(() => s.geom.handleFinishDraw())
    expect(s.geom.ring).toHaveLength(4)
  })

  test('ao mexer ou tirar um vértice: a área fica como estava', async () => {
    const triangulo = [em(0, 0), em(300, 0), em(300, 200), em(150, 0.2)]
    await s.abrir({ version: 2, ring: triangulo, areaOrigin: 'draw' })
    await s.act(() => s.geom.zones.moveVertex(null, 2, em(300, 0.6)))
    expect(nota().items[0].code).toBe('small-area')
    await s.act(() => s.geom.zones.deleteVertex(null, 2))
    expect(nota().items[0].code).toBe('small-area')
    expect(s.geom.ring).toEqual(triangulo)
  })

  test('uma que já não o tinha corrige-se vértice a vértice', async () => {
    await s.abrir({ version: 2, ring: EM_LINHA, areaOrigin: 'draw' })
    expect(s.area.plan.error).toBe('small-area')
    await s.act(() => s.geom.zones.moveVertex(null, 1, em(200, 0.1)))
    expect(s.geom.ring[1]).toEqual(em(200, 0.1))
    await s.act(() => s.geom.zones.moveVertex(null, 1, em(200, 200)))
    expect(s.area.plan.error).toBeUndefined()
  })

  test('ao importar: a de antes fica, e diz-se porquê', async () => {
    const geojson = (ring) => ({
      name: 'a.geojson',
      text: async () => JSON.stringify({ type: 'Polygon', coordinates: [[...ring, ring[0]]] }),
    })
    const erros = []
    const postas = []
    const abre = (ring) =>
      importAreaFile({
        file: geojson(ring),
        setImportError: (e) => e && erros.push(e.code),
        setImportWarning() {},
        applyImportedRing: (r) => postas.push(r),
        onImportedMission: null,
        importedChange: null,
        editHistoryRef: { current: [] },
        setImportState() {},
        t: (k) => k,
      })
    await abre(TIRA)
    expect([erros, postas]).toEqual([['import.small-area'], []])
    await abre(AREA)
    expect([erros.length, postas.length]).toEqual([1, 1])
    // e depois de escolhido o sistema de coordenadas
    importWithCrs({
      code: 'EPSG:3763',
      importState: {
        parts: [
          {
            ring: [
              [0, 0],
              [50, 0],
              [100, 0.01],
            ],
            holes: [],
          },
        ],
      },
      setImportError: (e) => erros.push(e.code),
      setImportWarning() {},
      applyImportedRing: (r) => postas.push(r),
      setImportState() {},
      t: (k) => k,
    })
    expect([erros.at(-1), postas.length]).toEqual(['import.small-area', 1])
  })
})

test('um projecto com uma área assim não dá plano, e o preflight di-lo com os números', () => {
  const n = normalizeProject({ version: 2, ring: TIRA, areaOrigin: 'draw' })
  const m = planMissionFromProject(n)
  expect(m.planError).toBe('small-area')
  for (const lang of ['pt', 'en'])
    expect(planErrorText('area', { error: 'small-area' }, (k, v) => translate(lang, k, v))).toMatch(
      /25 m².* 1 m/,
    )
})
