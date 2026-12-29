/**
 * Quem decide a versão do WPML (src/mission/wpmlChoice.js): por escolher segue a
 * aeronave, também ao abrir um projecto, e diz-se; escolhida, fica; num projecto
 * anterior à marca, com outra versão, não se mexe. Pelos hooks verdadeiros, com a
 * página recarregada e com um modelo de missão.
 */
import { readFileSync } from 'node:fs'
import Ajv2020 from 'ajv/dist/2020.js'
import { afterEach, describe, expect, test } from 'vitest'
import {
  PROJECT_STORAGE_KEY,
  normalizeProject,
  projectFingerprint,
  serializeProject,
} from '../../src/mission/project.js'
import { NEW_WPML, followWpml, openWpml, pickWpml } from '../../src/mission/wpmlChoice.js'
import { abrirSessao } from '../lib/sessao.mjs'

const M3E = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }
const M400 = { aircraftId: 'M400', payloadId: 'P1' }
const SEGUE = { chosen: false, from: null }

describe('a escolha', () => {
  test('por escolher, segue a aeronave; de volta à primeira, não há mudança a dizer', () => {
    const no400 = followWpml(NEW_WPML, 'M400')
    expect(no400).toEqual({ version: '1.0.6', chosen: false, from: '1.0.2' })
    expect(followWpml(no400, 'M400')).toBe(no400)
    expect(followWpml(no400, 'M3E')).toEqual(NEW_WPML)
  })

  test('escolhida, fica com qualquer aeronave; escolher a da aeronave volta a segui-la', () => {
    const minha = pickWpml('1.0.2', 'M400')
    expect(minha).toEqual({ version: '1.0.2', chosen: true, from: null })
    expect(followWpml(followWpml(minha, 'M3E'), 'M400')).toEqual(minha)
    expect(pickWpml('1.0.6', 'M400')).toEqual({ version: '1.0.6', ...SEGUE })
  })

  test('ao abrir: a marca decide; sem ela, uma versão diferente fica por decidir', () => {
    expect(openWpml('1.0.2', false, 'M400')).toEqual({
      version: '1.0.6',
      chosen: false,
      from: '1.0.2',
    })
    expect(openWpml('1.0.2', true, 'M400')).toEqual({ version: '1.0.2', chosen: true, from: null })
    const antiga = openWpml('1.0.2', undefined, 'M400')
    expect(antiga).toEqual({ version: '1.0.2', chosen: null, from: null })
    expect(followWpml(antiga, 'M400')).toBe(antiga)
    expect(followWpml(antiga, 'M3E').chosen).toBe(false)
    expect(openWpml('1.0.6', undefined, 'M400')).toEqual({ version: '1.0.6', ...SEGUE })
    expect(openWpml(undefined, undefined, 'M400')).toEqual({ version: '1.0.6', ...SEGUE })
  })
})

describe('a marca no projecto', () => {
  test('grava-se e lê-se; ausente continua ausente, e um valor estranho sai com aviso', () => {
    for (const v of [true, false]) {
      const json = JSON.parse(JSON.stringify(serializeProject({ wpmlChosen: v })))
      expect(json.wpmlChosen).toBe(v)
      expect(normalizeProject(json).wpmlChosen).toBe(v)
    }
    for (const v of [null, undefined])
      expect(JSON.stringify(serializeProject({ wpmlChosen: v }))).not.toContain('wpmlChosen')
    const mau = normalizeProject({ version: 3, wpmlChosen: 'sim' })
    expect(mau.wpmlChosen).toBeUndefined()
    expect(mau.migration.corrected.map((c) => c.field)).toEqual(['wpmlChosen'])
  })

  test('não é trabalho por guardar: um projecto anterior não passa a «por guardar»', () => {
    expect(projectFingerprint({ wpmlChosen: false })).toBe(projectFingerprint({}))
  })

  test('o esquema publicado conhece-a', () => {
    const url = new URL('../../public/schema/project-v3.schema.json', import.meta.url)
    const validate = new Ajv2020({ allErrors: true, strict: true }).compile(
      JSON.parse(readFileSync(url, 'utf8')),
    )
    expect(validate({ version: 3, wpmlChosen: true })).toBe(true)
    expect(validate({ version: 3, wpmlChosen: 'sim' })).toBe(false)
  })
})

describe('na aplicação', () => {
  let s
  afterEach(() => s.fechar())
  const estado = () => s.hw.wpmlChoice
  const recarregar = async () => {
    const stored = { [PROJECT_STORAGE_KEY]: JSON.stringify(s.gravado()) }
    await s.fechar()
    s = await abrirSessao({ stored })
  }

  test('mudar de aeronave ajusta-a; recarregada a página, segue sem nada a dizer', async () => {
    s = await abrirSessao()
    await s.act(() => s.hw.setDrone(M400))
    expect(estado()).toEqual({ version: '1.0.6', chosen: false, from: '1.0.2' })
    await recarregar()
    expect(s.hw.drone).toMatchObject(M400)
    expect(estado()).toEqual({ version: '1.0.6', ...SEGUE })
    await s.act(() => s.hw.setDrone(M3E))
    expect(s.hw.wpmlVersion).toBe('1.0.2')
  })

  test('reposta pelo piloto, é escolha dele, também recarregada e noutra aeronave', async () => {
    s = await abrirSessao()
    await s.act(() => s.hw.setDrone(M400))
    await s.act(() => s.hw.setWpmlVersion(estado().from))
    const minha = { version: '1.0.2', chosen: true, from: null }
    expect(estado()).toEqual(minha)
    await recarregar()
    expect(estado()).toEqual(minha)
    await s.act(() => s.hw.setDrone(M3E))
    await s.act(() => s.hw.setDrone(M400))
    expect(estado()).toEqual(minha)
  })

  test('abrir um projecto: por escolher ajusta-se; sem a marca fica como estava', async () => {
    s = await abrirSessao()
    const projecto = { version: 3, drone: M400, wpmlVersion: '1.0.2' }
    await s.abrir({ ...projecto, wpmlChosen: false })
    expect(estado()).toEqual({ version: '1.0.6', chosen: false, from: '1.0.2' })
    expect(s.gravado()).toMatchObject({ wpmlVersion: '1.0.6', wpmlChosen: false })
    await s.abrir(projecto)
    expect(estado()).toEqual({ version: '1.0.2', chosen: null, from: null })
    // e a dúvida não se grava como decisão
    expect(s.gravado().wpmlChosen).toBeUndefined()
    await recarregar()
    expect(estado().chosen).toBeNull()
    await s.act(() => s.hw.setWpmlVersion('1.0.6'))
    expect(estado()).toEqual({ version: '1.0.6', ...SEGUE })
  })
})
