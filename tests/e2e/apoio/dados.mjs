/** Os ficheiros que os cenários importam (áreas e MDT), feitos uma vez por corrida. */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeFixtures } from '../fixtures.mjs'

export const fx = await makeFixtures(mkdtempSync(join(tmpdir(), 'dmp-e2e-')))
