/**
 * O que um ficheiro de projecto pode trazer: cada número com os limites do seu campo, cada
 * correcção dita, e a geometria vista antes de qualquer conta (src/mission/projectGeometry.js).
 */
import { afterEach, describe, expect, test } from 'vitest'
import { abrirSessao } from '../lib/sessao.mjs'
import { DEFAULT_PARAMS, DEFAULT_SPLIT, PARAM_LIMITS } from '../../src/mission/defaults.js'
import { LINE_VERTICES_LIMIT } from '../../src/mission/limits/imports.js'
import { PROJECT_RING_VERTICES, PROJECT_VERTICES } from '../../src/mission/limits/projectFile.js'
import { normalizeProject, serializeProject } from '../../src/mission/project.js'
import { geometryRefusal } from '../../src/mission/projectGeometry.js'
import { migrateProject } from '../../src/mission/projectMigration.js'
import { DEFAULT_FACE_CONFIG } from '../../src/utils/faceMode.js'

const em = (x, y) => [-8 + x / 87000, 38.7 + y / 111000]
const ring = [em(0, 0), em(900, 0), em(900, 700), em(0, 700)]
const hole = [em(300, 300), em(400, 300), em(400, 400)]
/** Um ficheiro como a versão 2 os gravava, sem o que veio depois. */
const antigo = (mais = {}) => ({
  version: 2,
  missionName: 'limites',
  drone: { aircraftId: 'M300RTK', payloadId: 'P1' },
  params: { ...DEFAULT_PARAMS, altitude: 100, speed: 10 },
  split: { ...DEFAULT_SPLIT },
  ring,
  areaOrigin: 'draw',
  bases: [],
  ...mais,
})
const params = (mais) => antigo({ params: { ...DEFAULT_PARAMS, altitude: 100, ...mais } })
const corrige = (p) => migrateProject(p).corrected
/** Um contorno de `n` vértices, à volta de um círculo de 500 m. */
const redondo = (n) =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n
    return em(500 * Math.cos(a), 500 * Math.sin(a))
  })

let sessao = null
afterEach(async () => {
  await sessao?.fechar()
  sessao = null
})

describe('os números de um ficheiro têm os limites dos campos do painel', () => {
  test('um projecto da versão 2 dentro dos limites abre sem nota', () => {
    expect(corrige(antigo())).toEqual([])
    expect(
      corrige(antigo({ holes: [hole], split: { ...DEFAULT_SPLIT, noFlyZones: [0] } })),
    ).toEqual([])
  })

  test.each(Object.entries(PARAM_LIMITS).filter(([k]) => !/angle|heading|Strike/i.test(k)))(
    'params.%s: acima do máximo fica no máximo, e diz-se',
    (k, [, max]) => {
      const from = max + 1000
      const { project, corrected } = migrateProject(params({ [k]: from }))
      expect(project.params[k]).toBe(max)
      expect(corrected).toEqual([{ field: `params.${k}`, from, to: max }])
    },
  )

  test('a velocidade fica no que a aeronave voa; 0,01 m de espaçamento, no mínimo do campo', () => {
    expect(corrige(params({ speed: 500 }))).toEqual([{ field: 'params.speed', from: 500, to: 15 }])
    expect(corrige(params({ manualSpacing: 0.01 }))).toEqual([
      { field: 'params.manualSpacing', from: 0.01, to: PARAM_LIMITS.manualSpacing[0] },
    ])
  })

  test('uma altitude negativa não passa a rente ao chão: fica a omissão', () => {
    expect(corrige(params({ altitude: -10 }))).toEqual([
      { field: 'params.altitude', from: -10, to: DEFAULT_PARAMS.altitude },
    ])
  })

  test('os outros modos: o que a leitura recorta também se diz', () => {
    const faceConfig = { ...DEFAULT_FACE_CONFIG, speedMS: 900 }
    const n = normalizeProject(antigo({ faceConfig }))
    expect(n.migration.corrected).toEqual([
      { field: 'faceConfig.speedMS', from: 900, to: n.faceConfig.speedMS },
    ])
    expect(n.faceConfig.speedMS).toBeLessThan(900)
  })

  test('campos que a aplicação não conhece saem, com nota', () => {
    const p = antigo({ futuro: { a: 1 }, split: { ...DEFAULT_SPLIT, novo: 'x' } })
    expect(corrige(p)).toEqual([
      { field: 'futuro', from: { a: 1 }, to: null },
      { field: 'split.novo', from: 'x', to: null },
    ])
  })

  test('uma marca de «não sobrevoar» numa zona que não há sai, com nota', () => {
    const split = { ...DEFAULT_SPLIT, noFlyZones: [0, 7] }
    expect(corrige(antigo({ holes: [hole], split }))).toEqual([
      { field: 'split.noFlyZones', from: [0, 7], to: [0] },
    ])
    // sem zonas, são restos de uma área apagada: a aplicação grava-os, e não valem nada
    expect(corrige(antigo({ split }))).toEqual([])
  })

  test('corrigir o que se gravou depois de corrigido não muda nada', () => {
    const n = normalizeProject(params({ altitude: 9999, speed: 500 }))
    expect(corrige(JSON.parse(JSON.stringify(serializeProject(n))))).toEqual([])
  })
})

