/**
 * «Propor bases» no caso que deu origem ao #269: um projecto real de Geofísica (M300 RTK,
 * «Blocos», alcance visual de 1000 m) só com a base A, com o relevo global gravado à
 * volta dele. O voo 1 é o da calibração, que com bases voa à parte (#268) e a proposta
 * não trata. Quatro voos de linhas ficam fora do alcance; dos outros, três ou quatro têm aviso de
 * rádio ou de vista, e ficavam com a A.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { computeZones, layoutBlocks, proposalTargets } from '../../src/mission/baseLayout.js'
import { sightOf, sightWarned } from '../../src/mission/baseSight.js'
import { createBaseProposalRun } from '../../src/mission/baseProposal.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import {
  createViewshedRun,
  viewshedJobs,
  viewshedsByBlock,
} from '../../src/mission/viewshedPlan.js'

const read = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'))

/** A grelha gravada, lida com interpolação bilinear; null fora dela. */
function gridElevation({ west, south, dLon, dLat, nx, ny, zDm }) {
  const raw = Buffer.from(zDm, 'base64')
  const at = (i, j) => raw.readInt16LE((j * nx + i) * 2) / 10
  return (lon, lat) => {
    const x = (lon - west) / dLon
    const y = (lat - south) / dLat
    const i = Math.floor(x)
    const j = Math.floor(y)
    if (!(i >= 0 && j >= 0 && i < nx - 1 && j < ny - 1)) return null
    const [u, v] = [x - i, y - j]
    return (
      (1 - v) * ((1 - u) * at(i, j) + u * at(i + 1, j)) +
      v * ((1 - u) * at(i, j + 1) + u * at(i + 1, j + 1))
    )
  }
}

const VLOS_M = 1000
const ZONE_M = 100
const RESOLUTION_M = 30
const saved = read('projecto-lousal-bases.json')
const elevationAt = gridElevation(read('relevo-lousal.json'))
const project = normalizeProject({
  ...saved,
  bases: saved.bases.slice(0, 1),
  blockBase: {},
  blockBaseLayout: undefined,
})
const { blocks } = planMissionFromProject(project, {
  vlosM: VLOS_M,
  zoneRadiusM: ZONE_M,
  terrain: null,
})
const altitudeM = project.params.altitude
const zonesOf = (bases) => computeZones(bases, { elevationAt, radiusM: ZONE_M, maxReliefM: 10 })

/** Os voos com aviso e a base de cada um, com as bacias do painel. */
function look(bases, manual, terrainFollow) {
  const zones = zonesOf(bases)
  const layout = layoutBlocks({
    blocks,
    bases,
    zones,
    manual,
    vlosM: VLOS_M,
    defaultRadiusM: ZONE_M,
    elevationAt,
  })
  const jobs = viewshedJobs({
    blocks,
    layout,
    bases,
    zones,
    altitudeM,
    terrainFollow,
    resolutionM: RESOLUTION_M,
  })
  const run = createViewshedRun(jobs, { elevationAt, resolutionM: RESOLUTION_M })
  run.step(() => false)
  const { byBlock } = viewshedsByBlock(jobs, run.results)
  const ids = blocks.filter((b) => !b.calibrationOnly).map((b) => b.id)
  return {
    warned: ids.filter((id) => sightWarned(sightOf(byBlock[id]?.summary))),
    far: ids.filter((id) => !layout.byBlock[id].withinVlos),
    baseOf: (id) => layout.byBlock[id].baseId,
  }
}
const propose = (terrainFollow, terrain) => {
  const run = createBaseProposalRun({
    blocks,
    bases: project.bases,
    zones: zonesOf(project.bases),
    vlosM: VLOS_M,
    defaultRadiusM: ZONE_M,
    maxReliefM: 10,
    altitudeM,
    terrainFollow,
    terrain,
  })
  run.step(() => false)
  return run.result()
}

describe('projecto real, só com a base A', () => {
  const A = project.bases[0]
  const inReach = (view) => view.warned.filter((id) => !view.far.includes(id))

  test('pela distância, só os quatro voos fora do alcance pediam base', () => {
    expect(blocks).toHaveLength(12)
    expect(blocks.filter((b) => b.calibrationOnly).map((b) => b.id)).toEqual([1])
    const targets = proposalTargets({ blocks, bases: [A], vlosM: VLOS_M, defaultRadiusM: ZONE_M })
    expect(targets.map((b) => b.id)).toEqual([2, 3, 4, 5])
    const flat = propose(true, null)
    const { byBlock } = layoutBlocks({
      blocks,
      bases: flat.bases,
      manual: flat.blockBase,
      vlosM: VLOS_M,
      defaultRadiusM: ZONE_M,
    })
    for (const id of [2, 3, 4, 5]) {
      expect(byBlock[id].withinVlos).toBe(true)
      expect(byBlock[id].baseId, `voo ${id}`).not.toBe(A.id)
    }
  })

  test.each([
    ['com seguir terreno', true],
    ['sem seguir terreno', false],
  ])('%s, os voos com aviso dentro do alcance mudam de base e o aviso acaba', (_, tf) => {
    const before = look([A], {}, tf)
    expect(before.far).toEqual([2, 3, 4, 5])
    expect(inReach(before)).toEqual(expect.arrayContaining([9, 12]))
    const res = propose(tf, { elevationAt, resolutionM: RESOLUTION_M })
    expect(res.added).toBeGreaterThan(1)
    expect(res.added).toBeLessThanOrEqual(3)
    expect(res.bases[0]).toBe(A)
    const after = look(res.bases, res.blockBase, tf)
    expect(after.far).toEqual([])
    for (const id of inReach(before)) {
      expect(after.baseOf(id), `voo ${id}`).not.toBe(A.id)
      expect(after.warned, `voo ${id}`).not.toContain(id)
    }
    expect(after.warned).toEqual([])
    expect(res.stillWarned).toBe(0)
  })
})
