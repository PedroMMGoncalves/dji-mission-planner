/**
 * Refazer (Ctrl+Y e Ctrl+Shift+Z, #280), pelos hooks verdadeiros: o que o Ctrl+Z
 * desfaz volta como estava, pela ordem, e uma alteração nova deita fora o que havia
 * por refazer. Os modelos de missão estão em modelos-desfazer.test.mjs.
 *
 * O que NÃO se verifica aqui: o botão e o mapa (tests/e2e/cenarios/refazer.mjs).
 */
import JSZip from 'jszip'
import { DOMParser as XmlDomParser } from '@xmldom/xmldom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { listenUndoKey, redoFields } from '../../src/hooks/areaGeometry/history.js'
import { followTyping } from '../../src/hooks/areaGeometry/typedField.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const AREA = rect(0, 0, 1000, 800)
const Z1 = rect(100, 100, 100, 100)
const Z2 = rect(400, 100, 100, 100)
const projecto = (mais = {}) => ({
  version: 2,
  missionName: 'refazer',
  ring: AREA,
  holes: [Z1, Z2],
  areaOrigin: 'draw',
  split: { mode: 'tiles', tileSize: 300, noFlyZones: [1] },
  bases: [{ id: 'a', label: 'A', point: em(500, 400) }],
  ...mais,
})
const ancora = { shape: 'rect', center: em(600, 400), length: 1200, width: 800, orientation: 0 }

let s
beforeEach(async () => {
  s = await abrirSessao()
})
afterEach(() => s.fechar())

const undo = () => s.act(() => s.geom.undoEdit())
const redo = () => s.act(() => s.geom.redoEdit())
const estado = () => ({
  ring: s.geom.ring,
  holes: s.geom.holes,
  cells: s.geom.gridCells,
  marcas: s.geom.split.noFlyZones,
  fora: s.geom.split.outsideZones,
  origem: s.geom.areaOrigin,
  ancora: s.geom.anchor,
  desligadas: [...s.geom.disabledTiles],
  bases: s.basesState.bases,
  params: s.params,
  modo: s.mode,
})
const ha = () => s.geom.redoNext !== null
const mover = (x, y) => s.act(() => s.geom.handleAreaMove(em(x, y).map((v, k) => v - em(0, 0)[k])))
const marcarBase = () =>
  s.act(() => {
    s.geom.pushHistory()
    s.basesState.setBases((b) => [...b, { id: 'b', label: 'B', point: em(100, 700) }])
  })
const ficheiro = (ring) => ({
  name: 'area.geojson',
  text: async () => JSON.stringify({ type: 'Polygon', coordinates: [[...ring, ring[0]]] }),
})

/** Uma missão WPML em quadrado, com a altura e a velocidade dadas. */
const missao = (h, v) => {
  const pms = rect(0, 0, 200, 200).map(
    ([lon, lat], i) =>
      `<Placemark><Point><coordinates>${lon},${lat}</coordinates></Point><wpml:index>${i}</wpml:index>` +
      `<wpml:executeHeight>${h}</wpml:executeHeight><wpml:waypointSpeed>${v}</wpml:waypointSpeed></Placemark>`,
  )
  return (
    '<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="http://www.dji.com/wpmz/1.0.2">' +
    `<Document><Folder>${pms.join('')}</Folder></Document></kml>`
  )
}

