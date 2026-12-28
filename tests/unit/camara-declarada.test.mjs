/**
 * O magnetómetro voa-se com uma câmara declarada no lugar dele, porque a DJI não
 * o lista. O relatório e a ficha de campo dizem qual, e o que está por verificar.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { BaseSheetPage } from '../../src/components/BaseFieldSheets.jsx'
import IdentCard from '../../src/components/report/IdentCard.jsx'
import { AIRCRAFT, PAYLOADS, declaredStandIn } from '../../src/data/drones.js'
import { translate } from '../../src/i18n.jsx'
import { missionWpml } from '../../src/mission/missionWpml.js'

const pt = (k, v) => translate('pt', k, v)
const texto = (el) =>
  renderToStaticMarkup(el)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
const POR_VERIFICAR =
  /declara a câmara Zenmuse H30 \(82\/0\) no lugar do magnetómetro\. A rota só abre se o Pilot 2 a aceitar sem essa câmara montada, o que está por verificar/

describe('a câmara declarada no lugar do magnetómetro', () => {
  test('é a que o ficheiro leva; as câmaras declaram-se a si próprias', () => {
    for (const id of ['M400', 'M300RTK']) {
      const d = declaredStandIn(AIRCRAFT[id], PAYLOADS.R3)
      const w = missionWpml(AIRCRAFT[id], PAYLOADS.R3)
      expect(d.enums).toBe(`${w.payloadEnumValue}/${w.payloadSubEnumValue}`)
      expect(d.flown).toBe(id === 'M300RTK')
    }
    for (const p of ['P1', 'L3']) expect(declaredStandIn(AIRCRAFT.M400, PAYLOADS[p])).toBeNull()
  })

  test('o relatório e a ficha dizem-no; com uma câmara não há nada a dizer', () => {
    const ident = (declared) =>
      texto(createElement(IdentCard, { L: (x) => x.pt ?? x, t: pt, sensor: null, declared }))
    const ficha = (declared) =>
      texto(
        createElement(BaseSheetPage, {
          sheet: {
            base: { id: 'a', label: 'A', point: [-8, 39] },
            flights: [],
            params: { altitudeM: 50, speedMS: 8, frontPct: 80, sidePct: 70, declared },
          },
        }),
      )
    const m400 = declaredStandIn(AIRCRAFT.M400, PAYLOADS.R3)
    const m300 = declaredStandIn(AIRCRAFT.M300RTK, PAYLOADS.R3)
    for (const f of [ident, ficha]) {
      expect(f(m400)).toMatch(POR_VERIFICAR)
      expect(f(m300)).toMatch(/Zenmuse H20 \(42\/0\).*já voou/)
      expect(f(null)).not.toMatch(/no lugar do magnetómetro/)
    }
  })

  test('e o preflight também', () => {
    expect(
      pt('preflight.standin-unflown', { standIn: 'Zenmuse H30', payload: 'R3', aircraft: 'M400' }),
    ).toMatch(/só abre se o Pilot 2 a aceitar sem essa câmara montada/)
  })
})
