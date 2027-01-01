/**
 * Preflight: uma só lista do que impede ou desaconselha a exportação da
 * missão activa, calculada a partir do mesmo estado que a exportação usa.
 * Cada item tem `level` ('block' impede a exportação; 'warn' desaconselha;
 * 'info' lembra), um `code` que é a chave i18n `preflight.<code>` e os
 * `params` da mensagem. Lógica pura; o App só a mostra e usa os bloqueios
 * para desactivar o botão.
 */
import { demDoubtVars } from './demCheck.js'
import { MAG_VALIDATED_SPEED, magAssessment, magMaxSpacingM } from './magnetometer.js'
import { MIN_LIDAR_SIDE_OVERLAP_PCT } from './lidarCoverage.js'
import { EDGE_LEFT_NOTE_FRAC } from './limits/lidar.js'
import { calibrationReachM } from './calibrationFlight.js'
import { zoneNames } from './outsideZones.js'
import { nominalHeightM, planForTakeoff } from './takeoffRef.js'
import { magClearanceFloorM } from './magHeights.js'
import { flightsOutOfSight, zoneRemedyM } from './cellSight.js'
import { flownRoutes, surveyWaypoints } from './reliefTimes.js'
import { DEFAULT_ZONE_RADIUS_M, MIN_FLIGHT_RADIUS_M } from './takeoffZones.js'
import { loweredText, paceText, tightPhotoLines } from './photoPace.js'
import { selfTransitM } from '../utils/geo.js'
import { fileNumber } from '../utils/units.js'
import {
  DEFAULT_WPML_VERSION,
  MAX_TRANSITIONAL_SPEED_MS,
  MAX_WAYPOINTS_PER_ROUTE,
} from '../utils/exporters.js'
import { shownOver, worstAglShown } from '../data/drones.js'
import { VIEWSHED_WARN_FRAC, ZONE_EPS_M } from './limits/sight.js'
import { RESERVE_MAX_PCT } from './limits/battery.js'
import { MAX_CELLS } from './limits/division.js'
import { FACE_UNSEEN_WARN_M } from './limits/modes.js'
import { roughly } from './planSize.js'
import {
  CONTROL_FEW_FRAC,
  MAG_MIN_ROWS,
  CAL_FAR_M,
  COARSE_TERRAIN_MIN_AGL_M,
  NO_FLY_LOST_HA,
  TAKEOFF_RADIUS_TOL_M,
  MIN_STRIKE_ANGLE_DEG,
} from './limits/controlLines.js'
import {
  WAYPOINT_SOFT_LIMIT,
  BASE_FAR_M,
  CLEARANCE_WARN_M,
  NO_BASE_RELIEF_WARN_M,
  SAME_CLEARANCE_M,
  OPEN_CATEGORY_MAX_AGL_M,
} from './limits/preflight.js'

export { VIEWSHED_WARN_FRAC } from './limits/sight.js'
export { MAG_MIN_ROWS, CAL_FAR_M, COARSE_TERRAIN_MIN_AGL_M } from './limits/controlLines.js'
export {
  WAYPOINT_SOFT_LIMIT,
  BASE_FAR_M,
  CLEARANCE_WARN_M,
  NO_BASE_RELIEF_WARN_M,
  OPEN_CATEGORY_MAX_AGL_M,
} from './limits/preflight.js'

/**
 * Limite duro do WPML: `wpml:index` em [0, 65535], logo 65536 waypoints por
 * rota. A mesma constante da fronteira do exportador: com duas, o preflight
 * bloqueava 65536 waypoints que o ficheiro aceita.
 */
export const WPML_MAX_WAYPOINTS = MAX_WAYPOINTS_PER_ROUTE

const item = (level, code, params = {}) => ({ level, code, params })
const wpCount = (x) => (Array.isArray(x?.waypoints) ? x.waypoints.length : 0)
const round1 = (v) => Math.round(v * 10) / 10

/**
 * Plano com erro: a mensagem traduzida do modo (`c.planErrorText`, que o App
 * tira dos dicionários do painel), e não o código em bruto, que o operador
 * não sabe ler («standoff-corner»); o código fica em `code` (M3-U8).
 */
const planErrorItem = (c, plan) =>
  item('block', 'plan-error', {
    error: c.planErrorText ?? String(plan.error),
    code: String(plan.error),
  })

/**
 * A divisão em células sem nenhuma para voar (cellSplitError, #194): um
 * bloqueio com a causa e o que fazer, em vez do erro do plano em geral.
 */
const CELL_ERRORS = {
  'cells-all-off': () => item('block', 'cells-all-off'),
  'cells-too-many': (plan) =>
    item('block', 'cells-too-many', { n: plan.count ?? `>${MAX_CELLS}`, max: MAX_CELLS }),
  'cells-failed': () => item('block', 'cells-failed'),
  'dense-plan': (plan) => item('block', 'dense-plan', { n: roughly(plan.size.flights) }),
}

/**
 * A oblíqua inteligente (smartOblique.js): o que o Pilot 2 não sabe fazer com ela bloqueia, e
 * a nota lembra que as linhas são dele.
 * @param {any} c `smartOblique`: smartObliqueInput, null sem ela
 * @param {boolean} tf segue-se o terreno
 */
function smartObliqueItems(c, tf) {
  const o = c.smartOblique
  if (!o) return []
  const out = []
  if (tf) out.push(item('block', 'oblique-terrain'))
  if (o.zones > 0) out.push(item('block', 'oblique-zones'))
  if (o.noAreas) out.push(item('block', 'oblique-split'))
  out.push(item('info', 'oblique-lines', { m: Math.round(o.reachM) }))
  return out
}

/**
 * Onde é um índice da rota de verificação: o voo (rótulo) e as coordenadas
 * do waypoint, que se encontram no mapa, em vez do índice que nenhum ecrã
 * mostra (M3-U8). `c.routePoints` é a rota de verificação ([lon, lat, h]) e
 * `c.flightOfIndex(i)` o rótulo do voo a que o índice pertence (com blocos).
 */
function whereAt(c, index) {
  const w = Array.isArray(c.routePoints) ? c.routePoints[index] : null
  const lat = w && Number.isFinite(w[1]) ? w[1].toFixed(5) : '—'
  const lon = w && Number.isFinite(w[0]) ? w[0].toFixed(5) : '—'
  const flight = typeof c.flightOfIndex === 'function' ? (c.flightOfIndex(index) ?? '1') : '1'
  return { at: index, flight, lat, lon }
}

/**
 * Foto por waypoint sem paragem: nenhum voo provou ainda que o Pilot 2
 * dispara a acção de foto ao passar pelo ponto sem parar. Aviso até um voo
 * o confirmar (docs/VALIDACAO.md, matriz de compatibilidade).
 */
const photoPassUnverified = (c) =>
  c.photoMode === 'waypoint' && c.waypointStops !== 'all'
    ? [item('warn', 'photo-pass-unverified')]
    : []

/**
 * Velocidade acima de 15 m/s (o M400 chega a 25, a aeronave personalizada a
 * 20): fora do intervalo documentado de `globalTransitionalSpeed` ([1, 15] na
 * tabela CN, [0, 15] na EN), que a exportação limita a 15, e do de
 * `autoFlightSpeed` na tabela CN ([1, 15]), que leva a velocidade pedida. O
 * Pilot 2 escreve mais num M4E (21 m/s): aviso, não bloqueio.
 */
const speedItems = (c) =>
  Number.isFinite(c.speed) && c.speed > MAX_TRANSITIONAL_SPEED_MS
    ? [
        item('warn', 'speed-above-documented', {
          v: String(fileNumber(c.speed)),
          max: MAX_TRANSITIONAL_SPEED_MS,
        }),
      ]
    : []

/**
 * Base e solo: o que uma base longe da área ou fora do relevo, e uma rota
 * que entra no terreno, têm a dizer antes de exportar. Os dois sintomas
 * vistos no campo — perfil com o voo debaixo da terra e blocos de 80 m —
 * tinham a mesma causa (base a dezenas de km, fora do MDT) e nenhum aviso.
 */
/**
 * Trânsito de ida e volta (s) da rota única: o do pior ponto da zona da base
 * ao 1.º waypoint e do último de volta (`baseTransitS`, blockWorstTransitM,
 * como nos blocos), senão o dobro da distância à área. A distância à
 * fronteira dava 0 com a base dentro da área: 1,7 km e 2,8 min por contar
 * numa área de 1 × 1 km com a base no centro (M2-T4/G5).
 */
function routeTransitS(c) {
  if (Number.isFinite(c.baseTransitS)) return Math.max(0, c.baseTransitS)
  return c.basePoint && c.baseDistance > 0 && c.speed > 0 ? (2 * c.baseDistance) / c.speed : 0
}

/**
 * O que um voo gasta fora da rota (s): o trânsito calculado mais o tempo
 * fixo de descolagem e aterragem do modelo medido (`flightOverheadS`, com
 * um magnetómetro). O tempo fixo deixou de incluir o trânsito (#94).
 */
function offRouteS(c, transitS) {
  const fixed =
    (Number.isFinite(c.flightOverheadS) ? Math.max(0, c.flightOverheadS) : 0) +
    (Number.isFinite(c.pointCloud?.calibrationS) ? Math.max(0, c.pointCloud.calibrationS) : 0)
  return (Number.isFinite(transitS) ? transitS : 0) + fixed
}

/** Trânsito da rota única: o da base; sem base, com o modelo medido, o do centro do voo. */
function singleTransitS(c, plan) {
  if (c.basePoint || Number.isFinite(c.baseTransitS)) return routeTransitS(c)
  return Number.isFinite(c.flightOverheadS) && c.speed > 0
    ? selfTransitM(plan.lines ?? []) / c.speed
    : 0
}

/**
 * As mensagens da folga ao solo e das alturas dizem o que resolve em cada
 * modo: a face e a órbita não têm «Seguir o terreno» nem uma altura de voo, e
 * sem base descola-se à cota do alvo e não à mínima da área (#171).
 */
const GROUND_CODES = {
  face: {
    collision: 'terrain-collision-face',
    low: 'clearance-low-face',
    heights: 'heights-relative-face',
  },
  orbit: {
    collision: 'terrain-collision-orbit',
    low: 'clearance-low-orbit',
    heights: 'heights-relative-orbit',
  },
}
const DEFAULT_GROUND_CODES = {
  collision: 'terrain-collision',
  low: 'clearance-low',
  heights: 'heights-relative',
}
const groundCodes = (c) => GROUND_CODES[c.mode] ?? DEFAULT_GROUND_CODES

/** A nota das alturas; na face e na órbita, com a descolagem escolhida. */
function heightsItem(c) {
  const base = c.takeoffRef?.base ?? null
  if (base) return item('info', 'heights-relative-base', { base: base.label ?? '' })
  return item('info', groundCodes(c).heights)
}

/**
 * A folga ao solo abaixo do limite, com o que resolve: subir ou seguir o terreno; se já o
 * segue, só subir; e no magnetómetro, que voa baixo de propósito, só o que passa abaixo
 * da altura pedida (magClearanceFloorM).
 */
function lowClearance(c, minM) {
  const code = groundCodes(c).low
  const follows = code === 'clearance-low' && c.terrainFollow?.enabled
  const mag = follows && c.magnetometer && !c.magnetometer.unsupportedMode ? c.magnetometer : null
  const toleranceM = mag?.toleranceM ?? mag?.toleranceAskedM ?? 0
  const floorM = mag
    ? magClearanceFloorM({ altitudeM: mag.altitudeM, toleranceM })
    : CLEARANCE_WARN_M
  if (minM >= floorM) return []
  if (mag)
    return [
      item('warn', 'clearance-low-mag', {
        m: round1(minM),
        h: fileNumber(mag.altitudeM),
        tol: round1(toleranceM),
      }),
    ]
  return [item('warn', follows ? 'clearance-low-follow' : code, { m: round1(minM) })]
}

