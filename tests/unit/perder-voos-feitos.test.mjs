/**
 * A pergunta antes de uma mudança da área que ponha voos marcados feitos por voar
 * (#279), pelos hooks verdadeiros: o número que se diz é o que se perde a seguir, com
 * «Cancelar» nada muda, e o que não perde nenhum não pergunta.
 *
 * O que NÃO se verifica aqui: a janela e as pegas do mapa
 * (tests/e2e/cenarios/perder-voos-feitos.mjs).
 */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { changedProject, flightsLost } from '../../src/mission/flownLoss.js'
import { withSafeElevation } from '../../src/utils/terrain.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const AREA = rect(0, 0, 1200, 800)
const ZONA = rect(100, 100, 100, 100)
const projecto = (mais = {}) => ({
  version: 2,
  missionName: 'sessao',
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  battery: { usefulMin: 28 },
  ring: AREA,
  areaOrigin: 'draw',
  params: { altitude: 100, angle: 90, speed: 10, spacingMode: 'manual', manualSpacing: 40 },
  split: { mode: 'tiles', tileSize: 400 },
  bases: [{ id: 'a', label: 'A', point: em(600, 400) }],
  ...mais,
})
/** Relevo ondulado. */
const MONTES = {
  elevationAt: (lon, lat) =>
    200 + 30 * Math.sin((lon - em(0, 0)[0]) * 900 + (lat - em(0, 0)[1]) * 700),
}
const ancora = { shape: 'rect', center: em(600, 400), length: 1200, width: 800, orientation: 0 }

let s
beforeEach(async () => {
  s = await abrirSessao()
})
afterEach(() => s.fechar())

const voos = () => s.dia.log.plan.map((f) => f.label)
const feitos = () => [...s.dia.done]
const marcar = async (...ls) => {
  for (const l of ls) await s.act(() => s.dia.mark(l))
}
const pergunta = () => s.flown.question && [s.flown.question.total, s.flown.question.lost]
const responde = (sim) => s.act(() => s.flown.answer(sim))
const passos = () => s.geom.captureGeometry().stack.length
const area = () => [
  s.geom.ring,
  s.geom.holes,
  s.geom.split.noFlyZones,
  s.geom.split.outsideZones,
  s.geom.gridCells,
  s.geom.anchor,
  s.params.angle,
]
/** Metros → graus, como o arrasto da pega os dá. */
const passo = (dx, dy) => em(dx, dy).map((v, k) => v - em(0, 0)[k])
const ficheiro = (ring) => ({
  name: 'area.geojson',
  text: async () => JSON.stringify({ type: 'Polygon', coordinates: [[...ring, ring[0]]] }),
})

/** [nome, projecto, a mudança] */
const MUDANCAS = [
  ['mover a área', {}, () => s.geom.handleAreaMove(passo(500, 300))],
  ['rodar a área', {}, () => s.geom.rotateArea(30)],
  ['mover um vértice', {}, () => s.geom.zones.moveVertex(null, 1, em(1000, 0))],
  ['limpar', {}, () => s.geom.clearAll()],
  ['importar uma área', {}, () => s.geom.handleImportFile(ficheiro(rect(0, 0, 500, 500)))],
  ['apagar uma zona', { holes: [ZONA] }, () => s.geom.zones.deleteZone(0)],
  ['mover a zona', { holes: [ZONA] }, () => s.geom.zones.moveVertex(0, 0, em(60, 60))],
]

/** Zonas fora da área (#279), a atravessar o contorno: as linhas mudam. */
const TORTA = rect(-50, 100, 150, 100)
const comZona = (mais) => ({ split: { mode: 'tiles', tileSize: 400, ...mais } })
const desenhar = async (pontos) => {
  await s.act(() => s.geom.zones.startZone())
  await s.act(() => s.geom.zones.setZoneShape('polygon'))
  for (const p of pontos) await s.act(() => s.geom.handleAreaClick(p))
  await s.act(() => s.geom.handleFinishDraw())
}
const importarZonas = async (ring) => {
  await s.act(() => s.geom.zones.zoneImport.read(ficheiro(ring)))
  await s.act(() => s.geom.zones.zoneImport.add({ noFly: true }))
}
const MUDANCAS_FORA = [
  ['desenhar', {}, () => desenhar(TORTA)],
  ['importar', {}, () => importarZonas(TORTA)],
  [
    'mexer num vértice',
    comZona({ outsideZones: [TORTA] }),
    () => s.act(() => s.geom.zones.moveVertex(0, 1, em(250, 100))),
  ],
  ['apagar', comZona({ outsideZones: [TORTA] }), () => s.act(() => s.geom.zones.deleteZone(0))],
  [
    'passar a «não levantar»',
    comZona({ outsideZones: [TORTA] }),
    () => s.act(() => s.geom.zones.setZoneNoFly(0, false)),
  ],
  [
    'uma de dentro que sai',
    { holes: [ZONA], ...comZona({ noFlyZones: [0] }) },
    () => s.act(() => s.geom.zones.moveVertex(0, 0, em(-60, 100))),
  ],
  [
    'o contorno que larga uma',
    { holes: [ZONA], ...comZona({ noFlyZones: [0] }) },
    () => s.act(() => s.geom.zones.moveVertex(null, 0, em(150, 150))),
  ],
]

