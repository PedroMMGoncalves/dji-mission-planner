/**
 * Uma zona que atravessa o contorno, «nao levantar» e depois «nao sobrevoar»: volta com
 * a forma inteira. Cortada, a rota passava por cima da parte do obstaculo que tinha
 * saido, sem aviso. Nos hooks verdadeiros, e no plano que se exporta.
 *
 * O que NAO se verifica aqui: o mapa e o cartao (tests/e2e/cenarios/zona-cortada.mjs).
 */
import * as turf from '@turf/turf'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { noFlyInput } from '../../src/mission/areaPipeline/preflightInput.js'
import { noFlyPlan } from '../../src/mission/noFly.js'
import { preflightArea } from '../../src/mission/preflight.js'
import { normalizeProject } from '../../src/mission/project.js'
import { codes, em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const AREA = rect(0, 0, 1000, 800)
const PORTAO = rect(-50, 300, 100, 100)
const DENTRO = rect(400, 100, 100, 100)
const projecto = (mais = {}) => ({
  version: 2,
  missionName: 'zonas',
  ring: AREA,
  areaOrigin: 'draw',
  ...mais,
})

let s
beforeEach(async () => {
  s = await abrirSessao()
})
afterEach(() => s.fechar())

const zonas = () => s.geom.holes
const marcas = () => s.geom.split.noFlyZones
const fora = () => s.geom.split.outsideZones
const cortes = () => s.geom.split.cutZones
const nomes = () => s.geom.zones.zoneNumbers
const nota = () => s.geom.zones.zoneNote?.items.map((x) => x.code) ?? null
const faz = (f) => s.act(() => f(s.geom.zones))
const undo = () => s.act(() => s.geom.undoEdit())
const redo = () => s.act(() => s.geom.redoEdit())
const area = (ring) => turf.area(turf.polygon([[...ring, ring[0]]]))

describe('levantar e sobrevoar, para la e para ca', () => {
  test('a forma inteira volta, com o seu numero, e o Ctrl+Z e o Ctrl+Y levam-na', async () => {
    await s.abrir(projecto({ holes: [DENTRO], split: { outsideZones: [PORTAO] } }))
    await faz((z) => z.setZoneNoFly(1, false))
    expect([zonas().length, fora()]).toEqual([2, []])
    expect(area(zonas()[1])).toBeLessThan(area(PORTAO) * 0.51)
    expect(cortes()).toEqual([{ zones: [2], ring: PORTAO }])
    await faz((z) => z.setZoneNoFly(1, true))
    expect([zonas(), marcas(), fora(), cortes()]).toEqual([[DENTRO], [], [PORTAO], []])
    expect(nomes()).toEqual([1, 2])
    // a mensagem de «nao levantar» ja nao vale
    expect(nota()).toEqual(['whole-again'])
    await undo()
    expect([zonas().length, fora(), cortes().length]).toEqual([2, [], 1])
    await undo()
    expect([zonas(), fora(), cortes()]).toEqual([[DENTRO], [PORTAO], []])
    await redo()
    await redo()
    expect([zonas(), fora(), cortes()]).toEqual([[DENTRO], [PORTAO], []])
  })

  test('uma dentro da area muda de marca sem deixar a mensagem de antes', async () => {
    await s.abrir(projecto())
    await faz((z) => z.startZone())
    await faz((z) => z.setZoneShape('polygon'))
    for (const p of DENTRO) await s.act(() => s.geom.handleAreaClick(p))
    await s.act(() => s.geom.handleFinishDraw())
    expect(nota()).toEqual(['made-survey'])
    await faz((z) => z.setZoneNoFly(0, true))
    expect([nota(), marcas()]).toEqual([['made-nofly'], [0]])
    await faz((z) => z.setZoneNoFly(0, false))
    expect([nota(), marcas()]).toEqual([['made-survey'], []])
  })

  test('gravada e reaberta com a zona cortada, ainda sabe a forma inteira', async () => {
    await s.abrir(projecto({ split: { outsideZones: [PORTAO] } }))
    await faz((z) => z.setZoneNoFly(0, false))
    const g = JSON.parse(JSON.stringify(s.gravado()))
    expect(normalizeProject(g).corrected ?? []).toEqual([])
    await s.abrir(g)
    await faz((z) => z.setZoneNoFly(0, true))
    expect([zonas(), fora()]).toEqual([[], [PORTAO]])
  })

  test('partida em duas pela area: qualquer pedaco traz a zona toda, uma so vez', async () => {
    // uma area em U, e uma faixa que lhe atravessa os dois bracos
    const U = [
      [0, 0],
      [1000, 0],
      [1000, 800],
      [700, 800],
      [700, 200],
      [300, 200],
      [300, 800],
      [0, 800],
    ].map(([x, y]) => em(x, y))
    const FAIXA = rect(100, 500, 800, 60)
    await s.abrir(projecto({ ring: U, split: { outsideZones: [FAIXA] } }))
    await faz((z) => z.setZoneNoFly(0, false))
    expect([zonas().length, nomes()]).toEqual([2, [1, 2]])
    await faz((z) => z.setZoneNoFly(1, true))
    expect([zonas(), marcas(), fora(), nomes()]).toEqual([[], [], [FAIXA], [2]])
    expect(nota()).toEqual(['whole-again', 'whole-merged'])
    // apagado um pedaco, o outro continua a saber a forma inteira
    await undo()
    await faz((z) => z.deleteZone(0))
    await faz((z) => z.setZoneNoFly(0, true))
    expect([zonas(), fora()]).toEqual([[], [FAIXA]])
  })

  test('mexida entretanto, a zona fica com a forma antiga e com o que se lhe juntou', async () => {
    await s.abrir(projecto({ split: { outsideZones: [PORTAO] } }))
    await faz((z) => z.setZoneNoFly(0, false))
    const i = zonas()[0].findIndex((p) => p[0] > em(40, 0)[0])
    await faz((z) => z.moveVertex(0, i, em(120, 350)))
    await faz((z) => z.setZoneNoFly(0, true))
    const [nova] = fora()
    const poly = turf.polygon([[...nova, nova[0]]])
    for (const p of [em(-45, 305), em(-45, 395), em(45, 305), em(45, 395), em(110, 350)])
      expect(turf.booleanPointInPolygon(p, poly)).toBe(true)
  })

  test('a area cresceu e ja a contem: volta inteira, como zona de dentro', async () => {
    await s.abrir(projecto({ split: { outsideZones: [PORTAO] } }))
    await faz((z) => z.setZoneNoFly(0, false))
    await faz((z) => z.moveVertex(null, 0, em(-200, 0)))
    await faz((z) => z.moveVertex(null, 3, em(-200, 800)))
    await faz((z) => z.setZoneNoFly(0, true))
    expect([zonas(), marcas(), fora(), nomes()]).toEqual([[PORTAO], [0], [], [1]])
  })

  test('a area movida leva a forma inteira com a zona', async () => {
    await s.abrir(projecto({ split: { outsideZones: [PORTAO] } }))
    await faz((z) => z.setZoneNoFly(0, false))
    await s.act(() => s.geom.nudgeArea(100, 0))
    await faz((z) => z.setZoneNoFly(0, true))
    expect(fora()[0][0][0]).toBeCloseTo(em(50, 300)[0], 6)
    await undo()
    await undo()
    await faz((z) => z.setZoneNoFly(0, true))
    expect(fora()).toEqual([PORTAO])
  })

  test('se a forma inteira toca agora noutra zona, recusa e diz qual', async () => {
    await s.abrir(projecto({ split: { outsideZones: [PORTAO] } }))
    await faz((z) => z.setZoneNoFly(0, false))
    await faz((z) => z.startZone())
    await faz((z) => z.setZoneShape('circle'))
    await s.act(() => s.geom.handleAreaClick(em(-45, 350)))
    await faz((z) => z.finishCircle(10))
    expect(fora()).toHaveLength(1)
    await faz((z) => z.setZoneNoFly(0, true))
    expect([nota(), marcas()]).toEqual([['overlap'], []])
    expect(s.geom.zones.zoneNote.items[0].vars.n).toBe(2)
  })
})

test('importada «nao levantar» e cortada: guarda a forma do ficheiro', async () => {
  await s.abrir(projecto())
  const ficheiro = JSON.stringify({
    type: 'FeatureCollection',
    features: [DENTRO, PORTAO].map((r) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [[...r, r[0]]] },
    })),
  })
  await s.act(() => s.geom.zones.zoneImport.read(new File([ficheiro], 'z.geojson')))
  await faz((z) => z.zoneImport.add({ noFly: false }))
  expect([zonas().length, cortes().length]).toEqual([2, 1])
  await faz((z) => z.setZoneNoFly(1, true))
  expect([zonas(), marcas()]).toEqual([[DENTRO], []])
  expect(area(fora()[0])).toBeCloseTo(area(PORTAO), 0)
})