function groundItems(c, usable) {
  const out = []
  if (c.basePoint) {
    const km = ((c.baseDistance ?? 0) / 1000).toFixed(1)
    const transitMin = routeTransitS(c) / 60
    if (usable != null && transitMin >= usable)
      out.push(
        item('block', 'base-unreachable', { km, min: round1(transitMin), usable: round1(usable) }),
      )
    else if (c.baseDistance > BASE_FAR_M) out.push(item('warn', 'base-far', { km }))
  }
  if (c.reference?.baseOutside && c.reference.source === 'area-min')
    out.push(item('warn', 'base-no-terrain', { elev: Math.round(c.reference.elev) }))
  const minM = c.clearance?.minM
  if (Number.isFinite(minM)) {
    if (minM < 0) out.push(item('block', groundCodes(c).collision, { m: round1(-minM) }))
    else out.push(...lowClearance(c, minM))
  }
  // buracos do relevo debaixo da rota (tile em falta, zona sem dados do
  // MDT) dentro da caixa que se dava como coberta: bloqueio (M2-T1)
  const holes = c.terrainHoles
  if (holes && holes.noData > 0 && c.terrainRoute?.covered) {
    const total = holes.noData + holes.samples
    out.push(
      item('block', 'terrain-holes', {
        n: holes.noData,
        total,
        pct: Math.round((100 * holes.noData) / total),
        lat: holes.at ? holes.at.lat.toFixed(5) : '',
        lon: holes.at ? holes.at.lon.toFixed(5) : '',
      }),
    )
  }
  return out
}

/**
 * Trânsitos entre a base e a rota (transitClearance): a aeronave voa-os
 * sozinha, à altura do 1.º waypoint (ou à de segurança da descolagem) e, no
 * regresso, à de RTH — nenhum número do planeador os mostrava (M2-T3).
 * Bloqueio quando entram no relevo, aviso abaixo de 15 m.
 */
function transitItems(c) {
  const out = []
  // rota única: o vértice mais afastado da rota, do pior ponto da zona,
  // contra o alcance visual da aeronave (os blocos já o tinham por voo)
  const vlos = Math.round(c.vlosM)
  if (Number.isFinite(c.routeVlosM) && c.vlosM > 0 && c.routeVlosM > c.vlosM) {
    // na área (sem `mode`), uma rota que de nenhum sítio se vê inteira divide-se
    const centre = c.mode ? null : tooBigFromCentre(c, c.terrainResult ?? c.plan)
    const said = { m: shownOver(c.routeVlosM, c.vlosM), vlos }
    out.push(
      centre != null
        ? item('warn', 'route-vlos-split', { ...said, centre })
        : item('warn', ROUTE_VLOS_CODES[c.mode] ?? 'route-vlos', said),
    )
  }
  // na face e na órbita com bases marcadas e nenhuma escolhida, da mais próxima
  const near = c.nearestSight
  if (near && c.vlosM > 0 && near.worstM > c.vlosM)
    out.push(
      item('warn', NEAR_VLOS_CODES[c.mode], {
        ...{ base: near.base, m: shownOver(near.worstM, c.vlosM), vlos },
      }),
    )
  const t = c.transitClearance
  // relevo em falta entre a base e a rota: a folga não se conhece. Bloqueia
  // como os buracos da rota; com a base fora do relevo, que já tem o seu
  // aviso, fica em aviso (#139)
  if (t?.noData > 0 && c.terrainRoute?.covered !== false)
    out.push(
      item((t.noDataOutside ?? c.reference?.baseOutside) ? 'warn' : 'block', 'transit-holes', {
        n: t.noData,
        flight: t.noDataFlight ?? '1',
      }),
    )
  out.push(...returnItems(c))
  if (!t || !Number.isFinite(t.minM)) return out
  const params = {
    m: round1(Math.abs(t.minM)),
    // (uma rota só é o voo 1, como nos outros avisos)
    flight: t.flight ?? '1',
    h: Math.round(t.at?.leg === 'back' ? t.backHeightM : t.outHeightM),
    // a altura de regresso que o KMZ desse voo escreve, para o remédio dizer o que é
    rth: Number.isFinite(t.rthM ?? c.rthHeightM) ? Math.round(t.rthM ?? c.rthHeightM) : '—',
  }
  if (t.minM < 0) out.push(item('block', 'transit-collision', params))
  else if (t.minM < CLEARANCE_WARN_M) out.push(item('warn', 'transit-low', params))
  return out
}

/**
 * «Um KMZ por nível» da órbita (`c.levelTransit`, worstTransit dos níveis): cada nível acaba
 * num ponto seu, e a volta de lá pode dar no relevo sem que a da órbita inteira dê. Aviso, e
 * não bloqueio: só essa exportação fica impedida. Calado com a órbita inteira já bloqueada.
 */
function levelTransitItems(c) {
  const t = c.levelTransit
  const whole = c.transitClearance
  if (!t || whole?.minM < 0 || whole?.noData > 0) return []
  if (t.noData > 0) return [item('warn', 'orbit-levels-holes', { level: t.noDataFlight })]
  if (!(t.minM < 0)) return []
  return [
    item('warn', 'orbit-levels-collision', {
      level: t.flight,
      m: round1(-t.minM),
      h: Math.round(t.at.leg === 'back' ? t.backHeightM : t.outHeightM),
    }),
  ]
}

/**
 * Regresso à base a meio do voo (`c.returnClearance`, worstReturn): por
 * perda de sinal ou bateria baixa a aeronave regressa a direito de onde
 * estiver. Aviso e não bloqueio, porque só acontece se algo falhar; a
 * mensagem diz a altura de regresso que resolve. Calado quando o regresso
 * do fim do voo já dá o mesmo problema.
 */
function returnItems(c) {
  const r = c.returnClearance
  if (!r) return []
  // relevo em falta debaixo de um regresso: a folga não se conhece. Calado
  // quando o trânsito do fim já o diz (transit-holes)
  const holes =
    r.noData > 0 &&
    !(c.transitClearance?.noData > 0 && c.transitClearance.noDataFlight === r.noDataFlight)
      ? [item('warn', 'return-holes', { flight: r.noDataFlight ?? '1' })]
      : []
  if (!Number.isFinite(r.minM) || !(r.minM < CLEARANCE_WARN_M)) return holes
  const t = c.transitClearance
  if (t?.at?.leg === 'back' && Number.isFinite(t.minM) && t.minM <= r.minM + SAME_CLEARANCE_M)
    return holes
  return [
    ...holes,
    item('warn', r.minM < 0 ? 'return-collision' : 'return-low', {
      m: round1(Math.abs(r.minM)),
      flight: r.flight ?? '1',
      rth: Math.round(r.rthM),
      need: Math.ceil((r.needM + CLEARANCE_WARN_M) / 5) * 5,
      lat: r.at.lat.toFixed(5),
      lon: r.at.lon.toFixed(5),
    }),
  ]
}

/**
 * Alcance visual sem base (#139): com a base no melhor sítio possível, o centro
 * de cada voo, há voos que não se vêem inteiros do pior ponto da zona de
 * descolagem. É a medida com que a divisão corta (flightsOutOfSight), sobre a rota
 * que se exporta, com o contorno das zonas (#264). Com bases,
 * a verificação é a da posição de cada uma, também do pior ponto da zona
 * (block-vlos, route-vlos). Com o alcance quase todo gasto na zona o remédio
 * pode ser outro (zoneRemedyM).
 */
function vlosNoBaseItems(c, plan, blocks) {
  if (c.basePoint || c.baseLayout?.hasBases || !(c.vlosM > 0)) return []
  const routes = blocks
    ? blocks.map((b) => ({
        flight: c.blockFlightLabels?.[b.id] ?? String(b.id),
        waypoints: b.waypoints,
        calibrationOnly: b.calibrationOnly,
      }))
    : [{ flight: '1', waypoints: c.terrainResult?.waypoints ?? plan.waypoints }]
  const zoneRadiusM = c.zoneRadiusM ?? DEFAULT_ZONE_RADIUS_M
  const out = flightsOutOfSight(routes, { vlosM: c.vlosM, zoneRadiusM })
  if (!out) return []
  const zoneM = zoneRemedyM(out, c.vlosM)
  const code = c.grid ? 'vlos-no-base-grid' : 'vlos-no-base'
  return [
    item('warn', zoneM != null ? 'vlos-zone-short' : code, {
      n: out.n,
      total: out.total,
      flight: routes[out.index].flight,
      m: shownOver(out.worstM, out.allowedM),
      r: Math.round(out.allowedM),
      vlos: Math.round(c.vlosM),
      zone: Math.round(zoneRadiusM),
      min: MIN_FLIGHT_RADIUS_M,
      need: zoneM,
    }),
  ]
}

/** O que aproxima a rota da base muda com o modo: só a área se divide em «Divisão em voos». */
const ROUTE_VLOS_CODES = {
  corridor: 'route-vlos-corridor',
  circular: 'route-vlos-circular',
  face: 'route-vlos-face',
  orbit: 'route-vlos-orbit',
}

/** Com bases marcadas e nenhuma escolhida: o voo mede-se da mais próxima, e diz-se qual. */
const NEAR_VLOS_CODES = { face: 'route-vlos-face-near', orbit: 'route-vlos-orbit-near' }

/**
 * O raio do voo maior do que o alcance deixa, mesmo com a base no melhor sítio possível, com a
 * zona de descolagem pedida: é a divisão que o resolve, e nenhuma base. null se cabe.
 * @param {any} c contexto das verificações
 * @param {{waypoints: number[][], transit?: any}|null|undefined} route
 */
function tooBigFromCentre(c, route) {
  if (!route) return null
  const zoneRadiusM = c.zoneRadiusM ?? DEFAULT_ZONE_RADIUS_M
  const out = flightsOutOfSight([{ waypoints: route.waypoints, transit: route.transit }], {
    vlosM: c.vlosM,
    zoneRadiusM,
  })
  return out ? Math.round(out.worstM + zoneRadiusM) : null
}

/** E sem base, cada modo com o seu remédio. */
const VLOS_NO_BASE_CODES = {
  corridor: 'vlos-no-base-corridor',
  circular: 'vlos-no-base-circular',
  face: 'vlos-no-base-face',
  orbit: 'vlos-no-base-orbit',
}

/**
 * O mesmo nos outros modos, onde só com a base se verificava o alcance: sem ela, cada
 * voo mede-se do seu centro, com a mesma conta (flightsOutOfSight). Com base, é o
 * `route-vlos`; com bases e nenhuma escolhida, o da mais próxima.
 */
function modeVlosNoBaseItems(c, plan) {
  if (Number.isFinite(c.routeVlosM) || c.nearestSight || !(c.vlosM > 0)) return []
  const flights = c.sightFlights?.length
    ? c.sightFlights
    : [{ flight: '1', waypoints: plan.waypoints }]
  const zoneRadiusM = c.zoneRadiusM ?? DEFAULT_ZONE_RADIUS_M
  const out = flightsOutOfSight(flights, { vlosM: c.vlosM, zoneRadiusM })
  if (!out) return []
  return [
    item('warn', VLOS_NO_BASE_CODES[c.mode] ?? 'vlos-no-base', {
      n: out.n,
      total: out.total,
      flight: flights[out.index].flight,
      m: shownOver(out.worstM, out.allowedM),
      r: Math.round(out.allowedM),
      vlos: Math.round(c.vlosM),
      zone: Math.round(zoneRadiusM),
    }),
  ]
}

/**
 * O voo de calibração visto da base de onde descola (#268): nota com ela; aviso se a
 * figura não se vê inteira do pior ponto da zona, com a acção que a passa a descolar
 * do ponto de calibração; se nem de lá se vê, o remédio é uma figura menor.
 * @param {any} c contexto das verificações
 * @param {{base: string, reachM: number, pointReachM: number, seen: boolean}} o
 */
