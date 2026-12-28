/**
 * Corre uma combinação: planeia, verifica e exporta. Uma função por modo; cada
 * uma devolve { achados, voos, kmz, validados }.
 */
import { PAYLOADS, withAcquisition } from '../../src/data/drones.js'
import { measuredBases } from '../../src/mission/baseLayout.js'
import { nearestBase } from '../../src/mission/bases.js'
import {
  corridorFlightRoutes,
  corridorFlightsForBases,
  planCorridorFlights,
} from '../../src/mission/corridorFlights.js'
import {
  circularExportParams,
  corridorExportParams,
  faceExportParams,
  inspectionExportParams,
  orbitExportParams,
} from '../../src/mission/exportParams.js'
import { shotPitches } from '../../src/mission/gimbal.js'
import { pacedCircular, pacedCorridor, pacedOrbit } from '../../src/mission/modePace.js'
import { preflightPlan } from '../../src/mission/preflight.js'
import { referenceElevation } from '../../src/mission/reference.js'
import { blockWorstTransitM } from '../../src/mission/takeoffZones.js'
import { applyCircularTerrain, circularBlocks } from '../../src/utils/circular.js'
import { generateCorridorPlan } from '../../src/utils/corridor.js'
import { blockExportParams } from '../../src/utils/exporters.js'
import { generateFacePlan } from '../../src/utils/faceMode.js'
import { computeFootprint, photoInterval, resolveSensor } from '../../src/utils/geo.js'
import { orbitLevelsToBlocks } from '../../src/utils/orbit.js'
import { erro, erroSe, recusada } from './achados.mjs'
import { aceitar } from './aceites.mjs'
import { EIXOS, FACHADAS, FORMAS, RELEVO, basesDe, elevationAt, lonLat } from './formas.mjs'
import { verificarKmz } from './kmz.mjs'
import {
  contextoDaArea,
  exportacaoDaArea,
  minutosUteis,
  planear,
  sensorProprio,
  wpmlDe,
} from './planear.mjs'
import { verificarArea } from './verificacoes-area.mjs'
import {
  criarVoo,
  estatisticasFinitas,
  folgaAoSolo,
  tempoPositivo,
  verificarVoo,
} from './verificacoes-voo.mjs'

const semPlano = (plan) => recusada(`plano:${plan?.error ?? 'null'}`)
// a interface só abre estes modos com uma câmara
const pedeCamara = () => recusada('painel:pede-camara')

function* estatisticasDoPlano({ stats }) {
  yield* estatisticasFinitas(stats)
  yield* tempoPositivo(stats?.flightTimeS)
}

/** Junta a exportação aos achados do plano. */
async function comKmz(achados, voos, params) {
  const ex = await verificarKmz(params)
  return { ...ex, achados: [...achados, ...ex.achados], voos }
}

async function area(c) {
  const r = planear(c)
  if (!r.planOk) return recusada(`plano:${r.planError ?? 'sem-plano'}`)
  const ctx = contextoDaArea(c, r)
  const achados = verificarArea(ctx)
  const { params, voosExportados } = exportacaoDaArea(ctx)
  if (voosExportados != null && voosExportados !== ctx.blocos.length) {
    achados.push(erro('exportacao-perde-voos', `${voosExportados}/${ctx.blocos.length}`))
  }
  return comKmz(achados, ctx.lista.length, params)
}

/**
 * A L3 e o magnetómetro só voam em área. Quem o diz é o preflight, com um
 * bloqueio; se deixar de o dizer, é um ERRO.
 */
function soNaArea(c) {
  const naoServe = { unsupportedMode: true }
  const codigos = ['mag-mode-unsupported', 'pointcloud-area-only']
  const avisos = preflightPlan({
    plan: {
      waypoints: [
        [0, 0],
        [1, 1],
      ],
      stats: { flightTimeS: 1 },
    },
    ...(c.p === 'R3' ? { magnetometer: naoServe } : { pointCloud: naoServe }),
  })
  const bloqueia = avisos.some((x) => x.level === 'block' && codigos.includes(x.code))
  return bloqueia ? recusada(`preflight:${c.p}-so-na-area`) : null
}

