/**
 * Um projecto com uma coordenada inválida no ponto de calibração abria com o ponto a 0° e dado
 * por marcado. O ponto sai, e o cartão 1 diz o que retirou.
 */
import { describe, expect, test } from 'vitest'
import { translate } from '../../src/i18n.jsx'
import { correctedField } from '../../src/components/panel/correctedField.js'
import { migrateProject } from '../../src/mission/projectMigration.js'
import { PROJECT_VERSION } from '../../src/mission/project.js'

const abre = (params) =>
  migrateProject({ version: PROJECT_VERSION, params: { magCalibration: true, ...params } })
const pt = (key, vars) => translate('pt', key, vars)

describe('o ponto de calibração de um ficheiro', () => {
  test('uma coordenada inválida, ou em falta, retira o ponto', () => {
    for (const ponto of [
      { magCalLon: 999, magCalLat: 38 },
      { magCalLon: -8, magCalLat: 'x' },
      { magCalLon: -8 },
      {},
    ]) {
      const { project, corrected } = abre({ magCalPlaced: true, ...ponto })
      expect(project.params.magCalPlaced, JSON.stringify(ponto)).toBe(false)
      expect(corrected.map((c) => c.field)).toEqual(['params.magCalPlaced'])
    }
  })
  test('o cartão diz que o ponto foi retirado', () => {
    const [c] = abre({ magCalPlaced: true, magCalLon: 999, magCalLat: 38 }).corrected
    const { name, change } = correctedField(c, pt)
    expect(`${name}: ${change}`).toBe('Ponto de calibração: [999,38] → retirado')
  })
  test('um ponto válido fica', () => {
    const { project, corrected } = abre({ magCalPlaced: true, magCalLon: -8, magCalLat: 38 })
    expect(project.params).toMatchObject({ magCalPlaced: true, magCalLon: -8, magCalLat: 38 })
    expect(corrected).toEqual([])
  })
})