function calibrationFromBase(c, { base, reachM, pointReachM, seen }) {
  if (seen) return item('info', 'mag-cal-from-base', { base, m: Math.round(reachM) })
  const vlos = Math.round(c.vlosM)
  return pointReachM > c.vlosM
    ? item('warn', 'mag-cal-vlos', { r: shownOver(pointReachM, c.vlosM), vlos })
    : item('warn', 'mag-cal-base-vlos', { base, m: shownOver(reachM, c.vlosM), vlos })
}

/**
 * O voo só com a figura de calibração (#229). Se descola do ponto de calibração, onde o
 * piloto fica, é de lá que contam as alturas do ficheiro e o alcance, sem zona: nota
 * com o sítio; aviso se nem de lá a figura se vê inteira; bloqueio se o ponto não tem
 * relevo, como numa base (base-zone-no-terrain). De uma base, calibrationFromBase.
 */
function calibrationSightItems(c, blocks) {
  const out = []
  for (const b of (blocks ?? []).filter((x) => x.calibrationOnly)) {
    const own = (c.layout ?? c.baseLayout)?.byBlock?.[b.id]
    if (own?.baseId) {
      if (c.vlosM > 0)
        out.push(
          calibrationFromBase(c, {
            base: own.baseLabel,
            reachM: own.worstVlosM,
            pointReachM: calibrationReachM({ waypoints: surveyWaypoints(b) }),
            seen: own.withinVlos,
          }),
        )
      continue
    }
    if (own?.baseNoTerrain)
      out.push(item('block', 'mag-cal-no-terrain', { flight: own.flightLabel, id: b.id }))
    if (!(c.vlosM > 0)) continue
    // (o contorno do trânsito mede-se do ponto, que não muda com ele)
    const reachM = b.transit ? own.worstVlosM : calibrationReachM({ waypoints: surveyWaypoints(b) })
    const r = shownOver(reachM, c.vlosM)
    out.push(
      reachM > c.vlosM
        ? item('warn', 'mag-cal-vlos', { r, vlos: Math.round(c.vlosM) })
        : item('info', 'mag-cal-stand', { r }),
    )
  }
  return out
}

/** O voo só com a figura passa do tempo útil: encolhe-se a figura, e não os blocos. */
const calibrationOverTime = ({ flight, id }, min, usable) =>
  item('warn', 'mag-cal-battery', { flight, id, min: round1(min), usable: round1(usable) })

/**
 * O ficheiro avulso da figura de calibração (`c.calibrationFile`, #261) onde ela não
 * entra no plano, numa missão em células sem bases marcadas: nas outras as verificações
 * da rota já a vêem. São avisos e não bloqueios, porque a missão não a leva: o que não
 * sai é esse ficheiro (buildCalibrationExport). Com uma base, também a ida e a volta
 * dela, e a zona se nenhum voo da missão a usa (#268).
 */
function calibrationFileItems(c, usable) {
  const f = c.calibrationFile
  const cal = c.magnetometer?.calibration
  if (!f || !cal?.on || cal.applied) return []
  const out = []
  const where = ([lon, lat]) => ({ lat: lat.toFixed(5), lon: lon.toFixed(5) })
  const minM = f.clearance?.minM
  if (f.error === 'calibration-no-terrain') out.push(item('warn', 'mag-cal-file-point'))
  else if (f.error === 'calibration-figure-no-terrain')
    out.push(
      item('warn', 'mag-cal-file-terrain', {
        n: f.holes.noData,
        total: f.holes.noData + f.holes.samples,
        ...where([f.holes.at.lon, f.holes.at.lat]),
      }),
    )
  else if (f.error === 'calibration-nofly')
    out.push(item('warn', 'mag-cal-file-nofly', where(f.noFly.at)))
  else if (f.error === 'calibration-nofly-base' && f.base)
    out.push(item('warn', 'mag-cal-file-nofly-base', { base: f.base.label }))
  else if (f.error === 'calibration-nofly-base' || f.error === 'calibration-nofly-path')
    out.push(item('warn', 'mag-cal-file-nofly-path'))
  else if (f.error === 'calibration-collision')
    out.push(item('warn', 'mag-cal-file-collision', { m: round1(-minM) }))
  const base = f.base?.label
  const transitM = f.transit?.minM
  if (f.error === 'calibration-base-no-terrain')
    out.push(item('warn', 'mag-cal-file-base', { base }))
  else if (f.error === 'calibration-transit-no-terrain')
    out.push(item('warn', 'mag-cal-file-transit-holes', { base, n: f.transit.noData }))
  else if (f.error === 'calibration-transit-collision')
    out.push(item('warn', 'mag-cal-file-transit', { base, m: round1(-transitM) }))
  else if (!f.error && base && transitM < CLEARANCE_WARN_M)
    out.push(item('warn', 'mag-cal-file-transit-low', { base, m: round1(transitM) }))
  if (!f.error && minM < CLEARANCE_WARN_M)
    out.push(item('warn', 'mag-cal-file-low', { m: round1(minM) }))
  if (!f.error && f.noFly?.near)
    out.push(
      item('warn', 'mag-cal-file-near', {
        m: round1(f.noFly.near.distM),
        margin: round1(f.noFly.marginM),
        ...where(f.noFly.near.at),
      }),
    )
  // a figura pode pedir que se descole mais perto da marca do que os voos da missão
  const others = (c.noFly?.transits ?? []).filter((t) => t.baseLabel === base && !t.problem)
  if (!f.error && f.way && takeoffNear(f.way))
    if (others.every((t) => t.clearM > f.way.clearM + TAKEOFF_RADIUS_TOL_M))
      out.push(
        item(
          'warn',
          'mag-cal-file-nofly-zone',
          takeoffParams(base, [f.way], round1(f.noFly.marginM)),
        ),
      )
  const min = (f.timeS + offRouteS(c, f.transitS)) / 60
  if (usable != null && min > usable)
    out.push(item('warn', 'mag-cal-file-battery', { min: round1(min), usable: round1(usable) }))
  if (f.base?.zone && !c.layout?.bases?.some((b) => b.id === f.base.id && b.blockIds.length))
    out.push(...zoneItems(base, f.base.zone))
  if (!(c.vlosM > 0) || !Number.isFinite(f.reachM)) return out
  const seen = f.reachM <= c.vlosM + (f.base ? ZONE_EPS_M : 0)
  if (f.base)
    out.push(calibrationFromBase(c, { base, reachM: f.reachM, pointReachM: f.pointReachM, seen }))
  else if (!seen)
    out.push(
      item('warn', 'mag-cal-vlos', { r: shownOver(f.reachM, c.vlosM), vlos: Math.round(c.vlosM) }),
    )
  return out
}

/**
 * Um voo maior do que o alcance menos a zona PEDIDA, que se vê inteiro da base só
 * porque o relevo reduziu a zona dela (#229): cabe, mas o piloto não se pode
 * afastar da base. É a medida com que a divisão corta e o cartão avisa.
 */
function reducedZoneSight(c, e, b, L) {
  const base = L.bases.find((x) => x.id === e.baseId)
  if (!b || !base?.zone?.reduced) return []
  const out = flightsOutOfSight([{ waypoints: b.waypoints, transit: b.transit }], {
    vlosM: c.vlosM,
    zoneRadiusM: base.requestedRadiusM,
  })
  if (!out) return []
  return [
    item('warn', 'block-vlos-zone', {
      flight: e.flightLabel,
      id: b.id,
      base: e.baseLabel,
      m: Math.round(e.worstVlosM),
      vlos: Math.round(c.vlosM),
      r: Math.round(base.radiusM),
      req: Math.round(base.requestedRadiusM),
    }),
  ]
}

/**
 * Zona de descolagem reduzida (computeTakeoffZone): nota quando o chão
 * dentro do raio pedido não baixa o voo; aviso com quanto baixaria quando
 * descolar até ao raio pedido punha o voo abaixo do planeado (M2-T7: numa
 * encosta uniforme de 10° o raio cai a 20 m e descolar a 100 m baixava o
 * voo 14 m, só com uma nota); aviso próprio quando a zona fica sem raio.
 */
function zoneItems(base, zone) {
  if (!zone) return []
  const out = []
  if (zone.reduced) {
    const drop = Math.round(zone.cause?.belowM ?? 0)
    const params = {
      base,
      r: Math.round(zone.radiusM),
      req: Math.round(zone.requestedRadiusM),
      relief: Math.round(zone.cause?.reliefM ?? zone.reliefM),
      at: Math.round(zone.cause?.atM ?? zone.radiusM),
      drop,
    }
    if (!(zone.radiusM > 0)) out.push(item('warn', 'base-zone-zero', params))
    else if (drop > 0) out.push(item('warn', 'base-zone-drop', params))
    else out.push(item('info', 'base-zone-reduced', params))
  }
  if (zone.partial) out.push(item('warn', 'base-zone-partial', { base, n: zone.noData }))
  return out
}

/**
 * Sem base: lembrete brando em terreno plano; aviso, com a cota assumida e o
 * desnível, quando a área tem relevo — aí a diferença entre a cota mínima
 * assumida e a descolagem real é altura de voo a mais (GSD a menos) ou, se
 * descolar fora e abaixo da área, folga a menos.
 */
function noBaseItems(c) {
  if (c.basePoint) return []
  const r = c.reference
  // com o terreno entre os voos, onde também se pode descolar (takeoffRelief.js)
  const reliefM = r?.takeoffReliefM ?? r?.reliefM
  if (r?.source === 'area-min' && Number.isFinite(reliefM) && reliefM > NO_BASE_RELIEF_WARN_M)
    return [
      item('warn', 'no-base-relief', { elev: Math.round(r.elev), relief: Math.round(reliefM) }),
    ]
  // com o modelo de tempo medido, a deslocação conta-se do centro do voo; na
  // divisão por linhas, de uma base junto de cada voo (lineFlights, #173)
  if (c.magnetometer) return [item('info', 'no-base-centre')]
  const counted = c.blocks?.some((b) => Number.isFinite(b.selfTransitS))
  return [item('info', counted ? 'no-base-beside' : 'no-base')]
}

/**
 * Não há missão sem relevo: as alturas são relativas à descolagem e só o
 * relevo diz a que altura do chão se voa. `c.terrainRoute` diz se o relevo
 * carregado cobre a rota exportada; enquanto não cobrir, um só bloqueio diz
 * porquê (a descarregar, a descarga falhou, o MDT importado não chega lá,
 * ou ainda nada). Sem `terrainRoute` (chamadas antigas, testes) não se
 * verifica.
 */
function terrainRouteItems(c) {
  const t = c.terrainRoute
  if (!t || t.covered) return []
  if (t.status === 'loading') return [item('block', 'terrain-loading')]
  if (t.status === 'error')
    return [
      item('block', t.fromFile ? 'terrain-file-error' : 'terrain-download-error', {
        msg: String(t.error ?? ''),
      }),
    ]
  // o MDT importado já foi recortado de novo para esta caixa e não chega
  if (t.status === 'ready' && t.source === 'file') return [item('block', 'terrain-file-outside')]
  return [item('block', 'terrain-missing')]
}

/** As cotas de um MDT importado que não parecem certas, e que o operador aceitou. */
function terrainDoubtItems(c) {
  const d = c.terrainRoute?.doubt
  if (!d) return []
  const { own, global, ratio, min, max } = demDoubtVars(d)
  if (d.kind === 'offset') return [item('warn', 'terrain-doubt-offset', { own, global })]
  if (d.kind === 'relief') return [item('warn', 'terrain-doubt-relief', { ratio })]
  return [item('warn', 'terrain-doubt-range', { min, max })]
}

/** O que fazer a dois waypoints perto de mais, por modo; a área não passa `mode`. */
const DUPLICATE_CODES = {
  corridor: 'route-duplicate-waypoint-corridor',
  circular: 'route-duplicate-waypoint-circular',
  face: 'route-duplicate-waypoint-face',
  orbit: 'route-duplicate-waypoint-orbit',
}