describe('a geometria vê-se antes de qualquer conta', () => {
  test.each([
    ['1e300', [1e300, 1e300], '1e+300'],
    ['metros', [-5714.63, -185037.4], '-5714.63'],
    ['longitude 361', [361, 38], '361'],
  ])('um vértice que não é do mundo recusa-se: %s', (_, ponto, lon) => {
    const p = antigo({ ring: [...ring.slice(0, 3), ponto] })
    expect(migrateProject(p)).toBeNull()
    expect(geometryRefusal(p)).toMatchObject({ key: 'project.err.range', vars: { lon } })
  })

  test('um contorno maior do que se voa', () => {
    expect(geometryRefusal(antigo({ ring: [...ring.slice(0, 3), [20, 38]] }))).toEqual({
      key: 'project.err.span',
      vars: { deg: 28, max: 2 },
    })
  })

  test('vértices a mais, na área, num buraco, numa zona de fora, ao todo e numa linha', () => {
    const demais = redondo(PROJECT_RING_VERTICES + 1)
    const recusa = (n, max) => ({ key: 'project.err.vertices', vars: { n, max } })
    for (const mais of [
      { ring: demais },
      { holes: [demais] },
      { split: { ...DEFAULT_SPLIT, outsideZones: [demais] } },
    ]) {
      expect(migrateProject(antigo(mais))).toBeNull()
      expect(geometryRefusal(antigo(mais))).toEqual(recusa(demais.length, PROJECT_RING_VERTICES))
    }
    const muitos = Array(11).fill(redondo(PROJECT_RING_VERTICES))
    expect(geometryRefusal(antigo({ holes: muitos }))).toEqual(
      recusa(11 * PROJECT_RING_VERTICES + ring.length, PROJECT_VERTICES),
    )
    const centreline = redondo(LINE_VERTICES_LIMIT + 1)
    expect(geometryRefusal(antigo({ corridorConfig: { centreline } }))).toEqual(
      recusa(centreline.length, LINE_VERTICES_LIMIT),
    )
  })

  test('até ao limite, abre; o que nem é uma lista de pontos fica para quem o lê', () => {
    expect(geometryRefusal(antigo({ ring: redondo(PROJECT_RING_VERTICES) }))).toBeNull()
    for (const p of [null, 'x', {}, { ring: 'x' }, { holes: [[null, 'x']] }])
      expect(geometryRefusal(p)).toBeNull()
  })

  test('na aplicação: a mensagem diz porquê, e o trabalho aberto não muda', async () => {
    sessao = await abrirSessao()
    await sessao.abrir(antigo())
    await sessao.abrir(antigo({ ring: redondo(6000) }))
    expect(sessao.project.projectError).toBe('project.err.vertices')
    expect(sessao.geom.ring).toHaveLength(4)
    await sessao.abrir({ nada: 1 })
    expect(sessao.project.projectError).toBe('project.err.invalid')
  })
})