describe('o que o Ctrl+Z desfaz, o Ctrl+Y refá-lo', () => {
  test.each([
    ['mover a área', () => mover(50, 20)],
    ['rodar a área', () => s.act(() => s.geom.rotateArea(25))],
    ['mover um vértice', () => s.act(() => s.geom.zones.moveVertex(null, 1, em(900, 10)))],
    ['apagar uma zona marcada', () => s.act(() => s.geom.zones.deleteZone(1))],
    ['marcar uma zona', () => s.act(() => s.geom.zones.setZoneNoFly(0, true))],
    ['desligar uma célula', () => s.act(() => s.geom.toggleTile(2))],
    ['uma base nova', marcarBase],
    ['limpar', () => s.act(() => s.geom.clearAll())],
    ['importar', () => s.act(() => s.geom.handleImportFile(ficheiro(rect(0, 0, 300, 300))))],
    [
      'alinhar com um lado',
      async () => {
        await s.act(() => s.geom.sideAlign.pickSide(1))
        await s.act(() => s.geom.sideAlign.alignLines('parallel'))
      },
    ],
  ])('%s', async (_, mudar) => {
    await s.abrir(projecto())
    const antes = estado()
    await mudar()
    const depois = estado()
    expect(depois).not.toEqual(antes)
    expect(ha()).toBe(false)
    await undo()
    expect(estado()).toEqual(antes)
    expect(ha()).toBe(true)
    await redo()
    expect(estado()).toEqual(depois)
    expect(ha()).toBe(false)
    await undo()
    expect(estado()).toEqual(antes)
  })

  // zonas fora da área (#279): Z2 é «não sobrevoar», a CASA está fora
  const CASA = rect(300, -200, 100, 80)
  test.each([
    [
      'desenhar uma zona fora',
      async () => {
        await s.act(() => s.geom.zones.startZone())
        await s.act(() => s.geom.zones.setZoneShape('polygon'))
        for (const p of rect(600, -200, 80, 80)) await s.act(() => s.geom.handleAreaClick(p))
        await s.act(() => s.geom.handleFinishDraw())
      },
      [2, 2],
    ],
    [
      'mexer num vértice dela',
      () => s.act(() => s.geom.zones.moveVertex(2, 0, em(280, -220))),
      [2, 1],
    ],
    ['apagá-la', () => s.act(() => s.geom.zones.deleteZone(2)), [2, 0]],
    [
      'uma de dentro puxada para fora',
      () => s.act(() => s.geom.zones.moveVertex(1, 0, em(400, -50))),
      [1, 2],
    ],
    [
      'o contorno que larga uma',
      () => s.act(() => s.geom.zones.moveVertex(null, 1, em(1000, 250))),
      [1, 2],
    ],
    ['limpar', () => s.act(() => s.geom.clearAll()), [0, 0]],
  ])('zonas fora da área: %s', async (_, mudar, ficam) => {
    await s.abrir(projecto({ split: { mode: 'tiles', noFlyZones: [1], outsideZones: [CASA] } }))
    const antes = estado()
    await mudar()
    const depois = estado()
    expect([depois.holes.length, depois.fora.length]).toEqual(ficam)
    await undo()
    expect(estado()).toEqual(antes)
    await redo()
    expect(estado()).toEqual(depois)
    await undo()
    expect(estado()).toEqual(antes)
  })

  test('uma divisão aplicada de uma vez, com o que se mudou depois', async () => {
    await s.abrir(projecto())
    const { tileSize, slackPct } = s.geom.split
    await s.act(() => s.geom.applySettings({ tileSize: 450, slackPct: 20 }, () => {}))
    await undo()
    expect(s.geom.split).toMatchObject({ tileSize, slackPct })
    await s.act(() => s.geom.setSplitParam('slackPct', 5))
    await redo()
    expect(s.geom.split).toMatchObject({ tileSize: 450, slackPct: 5 })
    expect(s.geom.settingsStep.top).toBe(true)
  })

  test('uma missão importada: a altura e a velocidade voltam com a área', async () => {
    await s.abrir(projecto())
    vi.stubGlobal('DOMParser', XmlDomParser)
    const zip = new JSZip()
    zip.file('wpmz/waylines.wpml', missao(80, 7))
    const kmz = await zip.generateAsync({ type: 'uint8array' })
    await s.act(() => s.geom.handleImportFile(Object.assign(kmz, { name: 'm.kmz' })))
    await vi.waitFor(async () => {
      await s.act(() => {})
      expect(s.params.altitude).toBe(80)
    })
    vi.unstubAllGlobals()
    const depois = estado()
    expect(depois.params).toMatchObject({ altitude: 80, speed: 7 })
    expect(depois.ring).not.toEqual(AREA)
    await undo()
    expect(s.geom.ring).toEqual(AREA)
    expect(s.params.altitude).not.toBe(80)
    await redo()
    expect(estado()).toEqual(depois)
  })

  test('a área desenhada outra vez volta como se desenhou', async () => {
    await s.abrir(projecto())
    await s.act(() => s.geom.startDraw())
    for (const p of rect(200, 200, 300, 300)) await s.act(() => s.geom.handleAreaClick(p))
    await s.act(() => s.geom.handleFinishDraw())
    const nova = estado()
    await undo()
    expect(s.geom.ring).toEqual(AREA)
    await redo()
    expect(estado()).toEqual(nova)
  })

  test('a âncora: o centro e a orientação', async () => {
    await s.abrir(projecto({ ring: null, holes: [], areaOrigin: 'anchor', anchor: ancora }))
    await s.act(() => s.geom.rotateArea(30))
    await mover(100, 0)
    const depois = estado()
    await undo()
    await undo()
    expect(s.geom.anchor).toMatchObject(ancora)
    await redo()
    expect(s.geom.anchor.orientation).toBe(30)
    expect(s.geom.anchor.center).toEqual(ancora.center)
    await redo()
    expect(estado()).toEqual(depois)
  })
})