/** Uma rota acima do tempo útil: o que há para fazer muda com o modo. */
const BATTERY_CODES = {
  circular: 'battery-circular',
  face: 'battery-face',
  orbit: 'battery-orbit',
}

/** Subida acima da aeronave: só o corredor e o circular seguem o terreno, como a área. */
const CLIMB_CODES = { face: 'route-climb-rate-face', orbit: 'route-climb-rate-orbit' }

/**
 * Rota exportada, segmento a segmento (routeChecks), em todos os modos:
 * waypoints a menos de 2 m (bloqueio — a aeronave salta-os, e o ficheiro não faz o
 * planeado; o que se muda depende do modo), taxa de subida
 * acima da aeronave e troços acima de 5 km (avisos).
 */
function routeItems(c) {
  const out = []
  if (c.gimbal)
    out.push(
      item('warn', 'gimbal-range', { worst: c.gimbal.worst, min: c.gimbal.min, max: c.gimbal.max }),
    )
  if (c.route) {
    if (c.route.duplicates.length > 0)
      out.push(
        item('block', DUPLICATE_CODES[c.mode] ?? 'route-duplicate-waypoint', {
          n: c.route.duplicates.length,
          ...whereAt(c, c.route.duplicates[0]),
        }),
      )
    // subidas e descidas à parte: o limite é outro, e o conselho também (#155)
    for (const [code, list] of [
      [CLIMB_CODES[c.mode] ?? 'route-climb-rate', c.route.climb.filter((x) => !(x.dh < 0))],
      ['route-descent-rate', c.route.climb.filter((x) => x.dh < 0)],
    ]) {
      if (list.length === 0) continue
      const worst = list.reduce((m, x) => (x.rateMS > m.rateMS ? x : m))
      out.push(
        item('warn', code, {
          rate: worst.rateMS.toFixed(1),
          n: list.length,
          ...whereAt(c, worst.at),
        }),
      )
    }
    if (c.route.longSegments.length > 0) {
      const longest = c.route.longSegments.reduce((m, x) => (x.lengthM > m.lengthM ? x : m))
      out.push(
        item('warn', 'route-long-segment', {
          km: (longest.lengthM / 1000).toFixed(1),
          ...whereAt(c, longest.at),
        }),
      )
    }
  }
  return out
}

/**
 * Bases múltiplas, bloco a bloco (`c.baseLayout`, de layoutBlocks): bloco
 * sem base (não devia acontecer: bloqueia), fora do alcance visual da sua
 * base no pior ponto da zona (aviso, com a distância), voo com o trânsito
 * da base acima do tempo útil (aviso, como a bateria sempre foi; bloqueio
 * quando só o trânsito já o passa, como a base inalcançável), base fora do
 * relevo (bloqueio: a cota de referência dos seus blocos é desconhecida) e
 * zona reduzida junto a um desnível (nota). Os blocos são nomeados pelo voo
 * e pelo id da exportação; as bases pelo rótulo.
 */
function blockBaseItems(c, usable) {
  const L = c.baseLayout
  if (!L?.hasBases) return []
  const out = []
  const blocks = Array.isArray(c.blocks) ? c.blocks : []
  const flown = flownRoutes(blocks, c.terrainResult) ?? []
  for (const id of L.order) {
    const e = L.byBlock[id]
    if (!e) continue
    const who = { flight: e.flightLabel, id }
    const b = blocks.find((x) => x.id === id)
    const route = flown.find((x) => x.id === id)
    // o voo de calibração que descola do ponto dela, e não de uma base: só a bateria
    // se vê aqui (o resto em calibrationSightItems)
    if (e.fromPoint) {
      const min = ((b?.timeS ?? 0) + offRouteS(c, e.transitS)) / 60
      if (usable != null && min > usable) out.push(calibrationOverTime(who, min, usable))
      continue
    }
    if (!e.baseId) {
      out.push(item('block', 'block-no-base', who))
      continue
    }
    const base = e.baseLabel
    if (e.withinVlos) out.push(...reducedZoneSight(c, e, route, L))
    // (o alcance do voo de calibração, em calibrationSightItems)
    else if (!e.calibrationOnly && Number.isFinite(e.worstVlosM)) {
      const said = {
        ...who,
        base,
        m: shownOver(e.worstVlosM, c.vlosM ?? 0),
        vlos: Math.round(c.vlosM ?? 0),
      }
      const centre = e.detourOnly ? null : tooBigFromCentre(c, route ?? b)
      out.push(
        centre != null
          ? item('warn', c.grid ? 'block-vlos-split-grid' : 'block-vlos-split', said)
          : item('warn', e.detourOnly ? 'block-vlos-detour' : 'block-vlos', said),
      )
    }
    if (usable != null && b) {
      const transitMin = (e.transitS ?? 0) / 60
      const min = ((b.timeS ?? 0) + offRouteS(c, e.transitS ?? 0)) / 60
      if (transitMin >= usable)
        out.push(
          item('block', 'block-base-unreachable', {
            ...who,
            base,
            min: round1(transitMin),
            usable: round1(usable),
          }),
        )
      else if (min > usable && e.calibrationOnly) out.push(calibrationOverTime(who, min, usable))
      else if (min > usable)
        out.push(
          item('warn', 'battery-block-base', {
            ...who,
            base,
            min: round1(min),
            transit: round1(transitMin),
            usable: round1(usable),
          }),
        )
    }
  }
  for (const base of L.bases) {
    if (base.blockIds.length === 0) continue
    if (base.noTerrain)
      out.push(
        item('block', 'base-zone-no-terrain', {
          base: base.label,
          flights: base.flights.join(', '),
        }),
      )
    else out.push(...zoneItems(base.label, base.zone))
  }
  return out
}

/**
 * Bacias de visão, bloco a bloco (`c.viewsheds`, de viewshedsByBlock em
 * src/mission/viewshedPlan.js), por causa: a parte do bloco em que o drone
 * fica atrás do relevo visto dos olhos do operador no ponto da base
 * (`block-viewshed`), e a parte À VISTA em que o relevo entra na zona de
 * Fresnel do rádio (`block-radio`; os pontos tapados já contam na outra).
 * Aviso a partir de VIEWSHED_WARN_FRAC, nota abaixo; nada sem pontos (também
 * quando só há pontos sem veredicto, com relevo em falta), nada enquanto se
 * calcula, e nada com a base fora do relevo (já bloqueia acima).
 */
function viewshedItems(c) {
  const L = c.baseLayout
  const V = c.viewsheds
  if (!L?.hasBases || !V) return []
  const out = []
  for (const id of L.order) {
    const v = V[id]
    const s = v?.summary
    if (!s || s.status !== 'ok') continue
    const who = { flight: v.flightLabel, id, base: v.baseLabel }
    if (s.hidden > 0) {
      const params = { ...who, pct: s.hiddenPct, m: s.blockedAtM ?? 0 }
      if (s.hiddenFrac >= VIEWSHED_WARN_FRAC) out.push(item('warn', 'block-viewshed', params))
      else out.push(item('info', 'block-viewshed-minor', params))
    }
    if (s.radioOnly > 0) {
      const params = { ...who, pct: s.radioOnlyPct, m: s.radioAtM ?? 0 }
      if (s.radioOnlyFrac >= VIEWSHED_WARN_FRAC) out.push(item('warn', 'block-radio', params))
      else out.push(item('info', 'block-radio-minor', params))
    }
  }
  return out
}

/**
 * Minutos úteis por voo; null sem bateria. A missão passa o tempo útil do
 * equipamento (já sem a reserva de aterragem) com reservePct 0 — a reserva
 * por omissão é 0 para nunca ser descontada duas vezes.
 */
export function usableBatteryMin(batteryMin, reservePct = 0) {
  if (!(batteryMin > 0)) return null
  return batteryMin * (1 - Math.min(RESERVE_MAX_PCT, Math.max(0, reservePct)) / 100)
}

