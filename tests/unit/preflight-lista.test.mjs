/**
 * O preflight como se lê (src/components/PreflightBar.jsx) e o que por ele se muda
 * (src/hooks/usePreflightChanges.js, pelos hooks verdadeiros): conta assuntos, e não
 * linhas, na pastilha, no topo da lista e no cartão 7; a tabela de um grupo vem fechada,
 * com o pior caso na frase; a falta de um DSM é uma sugestão; e «Usar N m» serve o
 * objectivo, diz os voos do plano novo e desfaz-se.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, test } from 'vitest'
import { PreflightStatus, preflightState } from '../../src/components/ModePanel.jsx'
import { PreflightGroup, PreflightList, PreflightPill } from '../../src/components/PreflightBar.jsx'
import { usePreflightActions } from '../../src/hooks/usePreflightActions.js'
import { usePreflightChanges } from '../../src/hooks/usePreflightChanges.js'
import { useGuardedSettings } from '../../src/hooks/useGuardedSettings.js'
import { translate } from '../../src/i18n.jsx'
import { magAssessment, magMaxSpacingM } from '../../src/mission/magnetometer.js'
import { preflightCounts } from '../../src/mission/preflight.js'
import { groupPreflight } from '../../src/mission/preflightGroups.js'
import { campanha } from '../lib/medir-voos-fixos.mjs'
import { abrirSessao } from '../lib/sessao.mjs'

const pt = (k, v) => translate('pt', k, v)
const html = (type, props) => renderToStaticMarkup(createElement(type, props))
const limpo = (h) =>
  h
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const it = (level, code, params = {}) => ({ level, code, params })
const vlos = (flight, m) =>
  it('warn', 'block-vlos', { flight, id: 1, m, base: 'A', vlos: 1000, zone: 30 })
const NOVE = Array.from({ length: 9 }, (_, i) => vlos(`A-${i + 1}`, 1100 + i * 78))
const LARGO = it('warn', 'mag-reid-over', { s: 50, h: 20, r: 2.5, max: 40 })
const RTH = it('info', 'open-category-rth', { rth: 140, cap: 120 })
const DSM = it('info', 'mag-coarse-terrain', { h: 20, min: 60 })
const lista = (items, mais = {}) =>
  html(PreflightList, { items, onClose: () => {}, actionFor: () => [], ...mais })
const veredicto = (items) =>
  limpo(/data-testid="preflight-verdict".*?<\/p>/s.exec(lista(items))[0].replace(/^[^>]*>/, ''))

describe('a conta', () => {
  test('nove voos fora da distância VLOS são um aviso, em todo o lado', () => {
    const items = [...NOVE, LARGO, RTH]
    expect(preflightCounts(items)).toEqual({ block: 0, warn: 2, info: 1 })
    expect(groupPreflight(items).map((s) => s.count)).toEqual([0, 2, 1])
    expect(limpo(html(PreflightPill, { items, open: false, onToggle: () => {} }))).toMatch(
      /2 avisos$/,
    )
    expect(veredicto(items)).toBe('Pode exportar · 2 avisos')
    expect(limpo(html(PreflightStatus, { state: preflightState(items) }))).toBe(
      '2 2 avisos no preflight',
    )
  })

  test('com bloqueios, estes primeiro; sem nada, o estado verde', () => {
    const b = it('block', 'terrain-missing')
    expect(veredicto([b])).toBe('Não pode exportar · 1 bloqueio')
    expect(veredicto([LARGO, b])).toBe('Não pode exportar · 1 bloqueio, 1 aviso')
    const l = lista([LARGO, b])
    expect(l.indexOf('data-code="terrain-missing"')).toBeLessThan(
      l.indexOf('data-code="mag-reid-over"'),
    )
    expect(veredicto([RTH])).toBe('Pode exportar · sem avisos')
    expect(lista([RTH])).toMatch(/preflight-verdict"[^>]*emerald/)
  })
})

describe('a lista', () => {
  test('o grupo diz o pior caso, e a tabela abre com «Ver voos»', () => {
    const l = lista(NOVE)
    expect(limpo(l)).toContain(
      '9 voos excedem a distância VLOS O voo A-9 chega a 1724 m da base A.',
    )
    expect(l).toMatch(/data-testid="preflight-rows"[^>]*aria-expanded="false"/)
    expect(l).toMatch(/hidden=""[^>]*><div[^>]*><table/)
    // no relatório, em papel, a tabela está à vista e não há botões
    const papel = html(PreflightGroup, { group: groupPreflight(NOVE)[1].entries[0], open: true })
    expect(papel).toContain('<table')
    expect(papel).not.toMatch(/hidden=""|<button/)
  })

  test('a falta de um DSM é uma sugestão à vista, fora das notas e dos avisos', () => {
    const l = lista([DSM, RTH], {
      actionFor: (i) => (i.code === DSM.code ? [{ label: 'Carregar DSM', onClick() {} }] : []),
    })
    expect(limpo(l)).toContain('Carregar DSM')
    expect(l.indexOf(`data-code="${DSM.code}"`)).toBeLessThan(l.indexOf('preflight-notes"'))
    expect(limpo(l)).toContain('Notas (1) · RTH a 140 m, acima do limite de 120 m')
    expect(limpo(lista([it('info', 'heights-relative')]))).toMatch(/Notas \(1\) As alturas/)
  })
})

describe('o espaçamento que o objectivo pede', () => {
  test('nunca deixa outro aviso do mesmo género', () => {
    for (const [objective, k] of [
      ['map', 'map'],
      ['derivatives', 'derivatives'],
      ['modelling', 'modelling'],
      [undefined, 'map'],
    ])
      for (const altitudeM of [12, 20, 33.3, 47.7, 100, 119.9]) {
        const spacingM = magMaxSpacingM({ objective, altitudeM })
        expect(magAssessment({ altitudeM, spacingM })[k], `${objective} ${altitudeM}`).toBe(true)
      }
    expect(magMaxSpacingM({ objective: 'map', altitudeM: 20 })).toBe(40)
    // abaixo do menor espaçamento que se voa, nada a propor
    expect(magMaxSpacingM({ objective: 'modelling', altitudeM: 8 })).toBeNull()
    expect(magMaxSpacingM({ objective: 'map', altitudeM: NaN })).toBeNull()
  })

  let s
  afterEach(() => s?.fechar())
  const abrir = async (params) => {
    s = await abrirSessao({
      useExtra: (app) => {
        const painel = useGuardedSettings({ ...app, missionName: 'sessao', setMissionName() {} })
        const base = { t: pt, missionMode: 'area', hw: app.hw }
        const { changes, spacing } = usePreflightChanges({
          ...base,
          areaParams: app.areaParams,
          setParam: painel.areaParams.setParam,
          area: app.area,
          projectEpoch: 0,
        })
        const actionFor = usePreflightActions({
          ...base,
          terrainState: app.terrainState,
          geom: app.geom,
          lidar: {},
          slack: () => null,
          spacing,
          proposal: { ready: false },
          openPlace() {},
        })
        return { changes, actionFor }
      },
    })
    const p = campanha({ missionName: 'sessao', split: { mode: 'battery', mosaic: 4 }, params })
    await s.abrir({ version: 3, ...p })
  }
  const frase = () => s.extra.changes.find((c) => c.key === 'spacing')

  test('«Usar N m», a frase com os voos do plano novo, e «Desfazer»', async () => {
    await abrir({ altitude: 40, manualSpacing: 100, magObjective: 'derivatives' })
    const antes = s.area.blocks.length
    // o aviso é o do mapa, mas o objectivo são as derivadas: 1 × a altura
    const [usar, altura] = s.extra.actionFor(it('warn', 'mag-reid-over'))
    expect([usar.label, altura.label]).toEqual(['Usar 40 m', 'Alterar altura'])
    expect(frase()).toBeUndefined()
    await s.act(() => usar.onClick())
    expect(s.params.manualSpacing).toBe(40)
    const depois = s.area.blocks.length
    expect(depois).toBeGreaterThan(antes)
    expect(frase().text).toBe(
      `Espaçamento alterado para 40 m. A missão passa de ${antes} para ${depois} voos.`,
    )
    // já não há nada a propor
    expect(s.extra.actionFor(it('warn', 'mag-reid-over'))[0].label).not.toMatch(/^Usar/)
    await s.act(() => frase().action.onClick())
    expect(s.params.manualSpacing).toBe(100)
    expect(s.area.blocks).toHaveLength(antes)
    expect(frase()).toBeUndefined()
  })

  test('com voos feitos que se perdem, pergunta antes, e só com «Continuar» muda', async () => {
    await abrir({ altitude: 40, manualSpacing: 100 })
    for (const f of s.dia.log.plan.slice(0, 2)) await s.act(() => s.dia.mark(f.label))
    const usar = () => s.act(() => s.extra.actionFor(it('warn', 'mag-reid-over'))[0].onClick())
    await usar()
    expect(s.flown.question).toBeTruthy()
    await s.act(() => s.flown.answer(false))
    expect(s.params.manualSpacing).toBe(100)
    expect(frase()).toBeUndefined()
    await usar()
    await s.act(() => s.flown.answer(true))
    expect(s.params.manualSpacing).toBe(80)
    expect(frase().text).toMatch(new RegExp(`80 m\\..*\\b${s.area.blocks.length}\\b`))
  })

  test('mudado o espaçamento por outro lado, a frase sai', async () => {
    await abrir({ altitude: 40, manualSpacing: 100 })
    await s.act(() => s.extra.actionFor(it('warn', 'mag-reid-over'))[0].onClick())
    expect(frase().text).toMatch(/^Espaçamento alterado para 80 m\./)
    await s.act(() => s.setParams((p) => ({ ...p, manualSpacing: 60 })))
    expect(frase()).toBeUndefined()
  })
})