describe('zonas fora da área', () => {
  test.each(MUDANCAS_FORA)('%s: pergunta, e o número é o que se perde', async (_, mais, mudar) => {
    await s.abrir(projecto(mais))
    const antes = voos()
    await marcar(...antes)
    const [geometria, n] = [area(), passos()]
    await mudar()
    const [total, lost] = pergunta()
    expect(total).toBe(antes.length)
    expect(lost).toBeGreaterThan(0)
    await responde(false)
    expect([area(), passos(), feitos()]).toEqual([geometria, n, antes])
    // o que ficou por acabar (o desenho, o ficheiro) recomeça-se
    await s.act(() => s.geom.zones.zoneImport.cancel())
    if (s.mode === 'draw') await s.act(() => s.geom.zones.startZone())
    await mudar()
    await responde(true)
    expect([pergunta(), passos()]).toEqual([null, n + 1])
    expect(area()).not.toEqual(geometria)
    expect(feitos()).toHaveLength(antes.length - lost)
    await s.act(() => s.geom.undoEdit())
    expect([area(), feitos()]).toEqual([geometria, antes])
  })

  test('longe das linhas não se perde nenhum, e nada se pergunta', async () => {
    const LONGE = rect(500, -400, 100, 80)
    await s.abrir(projecto())
    await marcar(...voos())
    const todos = feitos()
    await desenhar(LONGE)
    expect([pergunta(), s.geom.split.outsideZones]).toEqual([null, [LONGE]])
    await s.act(() => s.geom.zones.moveVertex(0, 0, em(480, -420)))
    await s.act(() => s.geom.zones.deleteZone(0))
    await importarZonas(LONGE)
    expect([pergunta(), s.geom.split.outsideZones]).toEqual([null, [LONGE]])
    expect(feitos()).toEqual(todos)
  })

  test('cancelar o arrasto de um vértice manda o mapa repô-lo', async () => {
    await s.abrir(projecto(comZona({ outsideZones: [TORTA] })))
    await marcar(...voos())
    const antes = s.geom.zones.refusedEdits
    await s.act(() => s.geom.zones.moveVertex(0, 1, em(250, 100)))
    await responde(false)
    expect(s.geom.zones.refusedEdits).toBe(antes + 1)
  })
})