/**
 * Preflight da missão de área.
 * @param {object} c
 * @param {any} c.plan plano (pode ter `error`) ou null
 * @param {any[]|null} [c.blocks] blocos de voo, quando a missão está dividida
 * @param {boolean} [c.grid] os blocos são as células de uma grelha de blocos, que a divisão não muda
 * @param {string} [c.photoMode] 'distance' | 'waypoint'
 * @param {string} [c.waypointStops] paragem nos waypoints: 'corners' (omissão) | 'all'
 * @param {{enabled: boolean, tolerance: number}} [c.terrainFollow]
 * @param {boolean} [c.terrainCovers] o relevo carregado cobre a área
 * @param {any} [c.terrainResult] resultado do terrain follow ({error} ou waypoints)
 * @param {number[]|null} [c.basePoint]
 * @param {number|null} [c.baseDistance] distância base → área (m)
 * @param {number|null} [c.baseTransitS] trânsito de ida e volta da rota única, do pior ponto da zona (s)
 * @param {number|null} [c.worstFlightS] corredor ou circular em vários voos: o pior voo com o trânsito da sua base (s)
 * @param {{level: number, timeS: number}|null} [c.worstLevel] órbita com base: o nível mais longo, no seu ficheiro, com a ida e a volta (s)
 * @param {Array<{waypoints: any[]}>|null} [c.flightRoutes] os voos exportados, um por ficheiro
 * @param {number|null} [c.routeVlosM] vértice mais afastado da rota única, do pior ponto da zona (m)
 * @param {import('./calibrationFile.js').CalibrationFile|null} [c.calibrationFile] a figura
 *   de calibração como sai no seu ficheiro avulso
 * @param {number} [c.speed] m/s
 * @param {number} [c.batteryMin]
 * @param {number} [c.reservePct]
 * @param {{cap: number, worstAgl: number}|null} [c.aglWarn]
 * @param {import('./photoPace.js').PhotoPace['warn']} [c.triggerWarn]
 * @param {import('./photoPace.js').SpeedLowered|null} [c.speedLowered] a velocidade que baixou
 *   para a câmara acompanhar
 * @param {number} [c.minPhotoStepM] o menor passo entre fotografias que ela acompanha (m)
 * @param {{kind: string, model?: string}|null} [c.terrainDatum] datum vertical da fonte de relevo
 * @param {any} [c.uncertainty] intervalos de uncertaintyIntervals (sobreposições no pior caso)
 * @param {Array<{exposureS: number, blurCm: number, blurPx: number|null}>|null} [c.blur] arrastamento por exposição
 * @param {{duplicates: number[], longSegments: any[], climb: any[]}|null} [c.route] routeChecks da rota exportada
 * @param {{minM: number}|null} [c.clearance] pior folga ao solo da rota exportável (routeClearance)
 * @param {{samples: number, noData: number, at: {lon: number, lat: number}|null}|null} [c.terrainHoles] amostras da rota sem relevo (terrainHolesAlong)
 * @param {{minM: number, at: {leg: string}, outHeightM: number, backHeightM: number, flight?: string|null}|null} [c.transitClearance] folga dos trânsitos base ↔ rota (transitClearance), o pior voo
 * @param {any} [c.returnClearance] o pior regresso à base a meio de um voo (worstReturn)
 * @param {{elev: number|null, source: string|null, baseOutside: boolean, reliefM: number|null}|null} [c.reference] cota de referência (referenceElevation)
 * @param {{worst: number, min: number, max: number}|null} [c.gimbal] inclinação pedida fora do intervalo do payload (gimbalRangeViolation)
 * @param {number|null} [c.aglMaxM] maior altura acima do solo da rota (nota da categoria aberta)
 * @param {{covered: boolean, status: string, source: string|null, error: string|null, fromFile?: boolean, doubt?: import('./demCheck.js').DemDoubt|null}|null} [c.terrainRoute] o relevo cobre a rota exportada
 * @param {any} [c.baseLayout] bases múltiplas: layoutBlocks (src/mission/baseLayout.js)
 * @param {any} [c.layout] a mesma disposição, também sem bases: de onde descola o voo só com a
 *   figura de calibração
 * @param {number} [c.vlosM] alcance visual da aeronave (m)
 * @param {number} [c.zoneRadiusM] raio pedido da zona de descolagem (m)
 * @param {{label: string, zone: any}|null} [c.refZone] rota única com bases: a zona da base de referência
 * @param {Record<string, any>|null} [c.viewsheds] bacias de visão por bloco (viewshedsByBlock)
 * @param {string|null} [c.planErrorText] mensagem traduzida do erro do plano (M3-U8)
 * @param {Record<string, string>} [c.blockFlightLabels] rótulo do voo de cada bloco, por id (M3-U4)
 * @param {number[][]|null} [c.routePoints] rota de verificação [lon, lat, h], para as coordenadas dos itens de rota
 * @param {((i: number) => string|null)|null} [c.flightOfIndex] voo a que um índice da rota pertence
 * @param {number|null} [c.rthHeightM] altura de regresso (RTH) escrita no KMZ (a maior, com vários voos)
 * @param {{aircraft: string, payload: string, enums?: string|null}|null} [c.unverified] combinação sem voo confirmado; `enums` quando os do payload só vêm de ficheiros do Pilot 2
 * @param {string|null} [c.wpmlVersion] versão do namespace WPML do KMZ (nota quando não é a 1.0.2)
 * @param {string|null} [c.wpmlReference] a versão que o Pilot 2 escreve nesta aeronave (#74)
 * @param {{needsAircraft: boolean, ok: boolean, aircraftSet: boolean, payloadSet: boolean,
 *   aircraftName: string|null, payloadName: string|null}|null} [c.customEnums] o que o KMZ
 *   declara com o payload «Personalizado» (customEnumsStatus, src/data/drones.js)
 * @param {{aircraft: string, payload: string, blocked: string|null, standIn: string|null,
 *   flown: boolean|null}|null} [c.pair] o par aeronave + payload (payloadPair)
 * @param {{overshootM: number, cutS: number, lineChangeS: number, overheadMin: number,
 *   shortLines: number, unsupportedMode?: boolean}|null} [c.magnetometer] levantamento
 *   com magnetómetro (só com esse sensor)
 * @param {{zones: number, marginM: number, stripM: number, lostHa: number, crossings: number,
 *   checkOnly?: boolean, curves?: number, goneBy?: number[],
 *   at: number[]|null, flight: string|null, transit: number,
 *   flown?: string[]}|null} [c.noFly] zonas a não
 *   sobrevoar e o que a rota e os trânsitos ainda cruzam (#86); `flown`: os voos já feitos
 *   que tocam nelas
 * @param {number} [c.partsLeftOut] quantos polígonos do ficheiro da área ficaram de fora
 * @param {string[]} [c.flownOutside] os voos já feitos com linhas fora do contorno de agora
 * @param {ReturnType<typeof import('./takeoffBases.js').takeoffAmong>} [c.takeoff] de que base
 *   se descola, com várias marcadas e uma rota só
 * @param {number|null} [c.flightOverheadS] tempo fixo por voo fora da rota (modelo medido)
 * @param {{missing: string[], imuCalibration: boolean, calibrationS: number,
 *   wpmlVersion: string|null, wpmlReference: string|null}|null} [c.pointCloud] a nuvem de
 *   pontos da L3 (#77): as definições sem ficheiro de referência, a calibração do IMU e o seu
 *   tempo por voo, e a versão do WPML do KMZ contra a do ficheiro de referência
 * @param {{minRangeM: number, altitudeM: number}|null} [c.lidarRange] distância mínima de
 *   detecção do LiDAR e a altura de voo
 * @param {import('./lidarCoverage.js').LidarCoverage|null} [c.lidarCoverage] o que o LiDAR varre
 *   sobre o relevo (#175)
 * @param {import('./areaPipeline/batteryDivision.js').AutoSlack|null} [c.autoSlack] a folga
 *   por voo, ou o lado máximo, que a «Bateria» aplicou sozinha (#228, #262)
 * @param {{reachM: number, zones: number, noAreas: boolean}|null} [c.smartOblique] a oblíqua
 *   inteligente (smartObliqueInput)
 * @returns {Array<{level: 'block'|'warn'|'info', code: string, params: object}>}
 */
export function preflightArea(c) {
  const out = []
  const plan = c.plan ?? null
  // as zonas a não sobrevoar tapam a área toda: é isso, e não uma área por definir
  if (c.noFly?.goneBy?.length)
    return [
      item('block', 'nofly-area-gone', {
        zones: zoneNames(c.noFly.goneBy),
        margin: round1(c.noFly.marginM),
        strip: round1(c.noFly.stripM),
      }),
    ]
  if (!plan) return [item('block', 'no-plan')]
  if (plan.error) return [CELL_ERRORS[plan.error]?.(plan) ?? planErrorItem(c, plan)]

  const tf = Boolean(c.terrainFollow?.enabled)
  const tfOk = tf && c.terrainResult && !c.terrainResult.error
  const noTerrain = terrainRouteItems(c)
  out.push(...noTerrain, ...terrainDoubtItems(c))
  if (noTerrain.length > 0) {
    // o bloqueio do relevo em falta já diz tudo
  } else if (tf && !c.terrainCovers) {
    // sem relevo o KMZ sairia com alturas planas, sem nenhum aviso
    out.push(item('block', 'terrain-not-loaded'))
  } else if (tf && c.terrainResult?.error) {
    out.push(item('block', 'terrain-error', { msg: String(c.terrainResult.error) }))
  }
  out.push(...smartObliqueItems(c, tf))
  out.push(...photoPassUnverified(c))

  // waypoints por rota exportada: a missão inteira ou o maior bloco
  const blocks = Array.isArray(c.blocks) && c.blocks.length > 0 ? c.blocks : null
  const flown = flownRoutes(blocks, c.terrainResult)
  let n
  if (tfOk) {
    const b3 = Array.isArray(c.terrainResult.blocks3) ? c.terrainResult.blocks3 : null
    n = b3 && b3.length > 0 ? Math.max(...b3.map(wpCount)) : wpCount(c.terrainResult)
  } else {
    n = blocks ? Math.max(...blocks.map(wpCount)) : wpCount(plan)
  }
  if (n > WPML_MAX_WAYPOINTS)
    out.push(item('block', 'too-many-waypoints', { n, max: WPML_MAX_WAYPOINTS }))
  else if (n > WAYPOINT_SOFT_LIMIT) out.push(item('warn', 'waypoints-many', { n }))
  out.push(...speedItems(c))

  if (c.aglWarn)
    out.push(item('warn', 'agl-cap', { cap: c.aglWarn.cap, worst: worstAglShown(c.aglWarn) }))
  out.push(...shutterItems(c), ...shortLineItems(c, plan))

  // alturas elipsoidais no MDT: as diferencas continuam certas, mas a cota
  // do ponto de descolagem que o operador compara com o mapa nao e a mesma
  if (tfOk && c.terrainDatum?.kind === 'ellipsoidal') {
    out.push(item('warn', 'terrain-datum-ellipsoidal', { model: c.terrainDatum.model ?? '' }))
  }

  // incerteza propagada: sobreposicao no pior caso abaixo do minimo habitual
  const u = c.uncertainty
  if (u?.belowMinimum) {
    out.push(
      item('warn', 'overlap-uncertain', {
        front: u.front ? Math.round(u.front[0]) : '-',
        side: u.side ? Math.round(u.side[0]) : '-',
        mode: u.inputs?.mode === 'rtk' ? 'RTK' : 'GNSS',
      }),
    )
  }
  out.push(...lidarCoverageItems(c))
  out.push(...blurItems(c))
  out.push(...routeItems(c))

  const usable = usableBatteryMin(c.batteryMin, c.reservePct)
  if (c.baseLayout?.hasBases && blocks) {
    // bases múltiplas: bateria, alcance visual e zona bloco a bloco, e o
    // relevo entre o operador e o drone
    out.push(...blockBaseItems(c, usable))
    out.push(...viewshedItems(c))
  } else if (c.refZone?.zone) {
    // rota única: a zona da base de referência
    out.push(...zoneItems(c.refZone.label, c.refZone.zone))
  }
  if (c.baseLayout?.hasBases && blocks) {
    // (a bateria já foi vista bloco a bloco, com o trânsito de cada base)
  } else if (usable != null) {
    if (blocks) {
      for (const b of blocks) {
        const min = ((b.timeS ?? 0) + offRouteS(c, b.selfTransitS ?? b.transitS ?? 0)) / 60
        if (!(min > usable)) continue
        // o rótulo do voo, o mesmo do mapa e do ficheiro (M3-U4)
        const flight = c.blockFlightLabels?.[b.id] ?? String(b.id)
        out.push(
          b.calibrationOnly
            ? calibrationOverTime({ flight, id: b.id }, min, usable)
            : item('warn', c.grid ? 'battery-block-grid' : 'battery-block', {
                flight,
                id: b.id,
                min: round1(min),
                usable: round1(usable),
              }),
        )
      }
    } else if (Number.isFinite(plan.stats?.flightTimeS)) {
      const min = (plan.stats.flightTimeS + offRouteS(c, singleTransitS(c, plan))) / 60
      if (min > usable)
        out.push(item('warn', 'battery', { min: round1(min), usable: round1(usable) }))
    }
  }

  out.push(...groundItems(c, usable))
  out.push(...transitItems(c))
  out.push(...noBaseItems(c))
  out.push(...vlosNoBaseItems(c, plan, flown))
  out.push(...calibrationSightItems(c, flown))
  out.push(...calibrationFileItems(c, usable))
  // a folga, ou o lado, que a divisão aplicou sozinha não é um problema: é uma nota
  // (#228, #262)
  if (c.autoSlack)
    out.push(
      item('info', c.autoSlack.sideM == null ? 'battery-slack-auto' : 'battery-side-auto', {
        pct: c.autoSlack.pct,
        m: c.autoSlack.sideM,
        asked: c.autoSlack.askedPct,
        n: c.autoSlack.flights,
        before: c.autoSlack.flightsBefore,
      }),
    )
  out.push(...openCategoryItems(c))
  out.push(...unverifiedItems(c))
  out.push(...wpmlVersionItems(c))
  out.push(...customEnumItems(c))
  out.push(...pairItems(c))
  out.push(...pointCloudItems(c))
  // sem relevo as ligações e os trânsitos ainda não contornam nada: que cruzem uma zona
  // não é um problema do plano, e o bloqueio do relevo já diz o que falta
  const relief =
    noTerrain.length === 0 && (!tf || Boolean(c.terrainCovers && !c.terrainResult?.error))
  out.push(...takeoffItems(c))
  out.push(...noFlyItems(c, tf, relief))
  if (c.partsLeftOut > 0) out.push(item('info', 'area-parts-left', { n: c.partsLeftOut }))
  if (c.flownOutside?.length)
    out.push(item('info', 'flown-outside', { flights: c.flownOutside.join(', ') }))
  out.push(...magnetometerItems(c, tf))
  out.push(...lidarRangeItems(c))
  out.push(heightsItem(c))
  return out
}

/**
 * Preflight dos outros modos (fachada, órbita, corredor, circular): plano
 * válido, limite de waypoints, bateria e a mesma nota sobre as alturas. O
 * `terrainRoute` bloqueia sem relevo sobre a rota, em todos os modos. O
 * corredor passa ainda `photoMode` e `waypointStops`, para o aviso da foto
 * sem paragem; o corredor e o circular passam `terrainFollow`,
 * `terrainCovers` e `terrainResult` (bloqueio sem relevo) e `reference`,
 * `basePoint` e `baseDistance` (verificações da base e da cota assumida).
 * A fachada passa `faceClearance` ({ok, passes, minClearanceM}, checkFaceClearance)
 * e `faceDsmLoaded`; o corredor `corridorDropped` (passagens sem cobertura). A
 * modo vai em `mode`, para as mensagens que mudam com ele.
 * @param {any} c
 */
