// Os menores da revisao da divisao da missao (#202): o maximo de voos por base
// na proposta, a base a mao entre dois cortes por linhas, o nome do ficheiro e
// o RTH das fichas, e o plano a partir do projecto igual ao da aplicacao.
import { afterEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { blockCells, layoutBlocks, proposeMoreBases } from '../../src/mission/baseLayout.js'
import { createBaseProposalRun } from '../../src/mission/baseProposal.js'
import { buildAreaExport } from '../../src/mission/areaExport.js'
import { carryOverCells } from '../../src/mission/cellCarryOver.js'
import { exportedFlightFiles, flightFiles } from '../../src/mission/flightFiles.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import { followArea, layoutToSave } from '../../src/mission/splitChoices.js'
import { rthByFlight } from '../../src/mission/transitLegs.js'
import { defaultRthHeightM } from '../../src/utils/exporters.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../src/utils/units.js'

const lat0 = 38.7
const mLon = metersPerDegLon(lat0)
const em = (x, y) => [-8 + x / mLon, lat0 + y / M_PER_DEG_LAT]
const rect = (w, h, x = 0, y = 0) => [em(x, y), em(x + w, y), em(x + w, y + h), em(x, y + h)]
const relevo = {
  elevationAt: (lon, lat) =>
    300 + ((lon + 8) * mLon) / 20 + 25 * Math.sin(((lat - lat0) * M_PER_DEG_LAT) / 300),
  bbox: [-9, 37.7, -7, 39.7],
  source: 'file',
  resolutionM: 10,
}

let sessao = null
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})
const abrir = async (p, opts) => {
  sessao = await abrirSessao(opts)
  await sessao.abrir(p)
  expect(sessao.project.projectError).toBeNull()
  return sessao
}

describe('«Propor bases» com maximo de voos por base e uma base do operador', () => {
  const blocos = []
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 6; i++) {
      const ring = rect(400, 400, i * 400, j * 400)
      blocos.push({ id: j * 6 + i + 1, cellRing: ring, waypoints: ring })
    }
  const minha = { id: 'b1', label: 'A', point: em(800, 1000), radiusM: null }
  const vlosM = 900
  const conferir = (res, opts = {}) => {
    const ver = (bases, manual) => layoutBlocks({ blocks: blocos, bases, manual, vlosM, ...opts })
    const antes = ver([minha], {})
    const vistos = blocos.map((b) => b.id).filter((id) => antes.byBlock[id].withinVlos)
    const depois = ver(res.bases, res.blockBase)
    expect(vistos.length).toBeGreaterThan(3)
    expect(res.added).toBeGreaterThan(0)
    for (const b of depois.bases)
      if (b.id !== 'b1') expect(b.blockIds.length, b.label).toBeLessThanOrEqual(3)
    expect(depois.bases[0].blockIds).toEqual(vistos)
    // so se fixam a mao os que, sem isso, mudavam de base
    const novas = Object.fromEntries(Object.entries(res.blockBase).filter(([, v]) => v !== 'b1'))
    const soltos = ver(res.bases, novas)
    const mudavam = vistos.filter((id) => soltos.byBlock[id].baseId !== 'b1')
    const fixos = Object.keys(res.blockBase).filter((id) => res.blockBase[id] === 'b1')
    expect(mudavam.length).toBeGreaterThan(0)
    expect(fixos.map(Number)).toEqual(mudavam)
    expect(fixos.length).toBeLessThan(vistos.length)
    // a do operador ja tinha mais: diz-se, em vez de lhe tirar blocos
    expect(res.overLimit).toEqual({ max: 3, labels: ['A'] })
  }

  test('as bases novas ficam no maximo e a do operador com os blocos que ja via', () => {
    conferir(proposeMoreBases({ blocks: blocos, bases: [minha], vlosM, maxBlocksPerBase: 3 }))
  })

  test('tambem na proposta com relevo, com as zonas das bases novas medidas', () => {
    const run = createBaseProposalRun({
      blocks: blocos,
      bases: [minha],
      vlosM,
      maxBlocksPerBase: 3,
      altitudeM: 100,
      terrainFollow: true,
      terrain: { elevationAt: () => 200 },
    })
    run.step(() => false)
    conferir(run.result())
  })

  test('sem maximo nada se fixa a mao, e com ele cumprido nada se diz', () => {
    const livre = proposeMoreBases({ blocks: blocos, bases: [minha], vlosM })
    expect(Object.values(livre.blockBase)).not.toContain('b1')
    expect(livre.overLimit).toBeNull()
    const folga = proposeMoreBases({ blocks: blocos, bases: [], vlosM, maxBlocksPerBase: 3 })
    expect(folga.overLimit).toBeNull()
  })

  test('sem bases novas a propor, a que passa do maximo tambem se diz', () => {
    const res = proposeMoreBases({
      blocks: blocos,
      bases: [minha],
      vlosM: 5000,
      maxBlocksPerBase: 10,
    })
    expect(res).toMatchObject({ added: 0, blockBase: {}, overLimit: { max: 10, labels: ['A'] } })
  })
})