describe('a pilha', () => {
  test('três passos desfeitos refazem-se pela ordem, e sem nada por refazer nada muda', async () => {
    await s.abrir(projecto())
    const vistos = [estado()]
    for (const f of [() => mover(30, 0), marcarBase, () => s.act(() => s.geom.rotateArea(10))]) {
      await f()
      vistos.push(estado())
    }
    await redo()
    expect(estado()).toEqual(vistos[3])
    for (const i of [2, 1, 0]) {
      await undo()
      expect(estado()).toEqual(vistos[i])
    }
    for (const i of [1, 2, 3, 3]) {
      await redo()
      expect(estado()).toEqual(vistos[i])
    }
  })

  test('uma alteração nova deita fora o que havia por refazer', async () => {
    await s.abrir(projecto({ holes: [] }))
    for (const nova of [
      () => mover(5, 5),
      () => s.act(() => s.geom.zones.moveVertex(null, 0, em(5, 5))),
    ]) {
      await mover(30, 0)
      await undo()
      await nova()
      expect(ha()).toBe(false)
      const agora = estado()
      await redo()
      expect(estado()).toEqual(agora)
    }
  })

  test('setas depois de desfazer: também numa sequência que continua', async () => {
    await s.abrir(projecto())
    const seta = () => s.act(() => s.geom.nudgeArea(1, 0))
    await seta()
    await marcarBase()
    await undo()
    await seta() // a mesma chave do passo de cima
    expect(ha()).toBe(false)
  })

  test('um campo da âncora também a deita fora', async () => {
    await s.abrir(projecto({ ring: null, holes: [], areaOrigin: 'anchor', anchor: ancora }))
    await mover(10, 0)
    await undo()
    await s.act(() => s.geom.setAnchorParam('length', 900))
    expect(ha()).toBe(false)
  })

  test('os campos da âncora: cada um é um passo, com as teclas seguidas, e refaz-se', async () => {
    await s.abrir(projecto({ ring: null, holes: [], areaOrigin: 'anchor', anchor: ancora }))
    const campo = (k, v) => s.act(() => s.geom.setAnchorParam(k, v))
    const medidas = () => {
      const { length, width, orientation } = s.geom.anchor
      return [length, width, orientation]
    }
    const passos = [estado()]
    for (const [k, vs] of [
      ['length', [9, 90, 900]],
      ['orientation', [30]],
      ['size', [500]],
    ]) {
      for (const v of vs) await campo(k, v)
      passos.push(estado())
    }
    expect(medidas()).toEqual([500, 500, 30])
    for (let i = 2; i >= 0; i--) {
      await undo()
      expect(estado()).toEqual(passos[i])
    }
    expect(medidas()).toEqual([1200, 800, 0])
    for (let i = 1; i <= 3; i++) {
      await redo()
      expect(estado()).toEqual(passos[i])
    }
    expect(medidas()).toEqual([500, 500, 30])
    // e desfaz-se outra vez, inteira
    await undo()
    expect(estado()).toEqual(passos[2])
  })

  test('o rectângulo por um lado: desfaz-se para a área de antes, e refaz-se', async () => {
    await s.abrir(projecto())
    // sem centro, as medidas da âncora são só as do rectângulo seguinte
    const antes = { ...estado(), ancora: null }
    await s.act(() => s.geom.rect.start())
    await s.act(() => s.geom.handleAreaClick(em(0, 0)))
    await s.act(() => s.geom.handleAreaClick(em(400, 0)))
    await s.act(() => s.geom.rect.finish(300))
    const feito = estado()
    expect(feito.ring).toHaveLength(4)
    await undo()
    expect(s.geom.anchor.center).toBeNull()
    expect({ ...estado(), ancora: null }).toEqual(antes)
    await redo()
    expect(estado()).toEqual(feito)
  })

  test('outro projecto aberto começa sem nada por refazer', async () => {
    await s.abrir(projecto())
    await mover(10, 0)
    await undo()
    await s.abrir(projecto({ ring: rect(0, 0, 500, 500), holes: [], split: {} }))
    expect(ha()).toBe(false)
  })

  test('um parâmetro mudado depois de desfazer fica, e o passo refaz-se', async () => {
    await s.abrir(projecto())
    await mover(30, 0)
    const { ring } = s.geom
    await undo()
    await s.act(() => s.setParams((p) => ({ ...p, altitude: 77 })))
    await redo()
    expect(s.geom.ring).toEqual(ring)
    expect(s.params.altitude).toBe(77)
  })

  test('refazer o que tira voos feitos pergunta, e «Cancelar» deixa-o por refazer', async () => {
    await s.abrir(projecto())
    await s.act(() => s.dia.mark(s.dia.log.plan[0].label))
    await mover(200, 0)
    await s.act(() => s.flown.answer(true))
    await undo()
    expect(s.flown.question).toBeNull()
    await redo()
    expect(s.flown.question).toMatchObject({ what: 'redo', lost: 1 })
    await s.act(() => s.flown.answer(false))
    expect([s.dia.done.size, ha()]).toEqual([1, true])
  })
})