function corredor(c, { sensor, wpml, usavelS }) {
  const { along } = computeFootprint(sensor, c.alt)
  const intervalo = photoInterval(along, 80)
  const byPoint = c.photoMode === 'waypoint'
  const { speed, pace } = pacedCorridor({
    intervalM: intervalo,
    alongM: along,
    speed: 8,
    sensorType: sensor.type,
    byPoint,
    stops: byPoint && c.stops === 'all',
    payload: PAYLOADS[c.p],
  })
  const opcoes = {
    sensor,
    altitude: c.alt,
    bufferM: c.buf,
    sideOverlapPct: 70,
    photoIntervalM: intervalo ?? 0,
    minPhotoStepM: pace?.minStepM ?? 0,
    speed,
    photoMode: c.photoMode,
    simplifyM: 1,
    waypointStops: c.stops,
  }
  const eixo = EIXOS[c.axis].map(lonLat)
  const plan = generateCorridorPlan(eixo, opcoes)
  if (!plan || plan.error) return semPlano(plan)
  const achados = [...estatisticasDoPlano(plan)]
  let voos = [{ label: '1', plan }]
  if (c.split === 'battery') {
    const divisao = planCorridorFlights(eixo, opcoes, { usableS: usavelS })
    if (divisao.error) return recusada(`divisao:${divisao.error}`)
    voos = divisao.flights
  }
  const bases = basesDe('U', 1)
  const transitoS = (w) =>
    blockWorstTransitM(measuredBases([nearestBase(bases, w)], null, null)[0], w[0], w.at(-1)) /
    speed
  const contexto = {
    bases,
    elevationAt: c.tf ? elevationAt : null,
    zoneConfig: null,
    terrainFollow: { enabled: Boolean(c.tf), tolerance: 5 },
    terrainData: c.tf ? RELEVO : null,
    altitude: c.alt,
    speed,
    waypointStops: c.stops,
  }
  let { routes } = corridorFlightRoutes(voos, contexto)
  if (c.split === 'battery') {
    const timesS = routes.map((f) => f.route.stats.flightTimeS)
    const comBase = corridorFlightsForBases(eixo, voos, opcoes, {
      usableS: usavelS,
      transitOf: transitoS,
      timesS,
    })
    if (comBase !== voos) ({ routes } = corridorFlightRoutes((voos = comBase), contexto))
  }
  const params = routes.map((f) => {
    if (f.terrain?.error) achados.push(erro(`terreno:${f.terrain.error}`, f.label))
    const voo = criarVoo(f.route.waypoints, f.label, c.a, speed)
    achados.push(...verificarVoo(voo))
    // a divisão por bateria faz-se para isto: nenhum voo passa o tempo útil, com a ida e a volta
    const tempoS = f.route.stats.flightTimeS + transitoS(f.route.waypoints)
    if (c.split === 'battery' && tempoS > usavelS + 1) {
      achados.push(
        erro('bateria-excedida:corredor', `${f.label}: ${(tempoS / 60).toFixed(1)} min`, {
          deslocacao: transitoS(f.route.waypoints) / usavelS,
        }),
      )
    }
    if (c.tf && Number.isFinite(f.reference?.elev)) {
      achados.push(...folgaAoSolo(voo, f.reference.elev, c.alt))
    }
    return {
      ...corridorExportParams({
        missionName: 'm',
        plan: f.plan,
        photoMode: c.photoMode,
        altitude: c.alt,
        speed,
        wpml,
        photoIntervalM: intervalo,
        sensorType: sensor.type,
        waypointStops: c.stops,
        terrainResult: f.terrain,
      }),
      name: `m_corridor_${f.label}`,
    }
  })
  return comKmz(achados, voos.length, params)
}