describe('a base a mao entre dois cortes por linhas', () => {
  const area = rect(1700, 1500)
  const plano = (mais = {}, params = {}) =>
    planMissionFromProject(
      {
        drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
        battery: { usefulMin: 20 },
        ring: area,
        bases: [],
        split: { mode: 'lines' },
        params: {
          altitude: 90,
          speed: 10,
          angle: 90,
          crosshatch: true,
          includeNadir: true,
          ...params,
        },
        ...mais,
      },
      { vlosM: 1000 },
    )
  const chaves = (b) =>
    b.lines.map((l, i) => {
      const nadir = b.nadirLineLocal != null && i >= b.nadirLineLocal
      const pontas = [l[0], l[l.length - 1]].map((p) => p.map((v) => v.toFixed(6)).join())
      return `${nadir}|${pontas.sort().join('|')}`
    })
  const passar = (de, para, id, extra = {}) =>
    carryOverCells({
      oldRing: area,
      newRing: area,
      oldCells: de,
      newCells: para,
      manual: { [id]: 'b' },
      ...extra,
    })

  test('dupla grelha com nadir: so passa para voos com linhas em comum', () => {
    const a = plano()
    const b = plano({}, { speed: 10.2 })
    const [ca, cb] = [blockCells(a.blocks), blockCells(b.blocks)]
    expect(a.blocks.length).toBeGreaterThan(5)
    let passaram = 0
    let pelosContornos = 0
    const semLinhas = (cs) => cs.map(({ id, ring }) => ({ id, ring }))
    for (const velho of a.blocks) {
      const minhas = new Set(chaves(velho))
      const estranhos = (r) =>
        Object.keys(r.manual).filter(
          (id) => !chaves(b.blocks.find((x) => x.id === Number(id))).some((k) => minhas.has(k)),
        )
      const r = passar(ca, cb, velho.id)
      expect(estranhos(r), `voo ${velho.id}`).toEqual([])
      passaram += Object.keys(r.manual).length
      // um ficheiro sem as linhas compara-se pelos contornos, como antes
      pelosContornos += estranhos(passar(semLinhas(ca), cb, velho.id)).length
    }
    expect(passaram).toBeGreaterThanOrEqual(a.blocks.length - 2)
    expect(pelosContornos).toBeGreaterThan(0)
  })

  test('outro espacamento, outro angulo e a area deslocada: a maioria das linhas manda', () => {
    const uma = { crosshatch: false, includeNadir: false }
    const a = blockCells(plano({}, uma).blocks)
    for (const mais of [{ sideOverlap: 63 }, { angle: 94 }]) {
      const b = blockCells(plano({}, { ...uma, ...mais }).blocks)
      const manual = Object.fromEntries(a.map((c) => [c.id, `b${c.id}`]))
      const { manual: novo } = passar(a, b, 1, { manual })
      expect(Object.keys(novo).length).toBeGreaterThan(b.length / 2)
      // pela ordem dos voos, cada um do antigo que voava as suas linhas
      const donos = Object.values(novo).map((v) => Number(v.slice(1)))
      expect(donos).toEqual([...donos].sort((x, y) => x - y))
    }
    const ao = (p) => [p[0] + 0.05, p[1] + 0.02]
    const longe = a.map((c) => ({
      id: c.id,
      ring: c.ring.map(ao),
      lines: c.lines.map((l) => l.map(ao)),
    }))
    const nova = area.map(ao)
    for (const c of a)
      expect(passar(a, longe, c.id, { newRing: nova }).manual).toEqual({ [c.id]: 'b' })
    // a disposicao guardada leva as linhas com ela
    const st = followArea({ key: 'k', ring: area, cells: a }, nova)
    expect(st.cells[0].lines[0][0][0]).toBeCloseTo(longe[0].lines[0][0][0], 9)
  })

  test('voos de uma so linha e linhas sem comprimento', () => {
    const linha = (id, y, x = 0) => ({
      id,
      ring: [em(x, y), em(x + 900, y)],
      lines: [[em(x, y), em(x + 900, y)]],
    })
    const de = [linha(1, 0), linha(2, 60)]
    expect(passar(de, [linha(1, 60), linha(2, 0)], 1).manual).toEqual({ 2: 'b' })
    const vazia = { id: 9, ring: [em(0, 0), em(0, 0)], lines: [[em(0, 0), em(0, 0)]] }
    expect(passar(de, [vazia], 1)).toMatchObject({ manual: {}, lost: 1 })
  })

  test('o projecto grava as linhas, le os ficheiros sem elas e larga as estragadas', () => {
    const cells = blockCells(plano().blocks)
    const nadir = cells.find((c) => c.nadirFrom != null)
    expect(nadir).toBeDefined()
    const layout = layoutToSave({ key: 'k', ring: area, cells }, [nadir.id])
    expect(layout.cells).toEqual([nadir])
    const p = JSON.parse(
      JSON.stringify(
        serializeProject({
          ring: area,
          areaOrigin: 'draw',
          split: { mode: 'lines' },
          bases: [{ id: 'b', label: 'A', point: em(0, 0), radiusM: null }],
          blockBase: { [nadir.id]: 'b' },
          blockBaseLayout: layout,
        }),
      ),
    )
    expect(normalizeProject(p).blockBaseLayout).toEqual(layout)
    const { id, ring } = nadir
    const com = (cell) =>
      normalizeProject({ ...p, blockBaseLayout: { ...layout, cells: [cell] } }).blockBaseLayout
    expect(com({ id, ring }).cells).toEqual([{ id, ring }])
    for (const lines of [null, [], [[em(0, 0)]], [[em(0, 0), [null, 1]]]])
      expect(com({ ...nadir, lines }).cells).toEqual([{ id, ring }])
    expect(com({ ...nadir, nadirFrom: -1 }).cells[0].nadirFrom).toBeUndefined()
  })
})

