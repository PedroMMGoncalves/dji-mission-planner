/**
 * De quem é uma tecla (src/hooks/keyLayers.js): da camada aberta mais acima. O que cada
 * ouvinte faz com a resposta vê-se no browser (teclas-por-camada, nos E2E).
 */
import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, describe, expect, test } from 'vitest'
import { layerOpen, mapOwnsKey, pageOpen, pageOwnsKey } from '../../src/hooks/keyLayers.js'

/** Um documento com estas camadas abertas. */
const comCamadas = (...abertas) => {
  globalThis.document = /** @type {any} */ ({
    querySelector: (selector) =>
      abertas.some((a) => selector.split(', ').includes(a)) ? {} : null,
  })
}
const JANELA = '[aria-modal="true"]'
const CHECKLIST = '.chk-root'
const GAVETA = '[role="dialog"][aria-modal="false"]:not([hidden])'
const MENU = '[role="menu"]'
const PREFLIGHT = '[role="dialog"]:not([aria-modal])'

/** Uma tecla num elemento que está dentro destes. */
const tecla = (dentro = [], defaultPrevented = false) =>
  /** @type {any} */ ({
    defaultPrevented,
    target: { closest: (s) => (dentro.some((d) => s.split(', ').includes(d)) ? {} : null) },
  })

afterEach(() => {
  delete globalThis.document
})

describe('de quem é uma tecla', () => {
  test('sem nada aberto é do mapa, também na janela do browser', () => {
    comCamadas()
    expect(mapOwnsKey(tecla())).toBe(true)
    expect(mapOwnsKey(/** @type {any} */ ({ target: {} }))).toBe(true)
  })

  test('a que uma camada já usou não é do mapa: ao fechar-se, já lá não está para o dizer', () => {
    comCamadas()
    expect(mapOwnsKey(tecla([], true))).toBe(false)
  })

  test('no espaço aéreo, as teclas são dele, a não ser com uma janela ou um menu por cima', () => {
    comCamadas('.air-page')
    expect([mapOwnsKey(tecla()), pageOwnsKey(tecla()), pageOwnsKey(tecla([], true))]).toEqual([
      false,
      true,
      false,
    ])
    for (const camada of [JANELA, PREFLIGHT, MENU]) {
      comCamadas('.air-page', camada)
      expect(pageOwnsKey(tecla()), camada).toBe(false)
    }
  })

  test.each([JANELA, CHECKLIST])('por trás de %s não é do mapa, nem o Ctrl+Z', (camada) => {
    comCamadas(camada)
    expect(pageOpen()).toBe(true)
    expect(mapOwnsKey(tecla())).toBe(false)
    expect(mapOwnsKey(tecla(), { beside: true, field: true })).toBe(false)
  })

  test('com uma gaveta aberta só o Ctrl+Z das edições', () => {
    comCamadas(GAVETA)
    expect([pageOpen(), layerOpen()]).toEqual([false, true])
    expect(mapOwnsKey(tecla())).toBe(false)
    expect(mapOwnsKey(tecla(), { beside: true })).toBe(true)
  })

  test.each([MENU, PREFLIGHT])('com %s aberto, só com o foco no mapa', (camada) => {
    comCamadas(camada)
    expect(mapOwnsKey(tecla())).toBe(false)
    expect(mapOwnsKey(tecla(['.leaflet-container']))).toBe(true)
    // o Ctrl+Z desfaz o que um botão do preflight mudou
    expect(mapOwnsKey(tecla(), { beside: true })).toBe(true)
  })

  test('num campo escreve-se', () => {
    comCamadas()
    expect(mapOwnsKey(tecla(['input']))).toBe(false)
    expect(mapOwnsKey(tecla(['input']), { field: true })).toBe(true)
  })
})

test('nenhum outro ouvinte de teclas na janela ou no documento', () => {
  // um ouvinte novo tem de perguntar de quem é a tecla: junta-se aqui depois de o fazer
  const ouvintes = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.jsx?$/.test(f))
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) =>
      /(window|document)\s*\.addEventListener\(\s*'key(down|up|press)'/.test(
        readFileSync(`src/${f}`, 'utf8'),
      ),
    )
    .sort()
  const daCamada = [
    'components/Cards.jsx',
    'components/PreflightBar.jsx',
    'components/checklist/FichaVista.jsx',
    'components/ui/AskDialog.jsx',
    'components/ui/Window.jsx',
  ]
  // a tecla larga-se onde o rato já a tem presa
  const doArrasto = ['components/map/drawSnap.js']
  const doMapa = ouvintes.filter((f) => ![...daCamada, ...doArrasto].includes(f))
  for (const f of doMapa) expect(readFileSync(`src/${f}`, 'utf8'), f).toContain('keyLayers.js')
  expect(ouvintes.length - doMapa.length).toBe(daCamada.length + doArrasto.length)
})
