/**
 * Os botões do preflight (#160, src/mission/preflightActions.js): cada código
 * tem uma acção ou uma razão registada para não ter, os sítios existem nos
 * painéis, e o que muda um parâmetro só se oferece quando se pode fazer.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import DICT from '../../src/i18n.jsx'
import preflightDict from '../../src/i18n/dict.preflight.js'
import {
  PLACES,
  PREFLIGHT_ACTIONS,
  preflightAction,
  preflightActionsFor,
  resolvePlace,
} from '../../src/mission/preflightActions.js'

const read = (p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')
// o painel da área e os cartões e gavetas que saíram dele para ficheiros próprios
const readAreaPanel = () => {
  const dir = new URL('../../src/components/panel/', import.meta.url)
  const parts = readdirSync(dir)
    .filter((f) => f.endsWith('.jsx'))
    .sort()
    .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  return [read('components/ControlPanel.jsx'), ...parts].join('\n')
}
const MODES = ['area', 'corridor', 'circular', 'face', 'orbit']

// as mensagens dos itens são `preflight.<código>`; estas são da janela
const UI = ['title', 'ok', 'summary', 'close']
const CODES = Object.keys(preflightDict)
  .map((k) => /^preflight\.([a-z0-9-]+)$/.exec(k)?.[1])
  .filter((c) => c && !UI.includes(c))

describe('tabela de acções do preflight', () => {
  test('cada código com mensagem tem uma acção ou uma razão, e só uma das duas', () => {
    expect(CODES.length).toBeGreaterThan(90)
    expect(CODES.filter((c) => !PREFLIGHT_ACTIONS[c])).toEqual([])
    const mal = Object.entries(PREFLIGHT_ACTIONS)
      .filter(([, r]) => Boolean(r.do) === Boolean(r.reason))
      .map(([c]) => c)
    expect(mal).toEqual([])
  })

  test('cada código escrito em preflight.js está na tabela, e não há entradas de códigos que já não existem', () => {
    const src = read('mission/preflight.js')
    const inline = [...src.matchAll(/item\(\s*'(?:block|warn|info)',\s*'([a-z0-9-]+)'/g)]
    expect(inline.length).toBeGreaterThan(50)
    expect([...new Set(inline.map((m) => m[1]))].filter((c) => !PREFLIGHT_ACTIONS[c])).toEqual([])
    expect(Object.keys(PREFLIGHT_ACTIONS).filter((c) => !CODES.includes(c))).toEqual([])
  })

  test('nenhum bloqueio fica sem botão, a não ser a descarga em curso', () => {
    const src = read('mission/preflight.js')
    const blocks = [...src.matchAll(/item\(\s*'block',\s*'([a-z0-9-]+)'/g)].map((m) => m[1])
    expect([...new Set(blocks)].filter((c) => !PREFLIGHT_ACTIONS[c].do)).toEqual([
      'terrain-loading',
    ])
  })

  test('os sítios existem: o cartão no painel do separador e o nome no dicionário', () => {
    const source = {
      area: readAreaPanel(),
      corridor: read('components/CorridorPanel.jsx'),
      circular: read('components/CircularPanel.jsx'),
      face: read('components/FacePanel.jsx'),
      orbit: read('components/OrbitPanel.jsx'),
    }
    for (const [name, byMode] of Object.entries(PLACES)) {
      expect(byMode.area, name).toBeTruthy()
      for (const [mode, p] of Object.entries(byMode)) {
        expect(DICT[p.title], `${name}/${mode}: ${p.title}`).toBeTruthy()
        const has =
          mode === 'area'
            ? source.area.includes(`testId="card-${p.card}"`)
            : source[mode].includes(`section('${p.card}')`)
        expect(has, `${name}/${mode}: ${p.card}`).toBe(true)
        if (p.drawer) expect(source.area).toContain(`<Drawer id="${p.card}"`)
        if (p.group) expect(source.area).toContain(`part="${p.group}"`)
        if (p.box?.startsWith('voo-')) expect(source.area).toContain(`box('${p.box}')`)
      }
    }
  })

  test('todas as acções se resolvem em todos os separadores', () => {
    for (const [code, rule] of Object.entries(PREFLIGHT_ACTIONS))
      for (const missionMode of MODES) {
        const a = preflightAction({ code }, { missionMode })
        if (!rule.do) expect(a, code).toBeNull()
        else if (a.do === 'open') expect(a.place.card, code).toBeTruthy()
        else expect(a.do, code).toBe(rule.do)
      }
    expect(preflightAction({ code: 'nao-existe' }, { missionMode: 'area' })).toBeNull()
  })
})

describe('preflightAction', () => {
  const act = (code, c = {}, params) =>
    preflightAction({ code, params }, { missionMode: 'area', ...c })

  test('os passos no mapa: o ponto de calibração e a base', () => {
    expect(act('mag-cal-unplaced')).toEqual({ do: 'pick-calibration' })
    expect(act('mag-cal-far')).toEqual({ do: 'pick-calibration' })
    expect(act('no-base')).toEqual({ do: 'mark-base' })
  })

  test('ligar «Seguir o terreno» só com relevo que cubra a área; senão abre os parâmetros de voo', () => {
    expect(act('mag-needs-terrain-follow', { canFollowTerrain: true })).toEqual({
      do: 'follow-terrain',
    })
    expect(act('mag-needs-terrain-follow').place).toMatchObject({ card: 'voo', mode: 'area' })
  })

  test('magnetómetro: o botão abre o grupo do cartão 3 onde está o campo', () => {
    const place = (code) => act(code).place
    expect(place('mag-source-lost')).toMatchObject({ card: 'voo', box: 'voo-calcular' })
    expect(place('mag-lines-oblique')).toMatchObject({ card: 'voo', box: 'voo-orientacao' })
    expect(place('mag-crossing-height')).toMatchObject({ drawer: true, group: 'extremos' })
    expect(place('mag-no-control')).toMatchObject({ drawer: true, group: 'desenho' })
    // a altura e o espaçamento estão à vista
    expect(place('mag-reid-over').box).toBeUndefined()
  })

  test('câmara: o botão abre o grupo da gaveta onde está o campo', () => {
    expect(act('photo-pass-unverified').place).toMatchObject({ drawer: true, group: 'disparo' })
    expect(act('gimbal-range').place).toMatchObject({ drawer: true, group: 'passagens' })
  })

  test('dividir por «Bateria» não se oferece numa área em células importadas', () => {
    expect(act('mag-cal-cells', { canSplitBattery: true })).toEqual({ do: 'mark-base' })
  })

  test('a bateria de um bloco: a folga por voo, se resolve; senão o sítio (#174)', () => {
    expect(act('battery-block', { canBlockSlack: true })).toEqual({ do: 'block-slack' })
    expect(act('battery-block').place.card).toBe('divisao')
    expect(act('battery-block-base', { canBlockSlack: true })).toEqual({ do: 'block-slack' })
    expect(act('battery-block-base').do).toBe('open')
  })

  test('a cobertura do LiDAR tem dois botões, e só os que agora se podem fazer (#175)', () => {
    const all = (code, c = {}) =>
      preflightActionsFor({ code }, { missionMode: 'area', ...c }).map((a) => a.do)
    const both = { canFollowTerrain: true, canTightenLines: true, canCoverEdge: true }
    expect(all('lidar-gap', both)).toEqual(['follow-terrain', 'tighten-lines'])
    expect(all('lidar-overlap-low', both)).toEqual(['follow-terrain', 'tighten-lines'])
    for (const code of ['lidar-gap-edge', 'lidar-gap-edge-no-line', 'lidar-edge-low'])
      expect(all(code, both)).toEqual(['cover-edge', 'follow-terrain'])
    expect(all('lidar-edge-low', {})).toEqual(['open'])
    expect(all('lidar-gap', { canTightenLines: true })).toEqual(['tighten-lines'])
    expect(all('lidar-gap', { canFollowTerrain: true })).toEqual(['follow-terrain'])
    // nenhum resolve: leva aos parâmetros de voo
    expect(act('lidar-gap').place).toMatchObject({ card: 'voo', mode: 'area' })
    // e os outros itens continuam com um, ou nenhum
    expect(all('no-base')).toEqual(['mark-base'])
    expect(all('heights-relative')).toEqual([])
  })

  test('o espaçamento do magnetómetro: usar o do objectivo, ou mudar a altura', () => {
    for (const code of ['mag-reid-over', 'mag-objective-derivatives', 'mag-objective-modelling']) {
      const [usar, altura, ...mais] = preflightActionsFor(
        { code },
        { missionMode: 'area', canUseSpacing: true },
      )
      expect(usar, code).toEqual({ do: 'use-spacing' })
      expect(altura, code).toMatchObject({ do: 'open', place: { card: 'voo' }, link: true })
      expect(mais).toEqual([])
      // sem espaçamento que sirva, só o cartão
      expect(preflightActionsFor({ code }, { missionMode: 'area' }).map((a) => a.do)).toEqual([
        'open',
      ])
    }
  })

  test('voos fora da distância VLOS: propor bases onde se pode; senão o cartão delas', () => {
    expect(act('block-vlos', { canProposeBases: true })).toEqual({ do: 'propose-bases' })
    expect(act('block-vlos').place).toMatchObject({ card: 'bases', mode: 'area' })
    expect(act('block-vlos', { missionMode: 'corridor' }).place.card).toBe('corredor-voos')
  })

  test('«Carregar DSM» leva onde se importa', () => {
    expect(act('mag-coarse-terrain')).toMatchObject({ place: { card: 'area', drawer: true } })
    expect(act('mag-bare-terrain')).toMatchObject({ place: { card: 'area', drawer: true } })
    for (const c of ['mag-coarse-terrain', 'mag-bare-terrain'])
      expect(DICT[act(c).label].pt).toBe('Carregar DSM')
  })

  test('a versão do WPML é a que o item pede, se a aplicação a escreve', () => {
    expect(act('wpml-version-aircraft', {}, { v: '1.0.2', ref: '1.0.6' })).toEqual({
      do: 'set-wpml',
      version: '1.0.6',
    })
    expect(act('wpml-version-aircraft', {}, { v: '1.0.2', ref: '9.9.9' }).place).toMatchObject({
      card: 'bases',
      box: 'seguranca',
    })
  })

  test('plano com erro: no circular leva aos círculos, ou ao voo se for a câmara ou a altura', () => {
    const lugar = (missionMode, code) =>
      act('plan-error', { missionMode }, { error: 'x', code }).place.card
    expect(lugar('circular', 'too-many-circles')).toBe('circular-2')
    expect(lugar('circular', 'pitch-too-shallow')).toBe('circular-voo')
    expect(lugar('corridor', 'too-many-passes')).toBe('corredor-2')
    expect(lugar('face', 'standoff-corner')).toBe('fachada-2')
    expect(lugar('orbit', 'invalid-levels')).toBe('orbita-3')
    expect(lugar('area', 'too-many-lines')).toBe('voo')
    expect(lugar('area', 'invalid-ring')).toBe('area')
  })

  test('segurança: a caixa onde está a altura de regresso abre-se em todos os separadores', () => {
    for (const missionMode of MODES)
      expect(act('return-low', { missionMode }).place, missionMode).toMatchObject({
        box: 'seguranca',
        mode: missionMode,
      })
    // a escolha da descolagem está fora da caixa
    expect(act('takeoff-base-missing', { missionMode: 'face' }).place).toMatchObject({
      card: 'fachada-seguranca',
    })
    expect(act('takeoff-base-missing', { missionMode: 'face' }).place.box).toBeUndefined()
  })

  test('o sítio que o separador não tem é o da área', () => {
    expect(resolvePlace('flight', 'corridor')).toMatchObject({
      mode: 'corridor',
      card: 'corredor-2',
    })
    expect(resolvePlace('declares', 'face')).toMatchObject({
      mode: 'area',
      card: 'missao',
      drawer: true,
    })
  })
})