describe('as fichas de campo dizem o que vai no ficheiro', () => {
  test('uma divisao que da um so voo: o KMZ da missao', async () => {
    const s = await abrir({
      version: 2,
      missionName: 'sessao',
      drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
      battery: { batteryId: null, usefulMin: 30 },
      params: { altitude: 90, speed: 10, angle: 0, tieLine: true },
      split: { mode: 'lines' },
      ring: rect(300, 300),
      areaOrigin: 'draw',
      bases: [{ id: 'a', label: 'A', point: em(0, 0), radiusM: null }],
    })
    expect(s.area.blocks).toHaveLength(1)
    const { blocks, params } = buildAreaExport({
      missionName: 'sessao',
      plan: s.area.planOk,
      blocks: s.area.blocks,
      layout: s.area.baseLayout,
      spacingM: 50,
      sensorType: 'camera',
      altitude: 90,
      speed: 10,
      tieLine: true,
    })
    expect(blocks).toBeNull()
    expect(s.area.flightFiles).toHaveLength(1)
    expect(s.area.flightFiles[0]).toMatchObject({
      blockId: s.area.blocks[0].id,
      flightLabel: 'A-1',
      name: params.name,
      file: `${params.name}.kmz`,
    })
  })

  test('com mais voos, o nome de cada um', () => {
    const args = { baseName: 'x_area', blockIds: [1, 2] }
    expect(exportedFlightFiles(args)).toEqual(flightFiles(args))
    expect(exportedFlightFiles({ baseName: 'x', blockIds: [] })).toEqual([])
  })

  test('RTH: o resto da conta das cotas nao soma 1 m, e nunca da menos do que o ficheiro', () => {
    let restos = 0
    // da cota comum para a da zona e ao contrario, como em transitLegs
    for (let i = 0; i < 4000; i++) {
      const h = 80 + (i % 400) / 10
      const [comum, zona] = [i * 0.0013, i * 0.0913]
      const w = h + (zona - comum) + (comum - zona)
      if (Math.ceil(w) > Math.ceil(h)) restos++
      const [r] = rthByFlight([{ flight: 'A-1', waypoints: [[0, 0, w]] }])
      expect(r.rthM, `${h}`).toBe(defaultRthHeightM(h))
    }
    expect(restos).toBeGreaterThan(0)
    // a altitude pedida entra tal como vai para o ficheiro
    for (const altitudeM of [80.04, 90.0000001])
      expect(rthByFlight([{ waypoints: [[0, 0, altitudeM]] }], { altitudeM })[0].rthM).toBe(
        defaultRthHeightM(altitudeM),
      )
  })
})

