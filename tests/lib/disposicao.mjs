/**
 * Um projecto com escolhas de blocos (`disabledTiles`, `blockBase`) escritas só
 * com o número, como os testes as escrevem, gravado com a divisão de agora a que
 * se referem: sem ela, ao abrir, as escolhas saem (projectMigration.js).
 */
import { blockCells, blockLayoutKey } from '../../src/mission/baseLayout.js'
import { planMissionFromProject } from '../../src/mission/planFromProject.js'
import { normalizeProject } from '../../src/mission/project.js'
import { layoutToSave } from '../../src/mission/splitChoices.js'

/**
 * @param {any} p o ficheiro, no formato de agora
 * @param {string} [mode] a divisão em que as escolhas se fizeram, se não é a do ficheiro
 */
export function comDisposicao(p, mode = p.split.mode) {
  const { disabledTiles = [], blockBase = {}, ...sem } = p
  const m = planMissionFromProject(
    normalizeProject({ ...sem, split: { ...p.split, mode }, terrainFollow: undefined }),
  )
  const tiles = m.mosaic?.cells?.map((c) => c.ring) ?? null
  const layout = (id0) =>
    tiles
      ? {
          key: blockLayoutKey({ tiles }),
          ring: m.ring,
          cells: tiles.map((ring, i) => ({ id: i + id0, ring })),
        }
      : { key: blockLayoutKey({ blocks: m.blocks }), ring: m.ring, cells: blockCells(m.blocks) }
  return JSON.parse(
    JSON.stringify({
      ...p,
      disabledTilesLayout: disabledTiles.length
        ? layoutToSave(layout(0), disabledTiles)
        : undefined,
      blockBaseLayout: layoutToSave(layout(1), Object.keys(blockBase)),
    }),
  )
}
