/**
 * Os voos feitos do corredor, da face, da órbita e do circular: a aeronave e o sensor são de
 * todos os modos, e alguns usam a altura e as sobreposições da área. Uma mudança que lhes tire
 * a marca pergunta antes, como na área; uma que não lhes tire nenhuma, não. Com os hooks de
 * App.jsx (tests/lib/sessao-modos.mjs).
 */
import { afterEach, describe, expect, test } from 'vitest'
import { matchFlightLog, planFlights } from '../../src/mission/flownBlock.js'
import { modeFlights } from '../../src/mission/modeFlights.js'
import { computeZones } from '../../src/mission/baseLayout.js'
import { captureTemplate } from '../../src/mission/missionTemplates.js'
import { abrirModos } from '../lib/sessao-modos.mjs'

const O = [-8.2, 38]
const em = (x, y) => [O[0] + x / 87800, O[1] + y / 111000]
const RING = [em(0, 0), em(260, 0), em(260, 220), em(0, 220)]
const EIXO = [em(0, 0), em(700, 80), em(1500, 60)]
const PE = [em(0, 0), em(160, 0)]
/** Um monte suave, com relevo que cobre tudo. */
const RELEVO = {
  bbox: [O[0] - 0.05, O[1] - 0.05, O[0] + 0.05, O[1] + 0.05],
  elevationAt: (lon, lat) => 100 + (lon - O[0]) * 2500 + (lat - O[1]) * 3000,
}
const MODOS = ['corridor', 'face', 'orbit', 'circular']
const P1 = { aircraftId: 'M400', payloadId: 'P1' }
const L3 = { aircraftId: 'M400', payloadId: 'L3' }

let s
afterEach(async () => {
  await s?.fechar()
  s = null
})

/** Uma missão de cada modo, com a P1 na M400, e o separador `modo` aberto. */
async function abrir(modo, { terrain = null, prepara = null } = {}) {
  s = await abrirModos({ terrain })
  await s.act(() => {
    s.hw.setDrone(P1)
    s.areaParams.setParams((p) => ({ ...p, altitude: 80, frontOverlap: 75, sideOverlap: 65 }))
    s.geom.applyProjectGeometry({ ring: RING, holes: [], cells: null, areaOrigin: 'draw' })
    s.corridor.setCorridorConfig((c) => ({ ...c, centreline: EIXO }))
    s.face.setFaceConfig((c) => ({ ...c, baseline: PE }))
    s.orbit.setOrbitConfig((c) => ({ ...c, poi: em(60, 60) }))
    s.circular.setCircularConfig((c) => ({ ...c, enabled: true }))
  })
  if (prepara) await s.act(() => prepara(s))
  await s.act(() => s.abrirModo(modo))
}
/** Quantos voos do modo estão feitos, com o separador dele aberto. */
const feitos = async (modo) => {
  if (s.missionMode !== modo) await s.act(() => s.abrirModo(modo))
  return matchFlightLog(s.day.log.rows, s.voos()).done.size
}