export function preflightPlan(c) {
  const out = []
  const plan = c.plan ?? null
  if (!plan) return [item('block', 'no-plan')]
  if (plan.error) return [planErrorItem(c, plan)]
  // Fachada: a folga ao DSM que o painel verifica (M3-U1) — o corredor de
  // voo a cortar a superfície bloqueia; sem DSM local a verificação não é
  // possível, e fica o aviso. Corredor: passagens sem cobertura (aviso).
  // descolagem numa base que não se consegue medir no relevo (ou que já não
  // existe): as alturas sairiam relativas a uma cota desconhecida
  // (takeoff-base-missing, takeoff-terrain-missing, takeoff-ref-outside-terrain)
  if (c.takeoffRef?.error)
    out.push(
      item('block', `takeoff-${c.takeoffRef.error}`, { base: c.takeoffRef.base?.label ?? '' }),
    )
  // com o alvo mais baixo do que a base, a rota toda pode ficar abaixo dela: a exportação
  // recusa o ficheiro, que pede uma altura positiva
  const topM = c.takeoffRef?.base ? nominalHeightM(planForTakeoff(plan, c.takeoffRef)) : null
  if (topM != null && topM <= 0)
    out.push(item('block', 'takeoff-above-route', { base: c.takeoffRef.base.label ?? '', h: topM }))
  if (c.faceDsmLoaded === false) out.push(item('warn', 'face-unverified'))
  if (c.faceClearance && c.faceClearance.ok === false)
    out.push(
      item('block', 'face-clearance', {
        passes: (c.faceClearance.passes ?? []).join(', '),
        min: c.faceClearance.minClearanceM,
      }),
    )
  // parede que nenhuma fotografia vê, num canto para dentro
  const unseenM = c.faceUnseenM
  if (unseenM >= FACE_UNSEEN_WARN_M)
    out.push(item('warn', 'face-uncovered', { m: Math.ceil(unseenM) }))
  if (c.corridorDropped > 0) out.push(item('warn', 'corridor-uncovered', { n: c.corridorDropped }))
  // Seguimento de terreno pedido (corredor, circular) sem relevo que cubra a
  // rota: o KMZ sairia com alturas planas, sem nenhum aviso. Os modos que não
  // o suportam não passam `terrainFollow`.
  const noTerrain = terrainRouteItems(c)
  out.push(...noTerrain, ...terrainDoubtItems(c))
  if (c.terrainFollow?.enabled && noTerrain.length === 0) {
    if (!c.terrainCovers) out.push(item('block', 'terrain-not-loaded'))
    else if (c.terrainResult?.error)
      out.push(item('block', 'terrain-error', { msg: String(c.terrainResult.error) }))
  }
  // por ficheiro, como o comando os importa: em vários voos, o maior deles
  const n = c.flightRoutes?.length > 1 ? Math.max(...c.flightRoutes.map(wpCount)) : wpCount(plan)
  if (n > WPML_MAX_WAYPOINTS)
    out.push(item('block', 'too-many-waypoints', { n, max: WPML_MAX_WAYPOINTS }))
  else if (n > WAYPOINT_SOFT_LIMIT) out.push(item('warn', 'waypoints-many', { n }))
  out.push(...speedItems(c))
  if (c.aglWarn)
    out.push(item('warn', 'agl-cap', { cap: c.aglWarn.cap, worst: worstAglShown(c.aglWarn) }))
  out.push(...shutterItems(c), ...blurItems(c))
  const usable = usableBatteryMin(c.batteryMin, c.reservePct)
  if (usable != null && Number.isFinite(plan.stats?.flightTimeS)) {
    // com o trânsito de ida e volta, como a área (o corredor e o circular
    // contavam só o voo); o corredor partido em voos conta o pior voo com o
    // trânsito da sua base (`worstFlightS`), ou o mais longo
    const flightS = Number.isFinite(plan.stats.longestFlightS)
      ? plan.stats.longestFlightS
      : plan.stats.flightTimeS
    const min = Number.isFinite(c.worstFlightS)
      ? c.worstFlightS / 60
      : (flightS + routeTransitS(c)) / 60
    // um KMZ por nível só resolve se o nível mais longo couber no seu
    const levelMin = (c.worstLevel?.timeS ?? 0) / 60
    if (levelMin > usable)
      out.push(
        item('warn', 'battery-orbit-level', {
          min: round1(min),
          usable: round1(usable),
          level: c.worstLevel.level,
          levelMin: round1(levelMin),
        }),
      )
    else if (min > usable)
      out.push(
        item('warn', BATTERY_CODES[c.mode] ?? 'battery', {
          min: round1(min),
          usable: round1(usable),
        }),
      )
  }
  out.push(...photoPassUnverified(c))
  out.push(...routeItems(c))
  out.push(...groundItems(c, usable))
  out.push(...transitItems(c), ...levelTransitItems(c), ...modeVlosNoBaseItems(c, plan))
  // os modos com cota de referência própria (corredor, circular) dizem o que
  // se assume sem base, como a área
  if ('reference' in c) out.push(...noBaseItems(c))
  if (c.refZone?.zone) out.push(...zoneItems(c.refZone.label, c.refZone.zone))
  out.push(...openCategoryItems(c))
  out.push(...unverifiedItems(c))
  out.push(...wpmlVersionItems(c))
  out.push(...customEnumItems(c))
  out.push(...pairItems(c))
  out.push(...pointCloudItems(c))
  out.push(...takeoffItems(c))
  out.push(...noFlyItems(c, true))
  out.push(...magnetometerItems(c, true))
  out.push(heightsItem(c))
  return out
}

/**
 * Nota, e só nota, quando a rota passa os 120 m acima do solo: a altura é
 * decisão operacional (categoria específica, autorização), a aplicação não
 * corta nem bloqueia. `c.aglMaxM` é a maior altura acima do solo da rota
 * exportada, sobre o relevo; `c.rthHeightM` a altura de regresso (a maior,
 * com vários voos) que o KMZ escreve.
 */
/**
 * Com `enums` (a P1 e o Mapper+ do M300: observedPayloadEnums,
 * src/data/validation.js) os códigos do payload vêm de ficheiros escritos pelo
 * Pilot 2, e a página de suporte de produtos do Cloud API não os lista
 * (VALIDACAO §5.4, com a alternativa se o comando recusar o KMZ). O primeiro
 * voo de uma combinação já não dá aviso nem nota.
 */
function unverifiedItems(c) {
  if (!c.unverified?.enums) return []
  return [
    item('info', 'unverified-combo-enums', {
      aircraft: c.unverified.aircraft ?? '',
      payload: c.unverified.payload ?? '',
      enums: c.unverified.enums,
    }),
  ]
}

/**
 * O par aeronave + payload (payloadPair, src/data/drones.js):
 *  - bloqueio quando os enums do par não se conhecem;
 *  - com uma câmara de substituição (o magnetómetro R3, que a DJI não
 *    lista), uma nota com o que o KMZ declara.
 */
function pairItems(c) {
  const p = c.pair
  if (!p) return []
  const who = { aircraft: p.aircraft ?? '', payload: p.payload ?? '' }
  if (p.focus) return [item(p.focus === 'unset' ? 'warn' : 'info', `p1-focus-${p.focus}`)]
  if (p.blocked) return [item('block', 'pair-blocked', who)]
  if (!p.standIn) return []
  return [item('info', 'standin-flown', { ...who, standIn: p.standIn })]
}

/**
 * Levantamento com magnetómetro (`c.magnetometer`, só com esse sensor):
 *  - sem seguimento de terreno, bloqueio — a grandeza que interessa é a
 *    distância às fontes, e uma rota plana sobre relevo não a mantém;
 *  - linhas com o núcleo mais curto do que dois prolongamentos, aviso — o
 *    que sobra do corte do processamento é menos do que o que se cortou;
 *  - e uma nota com o modelo de tempo que deu os minutos da missão.
 * Fora da área (`unsupportedMode`) é um bloqueio: os perfis ficam para
 * depois, e os outros modos são da câmara.
 */
/** O que se diz das zonas: a distância garantida, por garantir, ou nenhuma tira linhas à área. */
const zonesCode = (z) =>
  !distanceHeld(z) ? 'nofly-zones-unheld' : z.cuts === 0 ? 'nofly-zones-away' : 'nofly-zones'

/**
 * Zonas a não sobrevoar (#86): a rota que ainda cruza uma zona bloqueia a
 * exportação (sem seguimento de terreno as ligações não a contornam). O
 * trânsito de e para a base, na área, em noFlyTransitItems; nos outros modos
 * ninguém o contorna, e fica como aviso.
 */
function noFlyItems(c, tf, relief = true) {
  const z = c.noFly
  if (!z || !(z.zones > 0)) return []
  const out = []
  const where = (p) => (p ? { lat: p[1].toFixed(5), lon: p[0].toFixed(5) } : { lat: '', lon: '' })
  const waiting = !z.checkOnly && !relief
  if (waiting) {
    // (só com o relevo se sabe por onde a rota vai)
  } else if (z.crossings > 0)
    out.push(
      item(
        'block',
        z.checkOnly ? 'nofly-crossed-mode' : tf ? 'nofly-crossed' : 'nofly-crossed-flat',
        {
          n: z.crossings,
          ...where(z.at),
          flight: z.flight ?? '1',
        },
      ),
    )
  else if (z.curves > 0)
    out.push(item('block', 'nofly-curve', { ...where(z.at), flight: z.flight ?? '1' }))
  // a figura de calibração não se desvia das zonas: só mudá-la de sítio ou de tamanho a tira
  if (z.figure?.crosses) out.push(item('block', 'nofly-crossed-cal', where(z.figure.at)))
  else if (z.figure?.near)
    out.push(
      item('warn', 'nofly-near-cal', {
        m: round1(z.figure.near.distM),
        margin: round1(z.marginM),
        ...where(z.figure.near.at),
      }),
    )
  // a menos da distância pedida, sem a cruzar (#139): avisa. Só por causa de uma curva, é
  // porque nenhum contorno a evita; a curva que entra mesmo na zona bloqueou acima
  const cut = Boolean(z.near?.curve) && !z.checkOnly && !(z.crossings > 0)
  if (z.near && !waiting && !(cut && z.curves > 0))
    out.push(
      item('warn', nearCode(z, cut), {
        m: round1(z.near.distM),
        margin: round1(z.marginM),
        ...where(z.near.at),
        flight: z.near.flight ?? '1',
      }),
    )
  // cortada pelo contorno num projecto que não guardou a forma inteira (cutZones.js)
  if (z.cutUnknown?.length)
    out.push(item('warn', 'nofly-zone-cut', { zones: zoneNames(z.cutUnknown) }))
  if (z.checkOnly) {
    if (z.transit > 0) out.push(item('warn', 'nofly-transit-mode', { n: z.transit }))
    if (z.transitNear)
      out.push(
        item('warn', 'nofly-transit-near-mode', {
          m: round1(z.transitNear.distM),
          margin: round1(z.marginM),
        }),
      )
    if (z.transitUnknown) out.push(item('warn', 'nofly-no-base'))
    out.push(item('info', 'nofly-zones-checked', { n: z.zones, margin: round1(z.marginM) }))
    return out
  }
  out.push(...noFlyTransitItems(c, tf, relief))
  if (z.flown?.length) out.push(item('info', 'nofly-flown', { flights: z.flown.join(', ') }))
  if (z.lostHa > NO_FLY_LOST_HA)
    out.push(item('warn', 'nofly-area-lost', { ha: z.lostHa.toFixed(2) }))
  out.push(
    item('info', zonesCode(z), {
      n: z.zones,
      margin: round1(z.marginM),
      strip: round1(z.stripM),
    }),
  )
  return out
}

/**
 * Uma rota só com várias bases marcadas (takeoffAmong): de qual se descola, e um aviso por
 * cada uma das outras de onde a ida ou a volta não respeita as zonas a não sobrevoar.
 */