test('redoFields: só o que desfazer mudou, e o que ainda está como ficou', () => {
  const was = { a: 1, b: 2, c: 3, novo: 9 }
  const after = { a: 0, b: 2, c: 0, saiu: 5 }
  expect(redoFields({ a: 0, b: 7, c: 4, saiu: 5 }, was, after)).toEqual({
    a: 1,
    b: 7,
    c: 4,
    novo: 9,
  })
})

describe('setas seguidas num só passo do Ctrl+Z', () => {
  const quatro = [
    ['mover a área', () => s.geom.nudgeArea(10, 0)],
    ['rodar a área', () => s.geom.turnArea(5)],
    [
      'mover um vértice de uma zona',
      () => s.geom.zones.nudgeVertex(5, 0),
      () => s.geom.zones.selectVertex({ zone: 0, index: 0 }),
    ],
    ['escrever uma medida da forma', () => s.geom.setAnchorParam('length', 900), null, ancora],
  ]
  test.each(quatro)('%s: depois de um Ctrl+Z, começa outro', async (_, mexer, antes, anchor) => {
    await s.abrir(
      anchor
        ? { ...projecto({ holes: [], split: {} }), areaOrigin: 'anchor', anchor, ring: null }
        : projecto(),
    )
    if (antes) await s.act(antes)
    const zero = estado()
    await s.act(mexer)
    const um = estado()
    expect(um).not.toEqual(zero)
    // outro passo por cima, que se desfaz
    await marcarBase()
    await undo()
    expect(estado()).toEqual(um)
    if (anchor) await s.act(() => s.geom.setAnchorParam('length', 700))
    else {
      if (antes) await s.act(() => s.geom.zones.nudgeVertex(5, 0))
      else await s.act(mexer)
    }
    expect(estado()).not.toEqual(um)
    await undo()
    expect(estado()).toEqual(um)
    await undo()
    expect(estado()).toEqual(zero)
  })
})