describe('os voos de cada modo a partir do projecto são os que o separador exporta', () => {
  const CASOS = {
    'como estão': {},
    'com uma base e relevo': { terrain: RELEVO, bases: true },
    'com seguimento de terreno': {
      terrain: RELEVO,
      bases: true,
      prepara: (a) => a.setTerrainFollow({ enabled: true, tolerance: 5 }),
    },
    'com valores próprios e em vários voos': {
      terrain: RELEVO,
      bases: true,
      prepara: (a) => {
        a.hw.setUsefulMin(4)
        a.corridor.setCorridorConfig((c) => ({
          ...{ ...c, ownParams: true, altitude: 60, split: 'battery', photoMode: 'waypoint' },
          waypointStops: 'all',
        }))
        a.circular.setCircularConfig((c) => ({ ...c, ownParams: true, altitude: 50 }))
        a.face.setFaceConfig((c) => ({ ...c, capture: 'multi' }))
        a.orbit.setOrbitConfig((c) => ({ ...c, capture: 'multi', levelCount: 2 }))
      },
    },
    'com outra câmara': {
      prepara: (a) => a.hw.setDrone({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' }),
    },
  }
  describe.each(Object.keys(CASOS))('%s', (nome) => {
    test.each(MODOS)('%s', async (modo) => {
      const { terrain = null, bases = false, prepara } = CASOS[nome]
      await abrir(modo, {
        terrain,
        prepara: (a) => {
          if (bases)
            a.basesState.setBases([
              { id: 'A', label: 'A', point: em(-60, -40), radiusM: null },
              { id: 'B', label: 'B', point: em(1400, -80), radiusM: null },
            ])
          prepara?.(a)
        },
      })
      const { hw, geom, areaParams, basesState, terrainState } = s
      const { zoneConfig } = hw
      const puros = modeFlights(
        modo,
        {
          ...{ drone: hw.drone, custom: hw.custom, payloadTuning: hw.payloadTuning },
          ...{ params: areaParams.rawParams, battery: { usefulMin: hw.batteryMin } },
          ...{ ring: geom.ring, holes: geom.holes, split: geom.split, bases: basesState.bases },
          ...{ terrainFollow: terrainState.terrainFollow, safety: s.safety },
          ...{ corridor: s.corridor.corridorConfig, face: s.face.faceConfig },
          ...{ orbit: s.orbit.orbitConfig, circular: s.circular.circularConfig },
        },
        {
          terrain: terrainState.terrain,
          zoneConfig,
          zones: computeZones(basesState.bases, {
            elevationAt: terrain?.elevationAt ?? null,
            radiusM: zoneConfig.radiusM,
            maxReliefM: zoneConfig.maxReliefM,
          }),
          wpmlVersion: hw.wpmlVersion,
        },
      )
      expect(s.voos().length).toBeGreaterThan(0)
      if (nome.includes('vários') && (modo === 'corridor' || modo === 'circular'))
        expect(s.voos().length).toBeGreaterThan(1)
      expect(puros).toEqual(s.voos())
    })
  })
})

const param = (chave, valor) => (a) => a.painel.areaParams.setParam(chave, valor)
const modelo = (a) =>
  captureTemplate('outro', {
    ...{ drone: L3, custom: a.hw.custom, payloadTuning: {}, battery: a.hw.missionBatteryType },
    ...{ usefulMin: null, safety: a.safety, mode: a.missionMode },
    config: { ...a[a.missionMode][`${a.missionMode}Config`] },
  })
/** Cada acção, e os modos a que tira a marca. */
const ACCOES = [
  ['o sensor (P1 para L3)', (a) => a.painel.hw.setDrone(L3), MODOS],
  [
    'a aeronave (M400 para M3E)',
    (a) => a.painel.hw.setDrone({ aircraftId: 'M3E', payloadId: 'M3E_WIDE' }),
    MODOS,
  ],
  ['a lente', (a) => a.painel.hw.setLens(50), MODOS],
  ['um modelo com outro sensor', (a) => a.templates.apply(modelo(a)), MODOS],
  ['a altura da área', param('altitude', 60), ['corridor', 'circular']],
  ['a sobreposição lateral da área', param('sideOverlap', 80), ['corridor']],
  ['o contorno da área', (a) => a.painel.geom.clearAll(), ['circular']],
  [
    'a largura do corredor',
    (a) => a.painel.corridor.setCorridorParam('bufferM', 120),
    ['corridor'],
  ],
  ['o eixo do corredor', (a) => a.painel.corridor.clearCorridorAxis(), ['corridor']],
  [
    'a altura própria do corredor',
    (a) => a.painel.corridor.setCorridorParam({ ownParams: true, altitude: 50 }),
    ['corridor'],
  ],
  ['o afastamento da face', (a) => a.painel.face.setFaceParam('standoffM', 45), ['face']],
  ['o lado da face', (a) => a.painel.face.setFaceParam('side', 'right'), ['face']],
  ['o pé da face', (a) => a.painel.face.clearFaceBaseline(), ['face']],
  ['o raio da órbita', (a) => a.painel.orbit.setOrbitParam('radiusM', 90), ['orbit']],
  ['o raio da órbita pelo GSD', (a) => a.painel.orbit.setRadiusFromGsd(3), ['orbit']],
  ['o POI arrastado', (a) => a.painel.orbit.handleOrbitPoiDrag(em(160, 60)), ['orbit']],
  ['o POI', (a) => a.painel.orbit.clearOrbitPoi(), ['orbit']],
  ['o raio dos círculos', (a) => a.painel.circular.setCircularParam('radiusM', 45), ['circular']],
  // nada disto muda o que se voou; o circular retirado volta igual ao abrir-se
  ['a missão circular (retirá-la)', (a) => a.painel.circular.removeCircular(), []],
  ['a velocidade da área', param('speed', 6), []],
  ['a direcção das linhas da área', param('angle', 40), []],
  ['a divisão da área', (a) => a.painel.geom.setSplitParam('mode', 'battery'), []],
  ['a altura de regresso', (a) => a.painel.setSafety((v) => ({ ...v, rthHeightM: 120 })), []],
  ['a folga mínima da face', (a) => a.painel.face.setFaceParam('minClearanceM', 12), []],
  ['o mesmo sensor', (a) => a.painel.hw.setDrone({ ...P1 }), []],
]

describe.each(MODOS)('com um voo feito: %s', (modo) => {
  test.each(ACCOES)('mudar %s', async (_nome, accao, perdem) => {
    await abrir(modo)
    const marcados = (await s.marcar()).length
    expect(marcados).toBeGreaterThan(0)
    expect(await feitos(modo)).toBe(marcados)
    await s.act(() => accao(s))
    if (!perdem.includes(modo)) {
      expect(s.flown.question).toBeNull()
      expect(await feitos(modo)).toBe(marcados)
      return
    }
    const { total, lost, labels, modes } = s.flown.question ?? {}
    expect({ total, lost, labels }).toEqual({ total: marcados, lost: marcados, labels: [] })
    expect(modes).toMatchObject([{ mode: modo, lost: marcados }])
    // com a pergunta aberta, ainda nada mudou; «Cancelar» deixa tudo como estava
    expect(await feitos(modo)).toBe(marcados)
    await s.act(() => s.flown.answer(false))
    expect(await feitos(modo)).toBe(marcados)
    // «Continuar» faz a mudança, e o Ctrl+Z trá-los de volta
    await s.act(() => accao(s))
    await s.act(() => s.flown.answer(true))
    expect(await feitos(modo)).toBe(0)
    await s.act(() => s.geom.undoEdit())
    expect(await feitos(modo)).toBe(marcados)
  })
})

/** Mudanças de efeito diferente em cada modo: pergunta-se se, e só se, se perde alguma marca. */
const OUTRAS = [
  ['o tempo útil da bateria', (a) => a.painel.hw.setUsefulMin(3)],
  [
    'o seguimento de terreno',
    (a) => a.painel.terrainState.setTerrainFollow({ enabled: true, tolerance: 3 }),
  ],
  ['a sobreposição frontal da área', param('frontOverlap', 85)],
  [
    'o raio da zona das bases',
    (a) => a.painel.hw.setEquipment({ ...a.hw.equipment, zoneRadiusM: 200 }),
  ],
  ['retirar a base', (a) => a.baseActions.removeBaseById('A')],
  ['a base de lugar', (a) => a.baseActions.handleBaseDrag('A', em(900, 500))],
  [
    'fotografar por waypoint no corredor',
    (a) => a.painel.corridor.setCorridorParam('photoMode', 'waypoint'),
  ],
  ['várias inclinações na face', (a) => a.painel.face.setFaceParam('capture', 'multi')],
  ['vídeo na órbita', (a) => a.painel.orbit.setOrbitParam('capture', 'video')],
  ['a altura do alvo da órbita', (a) => a.painel.orbit.setOrbitParam('poiHeightM', 12)],
  [
    'a inclinação da câmara do circular',
    (a) => a.painel.circular.setCircularParam('gimbalPitch', -60),
  ],
]
describe.each(MODOS)('pergunta-se só se perde: %s', (modo) => {
  test.each(OUTRAS)('%s', async (_nome, accao) => {
    await abrir(modo, {
      terrain: RELEVO,
      prepara: (a) => {
        a.basesState.setBases([{ id: 'A', label: 'A', point: em(-60, -40), radiusM: null }])
        a.corridor.setCorridorConfig((c) => ({ ...c, split: 'battery' }))
      },
    })
    const marcados = (await s.marcar()).length
    await s.act(() => accao(s))
    const perguntou = s.flown.question
    if (perguntou) await s.act(() => s.flown.answer(true))
    const ficam = await feitos(modo)
    expect(perguntou?.lost ?? 0).toBe(marcados - ficam)
  })
})

describe('cada modo com os seus', () => {
  test('cancelado, o eixo desenhado de novo fica por acabar e o de antes não muda', async () => {
    await abrir('corridor')
    await s.marcar()
    const novo = [em(0, 300), em(900, 320)]
    await s.act(() => s.setDraftVertices(novo))
    await s.act(() => s.corridor.handleFinishCorridor())
    expect(s.flown.question).toMatchObject({ lost: 1, what: 'axis' })
    await s.act(() => s.flown.answer(false))
    expect(s.draftVertices).toEqual(novo)
    expect(s.corridor.corridorConfig.centreline).toEqual(EIXO)
    await s.act(() => s.corridor.handleFinishCorridor())
    await s.act(() => s.flown.answer(true))
    expect(s.corridor.corridorConfig.centreline).toEqual(novo)
    expect(await feitos('corridor')).toBe(0)
  })

  test('noutro separador, a pergunta conta só os modos que perdem', async () => {
    await abrir('corridor')
    await s.marcar()
    await s.act(() => s.abrirModo('face'))
    await s.marcar()
    await s.act(() => s.abrirModo('area'))
    await s.act(() => s.painel.areaParams.setParam('altitude', 60))
    expect(s.flown.question).toMatchObject({
      total: 1,
      lost: 1,
      labels: [],
      label: 'cp.flight.altitudeRel',
    })
    expect(s.flown.question.modes.map((m) => m.mode)).toEqual(['corridor'])
    await s.act(() => s.flown.answer(false))
    // o sensor é dos dois
    await s.act(() => s.painel.hw.setDrone(L3))
    expect(s.flown.question).toMatchObject({ total: 2, lost: 2 })
    expect(s.flown.question.modes.map((m) => m.mode)).toEqual(['corridor', 'face'])
  })

  test('os da área contam-se com os outros, e uma mudança do corredor não os conta', async () => {
    await abrir('corridor', { prepara: (a) => a.geom.setSplitParam('mode', 'battery') })
    await s.marcar()
    const area = planFlights(s.area.blocks ?? [], s.area.baseLayout?.byBlock ?? null).map((v) => ({
      n: v.label,
      fim: '11:00',
      bloco: v.bloco,
    }))
    expect(area.length).toBeGreaterThan(0)
    await s.registar(area)
    await s.act(() => s.painel.corridor.setCorridorParam('bufferM', 120))
    expect(s.flown.question).toMatchObject({ total: 1, lost: 1, labels: [] })
    await s.act(() => s.flown.answer(false))
    await s.act(() => s.painel.hw.setDrone(L3))
    expect(s.flown.question).toMatchObject({ total: 1 + area.length, lost: 1 + area.length })
    expect(s.flown.question.labels).toHaveLength(area.length)
  })

  test('com valores próprios, a altura da área não mexe no corredor', async () => {
    await abrir('corridor', {
      prepara: (a) =>
        a.corridor.setCorridorConfig((c) => ({ ...c, ownParams: true, altitude: 90 })),
    })
    await s.marcar()
    await s.act(() => s.painel.areaParams.setParam('altitude', 60))
    expect(s.flown.question).toBeNull()
    expect(await feitos('corridor')).toBe(1)
  })

  test('ir à Geofísica e voltar não perde nada, e não pergunta', async () => {
    await abrir('circular')
    const n = (await s.marcar()).length
    await s.act(() => s.abrirModo('geo'))
    expect(s.flown.question).toBeNull()
    expect(s.hw.drone.payloadId).toBe('R3')
    // lá, a altura é a dela; o contorno é de todos
    await s.act(() => s.painel.areaParams.setParam('altitude', 45))
    expect(s.flown.question).toBeNull()
    await s.act(() => s.painel.geom.clearAll())
    expect(s.flown.question).toMatchObject({ lost: n, modes: [{ mode: 'circular' }] })
    await s.act(() => s.flown.answer(false))
    expect(await feitos('circular')).toBe(n)
  })

  test('um voo por marcar, ou já de outro plano, não faz perguntar', async () => {
    await abrir('orbit')
    await s.act(() => s.painel.hw.setDrone(L3))
    expect(s.flown.question).toBeNull()
    await s.act(() => s.painel.hw.setDrone(P1))
    await s.marcar()
    await s.act(() => s.painel.orbit.setOrbitParam('radiusM', 90))
    await s.act(() => s.flown.answer(true))
    // a marca já não conta: mudar outra vez não a perde
    await s.act(() => s.painel.orbit.setOrbitParam('radiusM', 120))
    expect(s.flown.question).toBeNull()
  })
})