function takeoffItems(c) {
  const t = c.takeoff
  if (!t) return []
  const said = { base: t.base, others: t.others.join(', ') }
  return [
    ...t.unsafe.map((u) =>
      u.crosses
        ? item('warn', 'takeoff-other-crosses', { base: t.base, other: u.base })
        : item('warn', 'takeoff-other-near', {
            base: t.base,
            other: u.base,
            m: round1(u.m),
            margin: round1(c.noFly?.marginM ?? 0),
          }),
    ),
    item('info', t.others.length > 1 ? 'takeoff-base' : 'takeoff-base-one', said),
  ]
}

const nearCode = (z, cut) =>
  z.checkOnly ? 'nofly-near-mode' : cut ? 'nofly-curve-near' : 'nofly-near'

/**
 * A rota fica mesmo à distância pedida de todas as zonas: sem isto a nota não o diz ao
 * lado do aviso que diz o contrário.
 */
const distanceHeld = (z) =>
  !z.near &&
  !z.figure?.crosses &&
  !z.figure?.near &&
  !(z.crossings > 0 || z.curves > 0 || z.cutUnknown?.length) &&
  !(z.transits ?? []).some((t) => t.problem && t.problem !== 'no-base')

/**
 * O trânsito entre a base e a rota e as zonas a não sobrevoar (#279, transitDetour.js):
 *  - bloqueio quando não há por onde contornar: a base está dentro de uma zona, a menos da
 *    distância pedida dela ou numa reentrância sem saída, nenhum caminho serve, ou falta o seguimento de terreno, que dá as
 *    alturas aos pontos do contorno;
 *  - aviso com o raio a que se pode descolar da marca (a aeronave vai a direito de onde
 *    descola), e sem base marcada, quando não se sabe por onde vai;
 *  - nota com o que nenhuma rota garante: o regresso a meio do voo é a direito.
 */
function noFlyTransitItems(c, tf, relief) {
  const all = c.noFly.transits ?? []
  const out = []
  const margin = round1(c.noFly.marginM)
  const flights = (list) => [...new Set(list.map((t) => t.flight))].join(', ')
  const byBase = (list) =>
    [...new Set(list.map((t) => t.baseLabel))].map(
      (base) => /** @type {const} */ ([base, list.filter((t) => t.baseLabel === base)]),
    )
  // (o ponto de calibração não é uma base: o que o tira da zona é mudá-lo)
  const inside = all.filter((t) => t.problem === 'inside')
  const near = all.filter((t) => t.problem === 'base' && t.baseLabel)
  // dentro da zona, baixar a distância não resolve: só mudar a base, ou a zona
  for (const [base, list] of byBase(inside.filter((t) => t.baseLabel)))
    out.push(item('block', 'nofly-transit-inside', { base, flights: flights(list) }))
  if (inside.some((t) => !t.baseLabel)) out.push(item('block', 'nofly-transit-cal'))
  for (const [base, list] of byBase(near))
    out.push(item('block', 'nofly-transit-base', { base, margin, flights: flights(list) }))
  // numa reentrância que a distância pedida fecha: a maior com que há saída
  const closed = all.filter((t) => t.problem === 'closed' && t.baseLabel)
  for (const [base, list] of byBase(closed))
    out.push(
      item('block', 'nofly-transit-closed', {
        base,
        margin,
        max: Math.min(...list.map((t) => t.maxM)),
        flights: flights(list),
      }),
    )
  const stuck = all.filter(
    (t) => t.problem === 'path' || (['base', 'closed'].includes(t.problem) && !t.baseLabel),
  )
  if (stuck.length && relief)
    out.push(item('block', 'nofly-transit-path', { margin, flights: flights(stuck) }))
  // com o seguimento ligado e sem relevo, o que falta já bloqueia
  const flat = tf ? [] : all.filter((t) => t.problem === 'flat')
  if (flat.length && relief)
    out.push(item('block', 'nofly-transit-flat', { flights: flights(flat) }))
  const close = all.filter((t) => !t.problem && takeoffNear(t))
  for (const [base, list] of byBase(close))
    out.push(item('warn', 'nofly-transit-zone', takeoffParams(base, list, margin)))
  if (all.some((t) => t.problem === 'no-base')) out.push(item('warn', 'nofly-no-base'))
  const back = all.filter(
    (t) => t.returnCrosses && !['inside', 'base', 'closed'].includes(t.problem),
  )
  if (back.length)
    out.push(
      item('info', 'nofly-rth', {
        flights: flights(back),
        rth: Number.isFinite(c.rthHeightM) ? Math.round(c.rthHeightM) : '—',
      }),
    )
  return out
}

/** Só se pode descolar mais perto da marca do que a zona de descolagem deixa. */
const takeoffNear = (t) => t.clearM < t.radiusM - TAKEOFF_RADIUS_TOL_M

const takeoffParams = (base, list, margin) => ({
  base,
  margin,
  // (a recta da própria marca respeita sempre a distância)
  r: Math.max(1, Math.floor(Math.min(...list.map((t) => t.clearM)))),
  req: Math.round(list[0].radiusM),
})

function magnetometerItems(c, tf) {
  const m = c.magnetometer
  if (!m) return []
  if (m.unsupportedMode) return [item('block', 'mag-mode-unsupported')]
  const out = []
  if (!tf) out.push(item('block', 'mag-needs-terrain-follow'))
  // a baixa altura segue-se um MDS: o relevo global não chega, na resolução e
  // no erro, e um MDT não tem árvores nem linhas eléctricas (#157)
  const low = { h: fileNumber(m.altitudeM), min: COARSE_TERRAIN_MIN_AGL_M }
  if (c.terrainRoute?.covered && m.altitudeM < COARSE_TERRAIN_MIN_AGL_M) {
    if (c.terrainRoute.source !== 'file') out.push(item('info', 'mag-coarse-terrain', low))
    else if (c.terrainRoute.surface !== 'dsm') out.push(item('info', 'mag-bare-terrain', low))
  }
  const calM = m.calibration?.on && m.calibration.placed ? m.calibration.distanceM : null
  if (calM > CAL_FAR_M)
    out.push(
      item(c.vlosM > 0 && calM > c.vlosM ? 'block' : 'warn', 'mag-cal-far', {
        km: (calM / 1000).toFixed(1),
      }),
    )
  if (m.shortLines > 0)
    out.push(
      item('warn', 'mag-short-lines', {
        n: m.shortLines,
        over: round1(m.overshootM),
        min: round1(2 * m.overshootM),
      }),
    )
  if (m.speed > MAG_VALIDATED_SPEED + 1e-9)
    out.push(
      item('warn', 'mag-speed-unvalidated', { v: fileNumber(m.speed), max: MAG_VALIDATED_SPEED }),
    )
  if (m.crossingHeights?.n > 0)
    out.push(
      item('warn', 'mag-crossing-height', {
        n: m.crossingHeights.n,
        total: m.crossingHeights.total,
        m: round1(m.crossingHeights.maxM),
      }),
    )
  if (tf && m.toleranceM != null)
    out.push(
      item('info', 'mag-tolerance', {
        tol: round1(m.toleranceM),
        asked: round1(m.toleranceAskedM),
      }),
    )
  out.push(...magDesignItems(m))
  out.push(
    item('info', 'mag-time-model', {
      over: round1(m.overshootM),
      cut: round1(m.cutS),
      turn: Math.round(m.lineChangeS),
      fixed: round1(m.overheadMin),
    }),
  )
  return out
}

/** O aviso de voos por ligar onde a sobreposição entre voos não entra (overlapUnused). */
const UNLINKED_CODES = {
  cells: 'mag-flights-unlinked-cells',
  kept: 'mag-flights-unlinked-kept',
  area: 'mag-flights-unlinked-area',
  grid: 'mag-flights-unlinked-grid',
}

/** Onde ela entra: com as duas ligações activas, o texto não pode mandar activá-las. */
const unlinkedCode = (m) =>
  m.controlEvery > 0 && m.overlapLines > 0 ? 'mag-flights-unlinked-active' : 'mag-flights-unlinked'

/**
 * Desenho do levantamento magnético (só com `m.altitudeM`): os critérios
 * de Reid (1980) para a razão espaçamento / altura, o objectivo pedido, a
 * fonte mais pequena de interesse, a direcção das linhas face às
 * estruturas, as linhas de controlo, o que liga voos diferentes e a margem.
 * Tudo avisos e notas: a decisão é de quem desenha o levantamento.
 */
function magDesignItems(m) {
  const a = magAssessment({ altitudeM: m.altitudeM, spacingM: m.spacingM })
  if (!a) return []
  const out = []
  const said = {
    s: round1(m.spacingM),
    h: fileNumber(m.altitudeM),
    r: Math.round(a.ratio * 100) / 100,
  }
  // o máximo é o do objectivo, também acima de 2 × a altura: é o que o botão põe, e arredonda
  // para baixo, para o valor da frase tirar o aviso
  const max = (objective, k) =>
    magMaxSpacingM({ objective, altitudeM: m.altitudeM }) ?? round1(k * m.altitudeM)
  if (m.objective === 'derivatives' && !a.derivatives)
    out.push(item('warn', 'mag-objective-derivatives', { ...said, max: max('derivatives', 1) }))
  else if (m.objective === 'modelling' && !a.modelling)
    out.push(item('warn', 'mag-objective-modelling', { ...said, max: max('modelling', 0.5) }))
  else if (!a.map) out.push(item('warn', 'mag-reid-over', { ...said, max: max('map', 2) }))
  if (a.map)
    out.push(
      item(
        'info',
        a.modelling
          ? 'mag-reid-modelling'
          : a.derivatives
            ? 'mag-reid-derivatives'
            : 'mag-reid-map',
        said,
      ),
    )
  // o critério do mapa evita a sobreposição de espectros, não garante que uma
  // linha passe por cima de cada fonte
  if (m.minSourceM > 0 && m.spacingM > m.minSourceM)
    out.push(item('info', 'mag-source-between', { s: said.s, src: round1(m.minSourceM) }))
  if (m.surveyRows > 0 && m.surveyRows < MAG_MIN_ROWS)
    out.push(item('warn', 'mag-few-lines', { n: m.surveyRows, min: MAG_MIN_ROWS }))
  if (m.minSourceM > 0 && m.altitudeM > m.minSourceM)
    out.push(item('warn', 'mag-source-lost', { h: said.h, src: round1(m.minSourceM) }))
  if (m.strikeOn && m.angleToStrike < MIN_STRIKE_ANGLE_DEG)
    out.push(item('warn', 'mag-lines-oblique', { ang: Math.round(m.angleToStrike) }))
  if (!(m.controlEvery > 0)) out.push(item('warn', 'mag-no-control'))
  // linhas que as linhas de controlo cruzam menos de duas vezes (#91)
  else if (m.underCrossed > 0)
    out.push(
      item(
        'warn',
        // muitas não são as pontas do contorno: é o controlo que está largo
        m.underCrossed > CONTROL_FEW_FRAC * m.surveyLines ? 'mag-control-wide' : 'mag-control-few',
        { n: m.underCrossed, total: m.surveyLines },
      ),
    )
  if (m.bareFlights?.length)
    out.push(item('warn', 'mag-flight-no-control', { flights: m.bareFlights.join(', ') }))
  if (m.flightGroups > 1)
    out.push(
      item('warn', UNLINKED_CODES[m.noOverlap] ?? unlinkedCode(m), {
        n: m.flights,
        groups: m.flightGroups,
      }),
    )
  if (m.reciprocal === 'missing')
    out.push(item('warn', m.asFlown ? 'mag-reciprocal-kept' : 'mag-reciprocal-missing'))
  if (m.reciprocal === 'split') out.push(item('warn', 'mag-reciprocal-split'))
  if (!m.reciprocal && m.reciprocalFlight)
    out.push(item('info', 'mag-reciprocal-flight', { flight: m.reciprocalFlight }))
  if (!m.margin) out.push(item('info', 'mag-edge'))
  // voo de calibração: pedido sem ponto, pedido numa missão em células sem bases
  // (onde não entra) ou na divisão de uma versão anterior, ou no plano
  const cal = m.calibration
  if (cal?.on && !cal.placed) out.push(item('warn', 'mag-cal-unplaced'))
  else if (cal?.on && !cal.applied) {
    if (cal.planned !== false) out.push(item('warn', m.asFlown ? 'mag-cal-kept' : 'mag-cal-cells'))
  } else if (cal?.on) {
    const figure = { side: round1(cal.sideM), h: fileNumber(cal.heightM) }
    out.push(cal.apart ? item('info', 'mag-cal-apart', figure) : item('info', 'mag-cal', figure))
    // com o ponto longe das linhas, a figura não cabe à vista com nenhuma
    if (cal.alone) out.push(item('warn', 'mag-cal-alone'))
  }
  return out
}