function circular(c, { sensor, camara, wpml, usavelS }) {
  const forma = FORMAS[c.shape]
  const altitude = 60
  const pedido = {
    sensor: camara ? sensor : null,
    radiusM: c.r,
    overlapPct: c.ov,
    altitude,
    gimbalPitch: c.pitch,
    frontOverlapPct: 80,
    speed: 8,
    angleDeg: null,
    holes: (forma.holes ?? []).map((h) => h.map(lonLat)),
  }
  const { plan, speed } = pacedCircular(forma.ring.map(lonLat), pedido, {
    payload: PAYLOADS[c.p],
  })
  if (!plan || plan.error) return semPlano(plan)
  if (!camara) return pedeCamara()
  const achados = [...estatisticasDoPlano(plan)]
  let { waypoints } = plan
  if (c.tf) {
    const refElev = referenceElevation({ elevationAt, basePoint: null, waypoints }).elev
    const t = applyCircularTerrain(plan, { elevationAt, refElev, agl: altitude, speed })
    if (t?.error) achados.push(erro(`terreno:${t.error}`))
    else {
      waypoints = t.waypoints
      achados.push(...folgaAoSolo({ waypoints, rotulo: 'circular' }, refElev, altitude))
    }
  }
  const [zona] = measuredBases(basesDe(c.shape, 1))
  const blocos = circularBlocks(plan, waypoints, {
    usableS: usavelS,
    speed,
    basePoint: zona.point,
    zoneRadiusM: zona.radiusM,
  })
  // a divisão reparte a rota: nem perde nem repete waypoints
  if (blocos.reduce((n, b) => n + b.waypoints.length, 0) !== waypoints.length) {
    achados.push(erro('linhas-sem-voo', 'circular'))
  }
  for (const b of blocos) {
    const rotulo = `bloco ${b.id}`
    achados.push(...verificarVoo(criarVoo(b.waypoints, rotulo, c.a, speed)))
    // um círculo não se corta: só é ERRO se o voo levava mais do que um
    const tempoS = b.timeS + b.transitS
    if (tempoS > usavelS + 1) {
      const varios = b.circles.length > 1
      const classe = `bateria-excedida:circular:${varios ? 'varios' : 'um-circulo'}`
      achados.push(erroSe(varios, classe, `${rotulo}: ${(tempoS / 60).toFixed(1)} min`))
    }
  }
  const base = circularExportParams({
    missionName: 'm',
    plan,
    waypoints,
    terrainOk: Boolean(c.tf),
    altitude,
    speed,
    wpml,
    sensorType: sensor.type,
  })
  const params = blocos.map((b) => blockExportParams(base, b))
  return comKmz(achados, blocos.length, params)
}

function face(c, { sensor, wpml }) {
  const speed = 3
  const shots = c.cap === 'multi' ? shotPitches(null, wpml.gimbalPitchRange) : null
  const plan = generateFacePlan(FACHADAS[c.line].map(lonLat), {
    sensor,
    faceHeightM: c.h,
    standoffM: c.so,
    side: c.side,
    verticalOverlapPct: 70,
    horizontalOverlapPct: 70,
    gimbalPitch: c.pitch,
    speed,
    extendEnds: c.ext,
    hoverS: shots ? 2 : 0,
    shots,
  })
  if (!plan || plan.error) return semPlano(plan)
  const { across, along } = computeFootprint(sensor, c.so)
  const passoM = 0.3 * Math.min(across, along)
  const achados = [
    ...estatisticasDoPlano(plan),
    ...verificarVoo(criarVoo(plan.waypoints, 'face', c.a, speed, passoM)),
  ]
  // a fiada de baixo nunca vai ao chão
  if (plan.waypoints.some((w) => !(w[2] > 0))) achados.push(erro('altura-nao-positiva'))
  const params = faceExportParams({
    missionName: 'm',
    plan,
    speed,
    wpml,
    gimbalPitch: c.pitch,
    sensorType: sensor.type,
  })
  return comKmz(achados, 1, [params])
}