describe('o número da pergunta', () => {
  test.each(MUDANCAS)('%s: é o que se perde', async (_, mais, mudar) => {
    await s.abrir(projecto(mais))
    const antes = voos()
    expect(antes.length).toBeGreaterThan(1)
    await marcar(...antes)
    expect(feitos()).toEqual(antes)
    const [geometria, n] = [area(), passos()]

    await s.act(mudar)
    const [total, lost] = pergunta()
    expect(total).toBe(antes.length)
    expect(lost).toBeGreaterThan(0)
    // por fazer, e com «Cancelar» por fazer fica
    expect(area()).toEqual(geometria)
    await responde(false)
    expect([pergunta(), area(), passos(), feitos()]).toEqual([null, geometria, n, antes])

    await s.act(mudar)
    await responde(true)
    expect(pergunta()).toBeNull()
    expect(feitos()).toHaveLength(antes.length - lost)
    // e o Ctrl+Z devolve a área e as marcas
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.ring).toEqual(AREA)
    expect(feitos()).toEqual(antes)
  })

  test('mover a área em linhas: os voos feitos ficam fixos, e não se pergunta', async () => {
    await s.abrir(projecto({ split: { mode: 'lines' } }))
    const [primeiro] = voos()
    await marcar(primeiro)
    await s.act(() => s.geom.handleAreaMove(passo(90, 0)))
    expect([pergunta(), feitos(), s.flown.note]).toEqual([null, [primeiro], { n: 1 }])
    await s.act(() => s.geom.undoEdit())
    expect([s.geom.ring, feitos(), s.area.fixed]).toEqual([AREA, [primeiro], null])
  })

  test('uma mudança que não toca nos voos feitos não pergunta', async () => {
    await s.abrir(projecto())
    const [primeiro] = voos()
    await marcar(primeiro)
    // o canto oposto: só mexe no último voo
    await s.act(() => s.geom.zones.moveVertex(null, 2, em(1150, 780)))
    expect(pergunta()).toBeNull()
    expect(s.geom.ring[2]).toEqual(em(1150, 780))
    expect(feitos()).toEqual([primeiro])
  })

  test.each([
    ['por área, com relevo', { mode: 'area' }, true],
    ['em quadrados, com zona', { mode: 'tiles', tileSize: 300, noFlyZones: [0] }, false],
    [
      'por bateria, com zona fora e relevo',
      { mode: 'battery', battTargetMin: 8, outsideZones: [rect(-50, 400, 150, 100)] },
      true,
    ],
    ['por linhas, com relevo', { mode: 'lines' }, true],
    ['por bateria, com relevo', { mode: 'battery', battTargetMin: 8 }, true],
  ])('%s: o plano calculado à parte é o do painel', async (_, split, relevo) => {
    await s.setTerrain(relevo ? withSafeElevation(MONTES) : null)
    await s.abrir(
      projecto({ split, holes: [ZONA], terrainFollow: { enabled: relevo, tolerance: 5 } }),
    )
    await marcar(...voos())
    expect(feitos().length).toBeGreaterThan(0)
    let foi = 0
    await s.act(() => s.flown.guard.ask({}, () => (foi += 1)))
    expect([foi, pergunta()]).toEqual([1, null])
  })

  test('uma missão importada conta também com a altura que traz, e com o nome', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const muda = (m) => s.act(() => s.flown.guard.ask(s.areaParams.importedChange(m), () => {}))
    await muda({ name: 'sessao', altitude: 100 })
    expect(pergunta()).toBeNull()
    for (const m of [{ altitude: 60 }, { name: 'outra', altitude: 100 }]) {
      await muda(m)
      expect(pergunta()).toEqual([voos().length, voos().length])
      await responde(false)
    }
  })

  test('sem voos feitos nada se pergunta', async () => {
    await s.abrir(projecto())
    await s.act(() => s.geom.handleAreaMove(passo(500, 300)))
    expect(pergunta()).toBeNull()
    expect(s.geom.ring).not.toEqual(AREA)
  })

  test('os campos da âncora: o lado, a orientação e o tamanho de uma vez', async () => {
    await s.abrir(projecto({ ring: null, areaOrigin: 'anchor', anchor: ancora }))
    await marcar(...voos())
    const n = voos().length
    for (const [key, value] of [
      ['length', 700],
      ['orientation', 40],
      ['size', 500],
    ]) {
      await s.act(() => s.geom.setAnchorParam(key, value))
      expect(pergunta()?.[0], key).toBe(n)
      await responde(false)
      expect(s.geom.anchor).toMatchObject(ancora)
      expect(feitos()).toHaveLength(n)
    }
    await s.act(() => s.geom.setAnchorParam('size', 500))
    const [, lost] = pergunta()
    await responde(true)
    expect(s.geom.anchor).toMatchObject({ length: 500, width: 500 })
    expect(feitos()).toHaveLength(n - lost)
  })

  test('um campo escrito tecla a tecla: uma pergunta e um só passo do Ctrl+Z', async () => {
    await s.abrir(projecto({ ring: null, areaOrigin: 'anchor', anchor: ancora }))
    await marcar(...voos())
    const n = voos().length
    await s.act(() => s.geom.setAnchorParam('orientation', 4))
    await responde(true)
    await s.act(() => s.geom.setAnchorParam('orientation', 40))
    expect(pergunta()).toBeNull()
    expect(s.geom.anchor.orientation).toBe(40)
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.anchor).toMatchObject(ancora)
    expect(feitos()).toHaveLength(n)
  })

  // começar não muda nada (a área de antes fica até se concluir): pergunta-se ao concluir
  const clica = async (...pontos) => {
    for (const p of pontos) await s.act(() => s.geom.handleAreaClick(p))
  }
  test.each([
    [
      'o polígono',
      async () => {
        await s.act(() => s.geom.startDraw())
        await clica(...rect(3000, 0, 300, 300))
      },
      () => s.act(() => s.geom.handleFinishDraw()),
      'draw',
    ],
    [
      'o rectângulo por um lado',
      async () => {
        await s.act(() => s.geom.rect.start())
        await clica(em(3000, 0), em(3300, 0))
      },
      () => s.act(() => s.geom.rect.finish(200)),
      'rect',
    ],
    [
      'o rectângulo pelo centro',
      () => s.act(() => s.geom.rect.choose('centre')),
      () => clica(em(3000, 0)),
      'anchor',
    ],
  ])('desenhar outra vez, %s: pergunta ao concluir', async (_, desenha, conclui, modo) => {
    await s.abrir(projecto())
    await marcar(...voos())
    const n = voos().length
    await desenha()
    expect(pergunta()).toBeNull()
    await conclui()
    expect(pergunta()).toEqual([n, n])
    await responde(false)
    // o desenho fica por acabar, e a área de antes também fica
    expect([s.geom.ring, s.mode]).toEqual([AREA, modo])
    expect(feitos()).toHaveLength(n)
    await conclui()
    await responde(true)
    expect(s.geom.ring).not.toEqual(AREA)
    expect(feitos()).toHaveLength(0)
    await s.act(() => s.geom.undoEdit())
    expect(s.geom.ring).toEqual(AREA)
    expect(feitos()).toHaveLength(n)
  })
})