test('o Ctrl+Z diz que a área se importou, e não que se desenhou', async () => {
  await s.abrir({ version: 2, missionName: 'refazer' })
  await s.act(() => s.geom.handleImportFile(ficheiro(AREA)))
  await undo()
  expect(s.geom.undoNote).toMatchObject({ undone: true, code: 'areaImported' })
  await redo()
  expect(s.geom.undoNote).toMatchObject({ undone: false, code: 'areaImported' })
  await s.act(() => s.geom.zones.zoneImport.read(ficheiro(Z1)))
  await s.act(() => s.geom.zones.zoneImport.add({ noFly: true }))
  expect(s.geom.holes).toHaveLength(1)
  await undo()
  expect(s.geom.undoNote).toMatchObject({ code: 'zoneImportedOne', vars: { names: 'Z1' } })
})

describe('as teclas', () => {
  const tecla = (key, mais = {}) => {
    const e = { key, ctrlKey: true, preventDefault: vi.fn(), target: { tagName: 'DIV' }, ...mais }
    const feito = []
    const ouvintes = {}
    const { addEventListener, removeEventListener } = globalThis.window
    Object.assign(globalThis.window, {
      addEventListener: (n, f) => (ouvintes[n] = f),
      removeEventListener: (n) => delete ouvintes[n],
    })
    const fim = listenUndoKey({
      drawing: false,
      editHistoryRef: { current: [{}] },
      undoEdit: () => feito.push('desfazer'),
      redoEdit: () => feito.push('refazer'),
    })
    ouvintes.keydown(e)
    fim()
    expect(ouvintes).toEqual({})
    Object.assign(globalThis.window, { addEventListener, removeEventListener })
    return [...feito, e.preventDefault.mock.calls.length]
  }
  test.each([
    ['Ctrl+Z', 'z', {}, ['desfazer', 1]],
    ['Ctrl+Y', 'y', {}, ['refazer', 1]],
    ['Ctrl+Shift+Z', 'Z', { shiftKey: true }, ['refazer', 1]],
    ['Cmd+Shift+Z', 'z', { ctrlKey: false, metaKey: true, shiftKey: true }, ['refazer', 1]],
    ['Y sozinho', 'y', { ctrlKey: false }, [0]],
  ])('%s', (_, key, mais, quer) => {
    expect(tecla(key, mais)).toEqual(quer)
  })

  // com o foco num campo: dele, enquanto se escreve; da aplicacao, se nao se escreveu nada
  test('num campo, sao dele so depois de se escrever nele', () => {
    const pagina = new EventTarget()
    const campo = (texto) => Object.assign(new EventTarget(), { matches: () => texto })
    const larga = followTyping(pagina)
    const chega = (tipo, target) => {
      const e = new Event(tipo)
      Object.defineProperty(e, 'target', { value: target })
      pagina.dispatchEvent(e)
    }
    const alt = campo(true)
    chega('focusin', alt)
    expect(tecla('z', { target: alt })).toEqual(['desfazer', 1])
    chega('input', alt)
    expect(tecla('z', { target: alt })).toEqual([0])
    expect(tecla('y', { target: alt })).toEqual([0])
    // «Continuar» devolve o foco ao campo, com o valor ja aplicado
    chega('focusin', alt)
    expect(tecla('z', { target: alt })).toEqual(['desfazer', 1])
    // um cursor nao tem nada escrito para desfazer
    const cursor = campo(false)
    chega('input', cursor)
    expect(tecla('z', { target: cursor })).toEqual(['desfazer', 1])
    chega('input', alt)
    larga()
    chega('focusin', cursor)
    expect(tecla('z', { target: alt })).toEqual([0])
  })
})
