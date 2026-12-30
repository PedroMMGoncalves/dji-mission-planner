/** Nenhum troço do ficheiro passa dos 2000 m que a DJI aceita, e a rota é a mesma. */
import { describe, expect, test } from 'vitest'
import { buildTemplateKML, buildWaylinesWPML } from '../../src/utils/exporters.js'
import { withinLegLimit } from '../../src/utils/legLimit.js'
import { routeLengthM } from '../../src/utils/geo.js'

const KX = 111320 * Math.cos((39 * Math.PI) / 180)
const ll = (x, y, h) => [-8 + x / KX, 39 + y / 110950, ...(h == null ? [] : [h])]
const M300 = { droneEnumValue: 60, payloadEnumValue: 50, payloadSubEnumValue: 1 }
const base = (o) => ({ name: 'm', altitude: 80, speed: 8, wpml: M300, gimbalPitch: -90, ...o })
const troços = (w) => w.slice(1).map((p, i) => routeLengthM([w[i], p]))
const pontos = (xml) =>
  [...xml.matchAll(/<coordinates>([-\d.]+),([-\d.]+)<\/coordinates>/g)].map((m) => [+m[1], +m[2]])
const placemark = (xml, i) =>
  xml.split('<Placemark>').find((p) => p.includes(`<wpml:index>${i}</wpml:index>`))

describe('troços compridos', () => {
  test('até ao limite, os parâmetros são os mesmos', () => {
    const p = base({ waypoints: [ll(0, 0), ll(1940, 0), ll(1940, 50)] })
    expect(withinLegLimit(p)).toBe(p)
  })

  test('acima, entram pontos na recta, à altura do troço, e o percurso não muda', () => {
    const w = [ll(0, 0, 60), ll(4500, 0, 90), ll(4500, 50, 90)]
    const { waypoints } = withinLegLimit(base({ waypoints: w }))
    expect(waypoints).toHaveLength(5)
    expect(Math.max(...troços(waypoints))).toBeLessThan(2000)
    expect(routeLengthM(waypoints)).toBeCloseTo(routeLengthM(w), 0)
    expect(waypoints[1][2]).toBeCloseTo(70, 6)
    expect(waypoints[2][2]).toBeCloseTo(80, 6)
  })

  test('disparo, levantamento, marcas e rumos seguem os seus waypoints', () => {
    const q = withinLegLimit(
      base({
        waypoints: [ll(0, 0), ll(3000, 0), ll(3000, 50), ll(0, 50)],
        triggerRanges: [
          [0, 1],
          [2, 3],
        ],
        surveyRange: [0, 3],
        passThrough: [null, true],
        perWaypoint: [
          { heading: 350 },
          { heading: 10, actions: ['takePhoto'] },
          null,
          { hoverS: 2 },
        ],
      }),
    )
    expect(q.waypoints).toHaveLength(6)
    expect(q.triggerRanges).toEqual([
      [0, 2],
      [3, 5],
    ])
    expect(q.surveyRange).toEqual([0, 5])
    expect(q.perWaypoint[1]).toEqual({ heading: 0 })
    expect(q.perWaypoint[2].actions).toEqual(['takePhoto'])
    expect(q.perWaypoint[4]).toBeUndefined()
    expect(q.perWaypoint[5]).toEqual({ hoverS: 2 })
    expect([1, 2, 4].map((i) => q.passThrough[i])).toEqual([true, true, true])
    expect(q.passThrough[3]).toBeUndefined()
  })

  test('os dois ficheiros levam os mesmos pontos, e nos do meio não se pára', () => {
    const p = base({
      waypoints: [ll(0, 0), ll(3000, 0), ll(3000, 50), ll(0, 50)],
      photoIntervalM: 20,
      triggerMode: 'distance',
      triggerRanges: [
        [0, 1],
        [2, 3],
      ],
      durationS: 800,
    })
    const [molde, rota] = [buildTemplateKML(p), buildWaylinesWPML(p)]
    expect(pontos(rota)).toHaveLength(6)
    expect(pontos(molde)).toEqual(pontos(rota))
    expect(Math.max(...troços(pontos(rota)))).toBeLessThan(2000)
    for (const i of [1, 4])
      expect(placemark(rota, i)).toContain('toPointAndPassWithContinuityCurvature')
    for (const i of [2, 3]) expect(placemark(rota, i)).toContain('toPointAndStop')
    expect(rota).toContain('<wpml:duration>800</wpml:duration>')
    expect(placemark(rota, 3)).toMatch(
      /<wpml:actionGroupStartIndex>3<[\s\S]*<wpml:actionGroupEndIndex>5</,
    )
  })

  test('com o magnetómetro, os pontos do meio são curvas coordenadas como as outras', () => {
    const p = base({
      waypoints: [ll(0, 0), ll(3000, 0), ll(3000, 50), ll(0, 50)],
      sensorType: 'magnetometer',
      coordinatedTurnM: 20,
      coordinatedCornerM: 6.67,
    })
    const rota = buildWaylinesWPML(p)
    expect(placemark(rota, 1)).toContain('<wpml:waypointTurnMode>coordinateTurn<')
    expect(placemark(rota, 1)).toContain('<wpml:waypointTurnDampingDist>20<')
  })
})