function orbita(c, { sensor, camara, wpml }) {
  const shots = c.cap === 'multi' ? shotPitches(null, wpml.gimbalPitchRange) : null
  const pedido = {
    sensor: camara ? sensor : null,
    radiusM: c.r,
    levels: { count: c.count, startM: c.start, stepM: c.step },
    horizontalOverlapPct: 80,
    poiHeightM: c.poi,
    clockwise: c.cw,
    speed: 3,
    capture: c.cap,
    shots,
    hoverS: shots ? 2 : 0,
  }
  const { plan, speed } = pacedOrbit(lonLat([0, 0]), pedido, { payload: PAYLOADS[c.p] })
  if (!plan || plan.error) return semPlano(plan)
  if (!camara) return pedeCamara()
  // em vídeo os pontos só desenham o círculo, e nenhum parâmetro os aproxima
  const passoM = c.cap === 'video' ? Infinity : 0.2 * computeFootprint(sensor, c.r).across
  const achados = [
    ...estatisticasDoPlano(plan),
    ...verificarVoo(criarVoo(plan.waypoints, 'orbita', c.a, speed, passoM)),
  ]
  const inteira = orbitExportParams({
    missionName: 'm',
    plan,
    speed,
    wpml,
    sensorType: sensor.type,
  })
  // a órbita inteira e um ficheiro por nível (o vídeo não se divide)
  const niveis = c.cap === 'video' ? [] : orbitLevelsToBlocks(plan)
  const params = [inteira, ...niveis.map((b) => blockExportParams(inteira, b))]
  return comKmz(achados, params.length, params)
}

function inspeccao(c, { sensor, camara, wpml }) {
  if (!camara) return pedeCamara()
  const n = { um: 1, tres: 3, dez: 10 }[c.v]
  const points = Array.from({ length: n }, (_, i) => ({
    point: lonLat([i * 40, (i % 3) * 25]),
    heightM: 30 + 5 * (i % 4),
    gimbalPitch: -30 + 10 * (i % 3),
    ...(c.head === 'fixo' ? { heading: (i * 77) % 360 } : {}),
    hoverS: c.hover,
    ...(i === 1 ? { photo: false } : {}),
  }))
  const speed = 5
  const params = inspectionExportParams({
    missionName: 'm',
    points,
    altitude: 30,
    speed,
    wpml,
    gimbalPitch: -30,
    sensorType: sensor.type,
  })
  const achados = [...verificarVoo(criarVoo(params.waypoints, 'inspeccao', c.a, speed))]
  return comKmz(achados, 1, [params])
}

const MODOS = { corredor, circular, face, orbita, inspeccao }

async function correrModo(c) {
  if (c.kind === 'area' || c.kind === 'mag') return area(c)
  const antes = []
  if (c.p === 'R3' || c.p === 'L3') {
    const recusa = soNaArea(c)
    if (recusa) return recusa
    antes.push(erro('preflight-nao-bloqueia-o-modo', c.p))
  }
  const sensor = resolveSensor(withAcquisition(PAYLOADS[c.p], null), sensorProprio(c.m))
  const res = await MODOS[c.kind](c, {
    sensor,
    camara: sensor.type === 'camera',
    wpml: wpmlDe(c),
    usavelS: minutosUteis(c.a) * 60,
  })
  return { ...res, achados: [...antes, ...res.achados] }
}

/** Corre uma combinação. Uma excepção do motor é um achado, não pára a matriz. */
export async function correr(c) {
  const t = performance.now()
  let r
  try {
    r = await correrModo(c)
  } catch (e) {
    const classe = `excepcao:${e?.code ?? e?.name}:${String(e?.message).slice(0, 60)}`
    r = { achados: [erro(classe, String(e?.stack).slice(0, 900))], voos: 0 }
  }
  const achados = r.achados.map((a) => aceitar(c, a))
  return { kmz: 0, validados: 0, ...r, achados, ms: performance.now() - t }
}