describe('uma pergunta por gesto', () => {
  test('setas seguidas: volta a perguntar só pelos voos a que ainda não se respondeu', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    const seta = () => s.act(() => s.geom.zones.nudgeVertex(-30, 0))
    await s.act(() => s.geom.zones.selectVertex({ zone: null, index: 1 }))
    await seta()
    expect(pergunta()).not.toBeNull()
    const nomes = [...s.flown.question.labels]
    await responde(true)
    const n = passos()
    // cada seta que chega a mais voos pergunta por esses, e nunca duas vezes pelo mesmo
    for (let k = 0; k < 12; k++) {
      const antes = feitos()
      await seta()
      if (!pergunta()) {
        expect(feitos()).toEqual(antes)
        continue
      }
      expect(s.flown.question.labels.filter((l) => nomes.includes(l))).toEqual([])
      nomes.push(...s.flown.question.labels)
      await responde(true)
    }
    expect(nomes.length).toBeGreaterThan(1)
    expect(passos()).toBe(n)
    await marcar(...voos())
    await seta()
    expect(pergunta()).not.toBeNull()
  })

  test('outro gesto pergunta outra vez', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    await s.act(() => s.geom.handleAreaMove(passo(20, 0)))
    await responde(true)
    await marcar(...voos())
    await s.act(() => s.geom.handleAreaMove(passo(40, 0)))
    expect(pergunta()).not.toBeNull()
  })

  test('cancelar uma pega arrastada manda o mapa repô-la', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    for (const f of [
      () => s.geom.handleAreaMove(passo(500, 0)),
      () => s.geom.zones.moveVertex(null, 0, em(200, 200)),
    ]) {
      const antes = s.geom.zones.refusedEdits
      await s.act(f)
      await responde(false)
      expect(s.geom.zones.refusedEdits).toBe(antes + 1)
    }
  })

  test('cancelar uma zona desenhada deixa o desenho por acabar', async () => {
    await s.abrir(projecto())
    await marcar(...voos())
    await s.act(() => s.geom.zones.startZone())
    await s.act(() => s.geom.zones.setZoneShape('polygon'))
    const zona = rect(100, 100, 150, 150)
    for (const p of zona) await s.act(() => s.geom.handleAreaClick(p))
    await s.act(() => s.geom.handleFinishDraw())
    await responde(false)
    expect([s.mode, s.draftVertices, s.geom.holes]).toEqual(['draw', zona, []])
    await s.act(() => s.geom.handleFinishDraw())
    await responde(true)
    expect([s.mode, s.geom.holes]).toEqual(['idle', [zona]])
  })
})

describe('a conta', () => {
  test('sem nada feito, o plano novo nem se calcula', () => {
    const nunca = () => {
      throw new Error('calculado')
    }
    expect(flightsLost(null, [], nunca)).toEqual({ total: 0, lost: 0, labels: [], gone: [] })
  })

  test('a mudança só toca no que diz', () => {
    const agora = {
      ring: AREA,
      holes: [ZONA],
      cells: [AREA],
      split: { mode: 'tiles', noFlyZones: [0] },
      params: { angle: 10, altitude: 50 },
    }
    expect(changedProject(agora, {})).toEqual(agora)
    expect(changedProject(agora, { params: { angle: 20 } }).params).toEqual({
      angle: 20,
      altitude: 50,
    })
    // só vêm os campos que mudam: os outros ficam os de agora
    for (const grupo of ['custom', 'payloadTuning', 'terrainFollow', 'safety']) {
      const com = { ...agora, [grupo]: { a: 1, b: 2 } }
      expect(changedProject(com, { [grupo]: { b: 3 } })[grupo], grupo).toEqual({ a: 1, b: 3 })
    }
    expect(changedProject(agora, { noFlyZones: [] }).split).toEqual({
      mode: 'tiles',
      noFlyZones: [],
    })
    expect(changedProject(agora, { noFlyZones: [], outsideZones: [ZONA] }).split).toEqual({
      mode: 'tiles',
      noFlyZones: [],
      outsideZones: [ZONA],
    })
    expect(changedProject(agora, { outsideZones: [] }).split.noFlyZones).toEqual([0])
    expect(changedProject(agora, { gridCells: null }).cells).toBeNull()
    const semCentro = changedProject(agora, { anchor: { ...ancora, center: null } })
    expect(semCentro).toMatchObject({ ring: null, holes: [], cells: null })
  })
})