/**
 * O que o LiDAR varre sobre o relevo (#175, lidarCoverage.js): chão por varrer
 * dentro da área bloqueia, entre linhas ou só na orla; sem falhas, a
 * sobreposição lateral abaixo do mínimo no pior ponto avisa, e diz-se a orla que
 * se tolera por varrer: numa nota acima de 1 % da área, num aviso a partir de 5 %.
 */
function lidarCoverageItems(c) {
  const v = c.lidarCoverage
  const left =
    v && !v.gap && v.edgeM2 > EDGE_LEFT_NOTE_FRAC * v.areaM2
      ? [
          item(v.edgeLow ? 'warn' : 'info', v.edgeLow ? 'lidar-edge-low' : 'lidar-edge-left', {
            ha: (v.edgeM2 / 10000).toFixed(2),
            pct: ((100 * v.edgeM2) / v.areaM2).toFixed(1),
          }),
        ]
      : []
  if (!v?.gap && !v?.low) return left
  const spot = v.gap ? v.gapAt : v.worst
  const where = {
    lat: spot.at[1].toFixed(5),
    lon: spot.at[0].toFixed(5),
  }
  const agl = Math.round(spot.aglM)
  if (v.low) {
    // o que se pediu e o erro de posição que a conta soma: sem eles, o número
    // contradizia o do campo, também em terreno plano
    const said = {
      ...where,
      agl,
      pct: Math.max(0, Math.floor(v.worst.pct)),
      min: MIN_LIDAR_SIDE_OVERLAP_PCT,
      err: Number((v.errM ?? 0).toFixed(2)),
    }
    return [
      v.asked?.spacingM > 0
        ? item('warn', 'lidar-overlap-low-spacing', { ...said, s: round1(v.asked.spacingM) })
        : item('warn', 'lidar-overlap-low', { ...said, asked: round1(v.asked?.overlapPct ?? 0) }),
      ...left,
    ]
  }
  const m2 = v.innerM2 + v.edgeM2
  const gap = {
    ...where,
    area: m2 < 1000 ? `${Math.round(m2)} m²` : `${(m2 / 10000).toFixed(1)} ha`,
    pct: ((100 * m2) / v.areaM2).toFixed(1),
    w: Math.round(v.gapAt.widthM),
  }
  if (v.inner) return [item('block', 'lidar-gap', { ...gap, agl })]
  // num corte por onde nenhuma linha passa não há altura da rota a dizer
  return [
    spot.aglM == null
      ? item('block', 'lidar-gap-edge-no-line', gap)
      : item('block', 'lidar-gap-edge', { ...gap, agl }),
  ]
}

/**
 * Fotos pedidas mais depressa do que a câmara dispara (photoPace.js). A velocidade baixa
 * sozinha até ela acompanhar, e di-lo uma nota; se nem à mínima chega, avisa com o que se
 * obtém. Com o intervalo da câmara por conhecer a velocidade fica, e o aviso diz as duas
 * saídas. Sem pegada ao longo da rota (órbita, circular) o que se obtém diz-se em metros
 * entre fotos.
 */
function shutterItems(c) {
  if (c.speedLowered) {
    const { v, asked, min } = loweredText(c.speedLowered)
    return [item('info', 'speed-lowered', { v, asked, min })]
  }
  if (!c.triggerWarn) return []
  const { s, min, vmax, v, m, pct } = paceText(c.triggerWarn)
  if (c.triggerWarn.atMin)
    return [
      c.triggerWarn.overlapPct == null
        ? item('warn', 'shutter-min-step', { s, min, v, m })
        : item('warn', 'shutter-min', { s, min, v, m, pct }),
    ]
  return [
    c.triggerWarn.overlapPct == null
      ? item('warn', 'shutter-step', { s, min, vmax, v, m })
      : item('warn', 'shutter', { s, min, vmax, v, pct }),
  ]
}

/**
 * Uma foto por waypoint em linhas curtas entre zonas a não sobrevoar: as fotografias ficam
 * mais juntas do que a câmara dispara. Se o plano inteiro já vai depressa de mais, di-lo o
 * aviso dele (shutterItems).
 */
function shortLineItems(c, plan) {
  const tight = c.triggerWarn ? null : tightPhotoLines(plan, c.minPhotoStepM)
  if (!tight || !(c.speed > 0)) return []
  const s = (m) => m / c.speed
  return [
    item('warn', 'shutter-short-line', {
      n: tight.n,
      s: s(tight.stepM).toFixed(2),
      min: s(c.minPhotoStepM).toFixed(1),
    }),
  ]
}

/** Arrastamento por movimento acima de um pixel a 1/500 s, onde se fotografa em andamento. */
function blurItems(c) {
  const slow = Array.isArray(c.blur)
    ? c.blur.find((b) => Math.abs(b.exposureS - 1 / 500) < 1e-9)
    : null
  if (!(slow?.blurPx > 1)) return []
  return [item('warn', 'blur', { px: slow.blurPx.toFixed(1), cm: slow.blurCm.toFixed(1) })]
}

/** LiDAR com distância mínima de detecção: aviso quando se voa abaixo dela. */
function lidarRangeItems(c) {
  const r = c.lidarRange
  if (!r || !(r.altitudeM < r.minRangeM)) return []
  return [item('warn', 'lidar-too-low', { min: r.minRangeM, alt: fileNumber(r.altitudeM) })]
}

/**
 * Payload (e aeronave) «Personalizado»: o KMZ declara ao Pilot 2 a aeronave
 * e a câmara que o operador escolher, e não há omissão — eram o M300 RTK e
 * a Zenmuse P1, e a missão abria no comando com eles sem ninguém os ter
 * escolhido. Por escolher (ou, num projecto anterior, por confirmar) é um
 * bloqueio; escolhido, uma nota com o que o ficheiro declara.
 */
function customEnumItems(c) {
  const s = c.customEnums
  if (!s) return []
  const names = { aircraft: s.aircraftName ?? '', payload: s.payloadName ?? '' }
  if (s.ok)
    return [
      item(
        'info',
        s.needsAircraft ? 'custom-enums-declared' : 'custom-enums-declared-payload',
        names,
      ),
    ]
  // escrito num projecto anterior à regra, por confirmar
  if (s.aircraftSet && s.payloadSet)
    return [
      item(
        'block',
        s.needsAircraft ? 'custom-enums-confirm' : 'custom-enums-confirm-payload',
        names,
      ),
    ]
  return [item('block', s.needsAircraft ? 'custom-enums-missing' : 'custom-enums-missing-payload')]
}

/**
 * Nota quando o KMZ declara outra versão do WPML que não a 1.0.2: só o
 * namespace muda (os elementos são os da 1.0.2), e nenhum voo a confirmou
 * ainda — a escolha existe para o ensaio de um comando que recuse a 1.0.2.
 */
/**
 * A nuvem de pontos da L3 (#77), exportada como na rota de referência do
 * Pilot 2 (Matrice 400 + L3, WPML 1.0.6):
 *  - bloqueio quando uma definição de aquisição não tem valor confirmado
 *    por um ficheiro (a fronteira da exportação recusa-a também);
 *  - aviso com a calibração do IMU desligada: a DJI recomenda-a, e nenhum
 *    ficheiro de referência a tem desligada;
 *  - aviso quando o KMZ declara outra versão do WPML que não a do ficheiro;
 *  - nota com o que se reproduz e o que fica de fora (a linha de
 *    optimização de elevação que o Pilot 2 acrescenta ao fim).
 */
function pointCloudItems(c) {
  const p = c.pointCloud
  if (!p) return []
  // fora da área não há início e fim de linhas onde mandar gravar (#152)
  if (p.unsupportedMode) return [item('block', 'pointcloud-area-only')]
  if (p.missing.length > 0)
    return [item('block', 'pointcloud-unconfirmed', { settings: p.missing.join(', ') })]
  const out = []
  if (!p.imuCalibration) out.push(item('warn', 'pointcloud-imu-off'))
  if (p.photos?.short) {
    const vmax = Math.floor(p.photos.maxSpeed * 10) / 10
    const said = {
      v: fileNumber(p.photos.speed),
      pct: Math.round(p.photos.overlapPct),
      asked: Math.round(p.photos.askedPct),
    }
    // abaixo do mínimo da aeronave não se propõe uma velocidade (LidarPhotos)
    const min = p.photos.minSpeed ?? 0
    out.push(
      vmax < min
        ? item('warn', 'pointcloud-photo-overlap-min', { ...said, min })
        : item('warn', 'pointcloud-photo-overlap', { ...said, vmax }),
    )
  }
  if (p.wpmlReference && p.wpmlVersion && p.wpmlVersion !== p.wpmlReference)
    out.push(item('warn', 'pointcloud-wpml-version', { v: p.wpmlVersion, ref: p.wpmlReference }))
  out.push(
    p.imuCalibration
      ? item('info', 'pointcloud-reference', { min: round1(p.calibrationS / 60) })
      : item('info', 'pointcloud-reference-continuous'),
  )
  return out
}

function wpmlVersionItems(c) {
  const v = c.wpmlVersion
  const ref = c.wpmlReference
  if (v == null || (ref && v === ref)) return []
  // (a L3 tem o seu próprio aviso, pointcloud-wpml-version)
  if (ref) return c.pointCloud ? [] : [item('warn', 'wpml-version-aircraft', { v, ref })]
  if (v === DEFAULT_WPML_VERSION) return []
  return [item('info', 'wpml-version', { v, base: DEFAULT_WPML_VERSION })]
}

function openCategoryItems(c) {
  const out = []
  const m = c.aglMaxM
  if (Number.isFinite(m) && m > OPEN_CATEGORY_MAX_AGL_M)
    out.push(
      item('info', 'open-category-agl', {
        max: shownOver(m, OPEN_CATEGORY_MAX_AGL_M),
        cap: OPEN_CATEGORY_MAX_AGL_M,
      }),
    )
  // o regresso (RTH) acima dos 120 m passa a categoria aberta junto à base,
  // onde o solo está à cota da descolagem (M3-U3)
  const r = c.rthHeightM
  if (Number.isFinite(r) && r > OPEN_CATEGORY_MAX_AGL_M)
    out.push(
      item('info', 'open-category-rth', {
        rth: shownOver(r, OPEN_CATEGORY_MAX_AGL_M),
        cap: OPEN_CATEGORY_MAX_AGL_M,
      }),
    )
  return out
}

/** Um bloqueio impede a exportação. */
export const hasBlockers = (items) => items.some((i) => i.level === 'block')

/**
 * Contagens por nível, para o resumo: os assuntos, um por código, e não as
 * linhas (nove voos fora da distância VLOS são um aviso). São as entradas de
 * groupPreflight (preflightGroups.js).
 */
export function preflightCounts(items) {
  const c = { block: 0, warn: 0, info: 0 }
  const seen = new Set()
  for (const i of items) {
    const key = `${i.level}:${i.code}`
    if (seen.has(key)) continue
    seen.add(key)
    c[i.level] = (c[i.level] ?? 0) + 1
  }
  return c
}