describe('um projecto antigo, sem a forma inteira', () => {
  // o que a versao anterior gravava: so o pedaco de dentro, a meio metro do contorno
  const CORTADA = rect(0.5, 300, 49.5, 100)
  const antigo = (split) => projecto({ holes: [DENTRO, CORTADA], split })

  test('abre, e diz qual zona pode estar cortada', async () => {
    await s.abrir(antigo({ noFlyZones: [0, 1] }))
    expect([zonas(), marcas()]).toEqual([
      [DENTRO, CORTADA],
      [0, 1],
    ])
    expect(cortes()).toEqual([{ zones: [2], ring: null }])
    expect(s.geom.noFly.cutUnknown).toEqual([2])
    // gravado outra vez, continua por saber
    const g = JSON.parse(JSON.stringify(s.gravado()))
    await s.abrir(g)
    expect(s.geom.noFly.cutUnknown).toEqual([2])
    // apagada, ou puxada para fora, deixa de o estar
    await faz((z) => z.deleteZone(1))
    expect([cortes(), s.geom.noFly.cutUnknown]).toEqual([[], []])
    await undo()
    await faz((z) => z.moveVertex(1, 0, em(-50, 300)))
    expect([fora().length, cortes(), s.geom.noFly.cutUnknown]).toEqual([1, [], []])
  })

  test('o preflight avisa, e a nota deixa de garantir a distancia', () => {
    const said = (split) => {
      const { ring, holes, split: sp } = normalizeProject(antigo(split))
      const noFly = noFlyInput(noFlyPlan(ring, holes, sp, 0), {
        isArea: true,
        waypoints: [em(200, 600), em(800, 600)],
        breaks: null,
        baseOf: () => null,
        sensor: { type: 'camera' },
        overshootM: 0,
        flightOfIndex: null,
      })
      return codes(
        preflightArea({ plan: { waypoints: [em(200, 600)], lines: [], stats: {} }, noFly }),
      ).filter((c) => /nofly/.test(c))
    }
    expect(said({ noFlyZones: [0] })).toEqual(['nofly-zones'])
    expect(said({ noFlyZones: [0, 1] })).toEqual(['nofly-zone-cut', 'nofly-zones-unheld'])
  })

  test('marcada agora «nao sobrevoar», di-lo na altura', async () => {
    await s.abrir(antigo({ noFlyZones: [0] }))
    expect(s.geom.noFly.cutUnknown).toEqual([])
    await faz((z) => z.setZoneNoFly(1, true))
    expect([nota(), marcas()]).toEqual([['cut-unknown'], [0, 1]])
    expect(s.geom.zones.zoneNote.error).toBe(true)
  })

  test('sem zonas junto ao contorno nao ha nada a dizer', () => {
    const n = normalizeProject(projecto({ holes: [DENTRO], split: { noFlyZones: [0] } }))
    expect(n.split.cutZones ?? []).toEqual([])
    expect(noFlyPlan(n.ring, n.holes, n.split, 0).cutUnknown).toEqual([])
  })
})