describe('o plano a partir do projecto e o da aplicacao', () => {
  const bases = [
    { id: 'a', label: 'A', point: em(0, 0), radiusM: null },
    { id: 'b', label: 'B', point: em(1500, 900), radiusM: 50 },
  ]
  const projecto = (mais) => ({
    version: 2,
    drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
    battery: { batteryId: null, usefulMin: 20 },
    params: { altitude: 90, speed: 10, angle: 0 },
    split: { mode: 'none', mosaic: 3 },
    ring: rect(1500, 900),
    areaOrigin: 'draw',
    bases,
    ...mais,
  })
  const linhas = (r) => r.blocks?.map((b) => [b.id, b.lines]) ?? r.planOk.lines

  test('a grelha da ancora refaz-se, que o ficheiro nao a leva', async () => {
    const anchor = { center: em(500, 500), length: 400, width: 300, orientation: 30 }
    for (const [cols, rows] of [
      [3, 2],
      [1, 1],
    ]) {
      const s = await abrir(
        projecto({ areaOrigin: 'anchor', anchor: { ...anchor, cols, rows, shape: 'rect' } }),
      )
      const n = normalizeProject(s.gravado())
      expect(n.cells).toBeUndefined()
      const r = planMissionFromProject(n)
      expect(r.blocks?.length ?? 0).toBe(cols * rows > 1 ? 6 : 0)
      expect(linhas(r)).toEqual(linhas(s.area))
      expect(r.ring).toEqual(s.geom.ring)
      await s.fechar()
      sessao = null
    }
    // sem centro vale o contorno gravado
    const solta = normalizeProject(projecto({ areaOrigin: 'anchor' }))
    expect(planMissionFromProject(solta).ring).toEqual(solta.ring)
  })

  test.each([
    ['mosaico', { split: { mode: 'tiles', tileSize: 500, mosaic: 3 }, blockBase: { 1: 'b' } }],
    ['linhas', { split: { mode: 'lines' }, blockBase: { 2: 'a' } }],
    ['rota unica', {}],
    ['base fora do relevo', { bases: [{ ...bases[0], point: [-20, 30] }] }],
  ])('alturas de cada voo na cota da sua base: %s', async (nome, mais) => {
    const terrain = {
      ...relevo,
      elevationAt: (lon, lat) => (lon < -9 ? null : relevo.elevationAt(lon, lat)),
    }
    const s = await abrir(projecto({ ...mais, terrainFollow: { enabled: true, tolerance: 5 } }), {
      terrain,
    })
    const r = planMissionFromProject(normalizeProject(s.gravado()), {
      terrain,
      vlosM: s.hw.vlosM,
      zoneRadiusM: s.hw.equipment.zoneRadiusM,
    })
    const alturas = (t) => (t.blocks3 ?? [t]).map((b) => b.waypoints.map((w) => w[2]))
    expect(s.area.terrainResult.error).toBeUndefined()
    expect(alturas(r.terrainResult)).toEqual(alturas(s.area.terrainResult))
    expect(r.terrainResult.refElev).toBe(s.area.terrainResult.refElev)
    if (nome === 'mosaico') expect(new Set(s.area.blockRefs.refs).size).toBe(2)
  })
})
