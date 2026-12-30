/**
 * As sobreposições de cada tipo de sensor (src/mission/sensorOverlaps.js) e as fotografias
 * da L3 no cartão da missão: a troca à mão, pelos hooks verdadeiros, com uma só pergunta e
 * um só Ctrl+Z; o projecto, que as grava e abre com as suas; e o destino do preflight.
 *
 * O que NÃO se verifica aqui: os campos e os botões no browser
 * (tests/e2e/cenarios/l3-fotografias.mjs).
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, test, afterAll, beforeAll } from 'vitest'
import LidarPhotos from '../../src/components/panel/LidarPhotos.jsx'
import { correctedField } from '../../src/components/panel/correctedField.js'
import { droneForAircraft } from '../../src/data/drones.js'
import { translate } from '../../src/i18n.jsx'
import { DEFAULT_PARAMS } from '../../src/mission/defaults.js'
import { photoOverlap, pointCloudPhotos } from '../../src/mission/pointCloud.js'
import { preflightAction } from '../../src/mission/preflightActions.js'
import { normalizeProject } from '../../src/mission/project.js'
import { OVERLAP_DEFAULTS, overlapKind, swapOverlaps } from '../../src/mission/sensorOverlaps.js'
import { em, rect } from '../lib/limiares.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const pt = (k, v) => translate('pt', k, v)
const par = (frontOverlap, sideOverlap) => ({ frontOverlap, sideOverlap })
const de = (o) => [o.frontOverlap, o.sideOverlap]

const P1 = { aircraftId: 'M400', payloadId: 'P1' }
const L3 = { aircraftId: 'M400', payloadId: 'L3' }
const MAPPER = { aircraftId: 'M300RTK', payloadId: 'MAPPER_PLUS' }
const M3E = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const PROPRIO = { aircraftId: 'M400', payloadId: 'CUSTOM' }

describe('a troca, por si', () => {
  test('as omissões: câmara 80/70, LiDAR 70/50, e as dos parâmetros iguais', () => {
    expect(de(OVERLAP_DEFAULTS.camera)).toEqual([80, 70])
    expect(de(OVERLAP_DEFAULTS.lidar)).toEqual([70, 50])
    expect(de(DEFAULT_PARAMS)).toEqual([80, 70])
  })
  test('o tipo de cada sensor', () => {
    expect([P1, L3, MAPPER, M3E].map((d) => overlapKind(d, null))).toEqual([
      ...['camera', 'lidar', 'lidar', 'camera'],
    ])
    expect(overlapKind(PROPRIO, { mode: 'lidar' })).toBe('lidar')
    expect(overlapKind(PROPRIO, { mode: 'camera' })).toBe('camera')
    expect(overlapKind({ payloadId: 'R3' }, null)).toBeNull()
  })
  test('sem mudar de tipo, ou com o magnetómetro, nada', () => {
    const params = par(77, 44)
    for (const [from, to] of [
      ['lidar', 'lidar'],
      ['camera', 'camera'],
      [null, 'camera'],
      ['lidar', null],
    ])
      expect(swapOverlaps({ from, to, params })).toBeNull()
  })
  test('o corredor com as suas guarda e repõe as dele; com as da área não muda', () => {
    const params = par(80, 70)
    const own = { ownParams: true, ...par(90, 85) }
    const ida = swapOverlaps({ from: 'camera', to: 'lidar', params, corridor: own })
    // sem as suas com LiDAR, começa nas da área
    expect(de(ida.corridor)).toEqual([70, 50])
    const volta = swapOverlaps({
      ...{ from: 'lidar', to: 'camera', params: ida.params, memory: ida.memory },
      corridor: { ownParams: true, ...par(70, 35) },
    })
    expect(de(volta.corridor)).toEqual([90, 85])
    expect(volta.memory.lidar.corridor).toEqual(par(70, 35))
    const area = { ...own, ownParams: false }
    expect(
      swapOverlaps({ from: 'camera', to: 'lidar', params, corridor: area }).corridor,
    ).toBeNull()
  })
})

const AREA = rect(0, 0, 1200, 800)
const projecto = (mais = {}) => ({
  version: 2,
  missionName: 'sessao',
  drone: P1,
  battery: { usefulMin: 28 },
  ring: AREA,
  areaOrigin: 'draw',
  params: { altitude: 100, angle: 90, speed: 10, ...par(85, 75) },
  split: { mode: 'tiles', tileSize: 400 },
  bases: [{ id: 'a', label: 'A', point: em(600, 400) }],
  ...mais,
})

describe('a troca, no painel', () => {
  let s
  beforeEach(async () => {
    s = await abrirSessao()
  })
  afterEach(() => s.fechar())
  const monta = (d) => s.act(() => s.painel.hw.setDrone(d))
  const escreve = (o) => s.act(() => s.painel.areaParams.setParam(o))
  const agora = () => de(s.params)
  const marcarTodos = async () => {
    for (const f of s.dia.log.plan.map((x) => x.label)) await s.act(() => s.dia.mark(f))
  }

  test('câmara, LiDAR e câmara: voltam as de cada um, também as escritas', async () => {
    await s.abrir(projecto())
    await monta(L3)
    expect(agora()).toEqual([70, 50])
    await escreve(par(60, 35))
    await monta(P1)
    expect(agora()).toEqual([85, 75])
    await monta(L3)
    expect(agora()).toEqual([60, 35])
    expect(s.params.altitude).toBe(100)
  })

  test('entre a L3 e o Mapper+, e entre duas câmaras, nada muda', async () => {
    await s.abrir(projecto({ drone: L3, params: par(66, 33) }))
    await monta(MAPPER)
    expect(agora()).toEqual([66, 33])
    await monta(L3)
    expect(agora()).toEqual([66, 33])
    await monta(P1)
    expect(agora()).toEqual([80, 70])
    await escreve(par(82, 61))
    await monta(M3E)
    expect(agora()).toEqual([82, 61])
  })

  test('trocar de aeronave leva o sensor, e com ele as sobreposições', async () => {
    await s.abrir(projecto())
    await monta(L3)
    // o M4T não monta a L3: fica com a câmara dele
    await monta(droneForAircraft(s.hw.drone, 'M4T'))
    expect([s.hw.drone.payloadId, agora()]).toEqual(['M4T_WIDE', [85, 75]])
  })

  test('um projecto antigo abre com o que gravou, e só a troca as muda', async () => {
    await s.abrir(projecto({ drone: L3, params: par(80, 70) }))
    expect(agora()).toEqual([80, 70])
    expect('overlapMemory' in s.gravado()).toBe(false)
    await monta(P1)
    expect(agora()).toEqual([80, 70])
    await monta(L3)
    expect(agora()).toEqual([80, 70])
  })

  test('a memória vai no projecto, e não passa para outro que se abra', async () => {
    await s.abrir(projecto())
    await monta(L3)
    const ficheiro = s.gravado()
    expect(ficheiro.overlapMemory).toEqual({ camera: { area: par(85, 75) } })
    await s.abrir(projecto({ drone: L3, params: par(70, 50) }))
    expect(s.hw.overlapMemory).toBeNull()
    await s.abrir(ficheiro)
    expect(agora()).toEqual([70, 50])
    await monta(P1)
    expect(agora()).toEqual([85, 75])
  })

  test('o corredor com sobreposições próprias', async () => {
    const corridorConfig = { ownParams: true, ...par(90, 85) }
    await s.abrir(projecto({ corridorConfig }))
    await monta(MAPPER)
    expect([de(s.corridorConfig), agora()]).toEqual([
      [70, 50],
      [70, 50],
    ])
    await monta(P1)
    expect([de(s.corridorConfig), agora()]).toEqual([
      [90, 85],
      [85, 75],
    ])
  })

  test('com voos feitos: uma pergunta, e um só Ctrl+Z para o sensor e as sobreposições', async () => {
    await s.abrir(projecto({ corridorConfig: { ownParams: true, ...par(90, 85) } }))
    await marcarTodos()
    const estado = () =>
      JSON.stringify([s.hw.drone, agora(), de(s.corridorConfig), s.hw.overlapMemory])
    const [era, feitos] = [estado(), [...s.dia.done]]
    expect(feitos.length).toBeGreaterThan(0)
    await monta(L3)
    expect(s.flown.question?.what).toBe('drone')
    expect(estado()).toBe(era)
    await s.act(() => s.flown.answer(false))
    expect(estado()).toBe(era)

    await monta(L3)
    await s.act(() => s.flown.answer(true))
    expect(s.flown.question).toBeNull()
    expect([s.hw.drone.payloadId, agora()]).toEqual(['L3', [70, 50]])
    const depois = estado()
    await s.act(() => s.geom.undoEdit())
    expect([estado(), [...s.dia.done]]).toEqual([era, feitos])
    await s.act(() => s.geom.redoEdit())
    expect(estado()).toBe(depois)
  })

  test('o sensor próprio de um projecto antigo, de LiDAR para câmara e de volta', async () => {
    const custom = { mode: 'lidar', fov: 60 }
    await s.abrir(projecto({ drone: PROPRIO, custom, params: par(80, 40) }))
    expect([s.hw.sensor.type, agora()]).toEqual(['lidar', [80, 40]])
    await s.act(() => s.painel.hw.setCustom({ ...s.hw.custom, fov: 50 }))
    expect([s.hw.custom.fov, agora()]).toEqual([50, [80, 40]])
    await s.act(() => s.painel.hw.setCustom({ ...s.hw.custom, mode: 'camera' }))
    expect([s.hw.sensor.type, agora()]).toEqual(['camera', [80, 70]])
    await s.act(() => s.painel.hw.setCustom({ ...s.hw.custom, mode: 'lidar' }))
    expect([s.hw.custom.fov, agora()]).toEqual([50, [80, 40]])
  })
})

describe('a memória lida de um ficheiro', () => {
  const le = (overlapMemory) => normalizeProject({ version: 2, ring: AREA, overlapMemory })
  test('o que não se lê corrige-se, e diz-se', () => {
    const n = le({ camera: { area: { frontOverlap: 200, sideOverlap: 'x' } }, radar: {} })
    expect(n.overlapMemory).toEqual({ camera: { area: par(95, 70) } })
    expect(n.migration.corrected.map((c) => c.field)).toEqual([
      ...['overlapMemory.camera.area.frontOverlap', 'overlapMemory.camera.area.sideOverlap'],
      'overlapMemory.radar',
    ])
    expect(correctedField(n.migration.corrected[0], pt).name).toMatch(/sobreposições guardadas/)
    for (const lixo of ['x', [], { camera: 3 }, { lidar: {} }]) {
      expect(le(lixo).overlapMemory).toBeUndefined()
    }
    expect(le(null).migration.corrected).toEqual([])
  })
})

describe('a velocidade e a sobreposição das fotografias da L3 andam ligadas', () => {
  let s
  beforeAll(async () => {
    s = await abrirSessao()
  })
  afterAll(() => s.fechar())
  const escreve = (o) => s.act(() => s.painel.areaParams.setParam(o))
  const abre = (drone, params) =>
    s.abrir(projecto({ drone, params: { ...DEFAULT_PARAMS, altitude: 50, speed: 8, ...params } }))
  const agora = () => [s.areaParams.rawParams.speed, s.areaParams.rawParams.frontOverlap]

  test('a sobreposição dá a velocidade: a 50 m, 80 % são 4,2 m/s e 70 % são 6,2', async () => {
    await abre(L3, par(70, 70))
    expect(agora()).toEqual([8, 70])
    await escreve({ frontOverlap: 80 })
    expect(agora()).toEqual([4.2, 80])
    await escreve({ frontOverlap: 70 })
    expect(agora()).toEqual([6.2, 70])
  })
  test('a velocidade dá a sobreposição: a 50 m, 8 m/s são 61 %, 4,2 são 80 %', async () => {
    await abre(L3, par(70, 70))
    await escreve({ speed: 8 })
    expect(agora()).toEqual([8, 61])
    await escreve({ speed: 4.2 })
    expect(agora()).toEqual([4.2, 80])
    await escreve({ speed: 1 })
    expect(agora()).toEqual([1, 95])
  })
  test('escrever qualquer velocidade nunca deixa a sobreposição abaixo da pedida', () => {
    for (const altitude of [5, 20, 50, 83, 120, 300])
      for (let d = 10; d <= 250; d++) {
        const speed = d / 10
        const frontOverlapPct = photoOverlap({ altitude, speed })
        const p = pointCloudPhotos({ altitudeM: altitude, speed, frontOverlapPct })
        expect(p.short, `${altitude} m, ${speed} m/s`).toBe(false)
      }
  })
  test('a altura mantém a sobreposição e recalcula a velocidade, sem passar a da aeronave', async () => {
    await abre(L3, par(70, 70))
    await escreve({ frontOverlap: 80 })
    await escreve({ altitude: 80 })
    expect(agora()).toEqual([6.7, 80])
    await escreve({ altitude: 500 })
    expect(agora()).toEqual([s.hw.speedRange.max, 80])
    await escreve({ altitude: 50 })
    expect(agora()).toEqual([4.2, 80])
  })
  test('uma velocidade abaixo da máxima fica ao subir, e baixa quando deixa de chegar', async () => {
    await abre(L3, { ...par(70, 70), altitude: 80 })
    await escreve({ altitude: 100 })
    expect(agora()).toEqual([8, 70])
    await escreve({ altitude: 50 })
    expect(agora()).toEqual([6.2, 70])
  })
  test('a sobreposição lateral não muda nenhuma das duas, nem as de uma câmara se ligam', async () => {
    await abre(L3, par(70, 70))
    await escreve({ sideOverlap: 60 })
    expect(agora()).toEqual([8, 70])
    await abre(P1, par(80, 70))
    await escreve({ frontOverlap: 70 })
    await escreve({ speed: 5 })
    expect(agora()).toEqual([5, 70])
  })
})

describe('as fotografias da L3', () => {
  const html = (mais) =>
    renderToStaticMarkup(
      createElement(LidarPhotos, {
        t: pt,
        sizes: ['25mp', '100mp'],
        size: '100mp',
        onSize: () => {},
        setParam: () => {},
        speedRange: { min: 1, max: 15 },
        speed: 10,
        ...mais,
        params: { altitude: 80, frontOverlap: 70, ...mais?.params },
      }),
    )
  // o que se lê: o número e a unidade vão num elemento seu
  const texto = (mais) =>
    html(mais)
      .split('<')
      .map((x) => x.slice(x.indexOf('>') + 1))
      .join('')
  test('a 70 %, 80 m e 10 m/s: o intervalo e a sobreposição, sem aviso', () => {
    expect(texto()).toContain('A 10 m/s, uma fotografia a cada 2.0 s (20.0 m).')
    expect(html()).not.toContain('l3-photo-short')
  })
  test('a 80 %: o que sai e a velocidade que chega', () => {
    const h = texto({ params: { frontOverlap: 80 } })
    expect(h).toContain('A 10 m/s, as fotografias ficam com 70 % de sobreposição.')
    expect(h).toContain('Para 80 %, voe no máximo a 6.7 m/s.')
    expect(h).toContain('Reduzir a velocidade para 6.7 m/s')
    expect(html({ params: { frontOverlap: 80 }, speed: 6.7 })).not.toContain('l3-photo-short')
    // 0,1 m/s acima, já avisa: a tabela e o aviso têm o mesmo limite
    expect(html({ params: { frontOverlap: 80 }, speed: 6.8 })).toContain('l3-photo-short')
  })
  test('a velocidade máxima de cada sobreposição, nunca acima da aeronave', () => {
    const vistas = (altitude) =>
      [
        ...html({ params: { altitude } }).matchAll(/>(\d+) %<\/span><span[^>]*>([\d.]+) m\/s</g),
      ].map((m) => `${m[1]}:${m[2]}`)
    expect(vistas(80)).toEqual(['60:13.3', '70:10', '80:6.7'])
    expect(vistas(120)).toEqual(['60:15', '70:15', '80:10.1'])
  })
  test('se nem a velocidade mínima chega, não a propõe', () => {
    const h = html({ params: { altitude: 15, frontOverlap: 90 }, speed: 3 })
    expect(h).toContain('l3-photo-short')
    expect(h).not.toContain('l3-photo-slower')
    expect(texto({ params: { altitude: 15, frontOverlap: 90 }, speed: 3 })).toContain(
      'Aumente a altura ou reduza a sobreposição',
    )
  })
  test('o botão do preflight leva às fotografias, no cartão da missão', () => {
    const a = preflightAction({ code: 'pointcloud-photo-overlap' }, { missionMode: 'area' })
    expect(a.place).toMatchObject({ card: 'missao', box: 'l3-fotos', mode: 'area' })
    expect(a.place.drawer).toBeUndefined()
    expect(html()).toContain(`data-testid="box-${a.place.box}"`)
  })
})
