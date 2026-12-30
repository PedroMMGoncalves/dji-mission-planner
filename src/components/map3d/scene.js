// Vista 3D: a cena (relevo, rota, fotos, blocos, bases e GCPs), a câmara e o ciclo de render.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  focusBox,
  mercatorN,
  meshSegments,
  orderedBox,
  OUTER_SEGMENTS,
  snapToGrid,
} from '../../utils/scene3d.js'
import { fillTerrainGaps } from '../../utils/terrainGrid.js'
import { M_PER_DEG_LAT, metersPerDegLon } from '../../utils/units.js'
import {
  buildImageryCanvas,
  IMAGERY_PX,
  IMAGERY_PX_FINE,
  IMAGERY_PX_OUTER,
  paintBlocks,
} from './imagery.js'
import { CALIBRATION_COLOR } from '../../mission/calibrationFlight.js'
import { LEGEND_3D, ZONE_3D } from './options.js'

const DEFAULT_REL_HEIGHT = 100 // altura relativa assumida quando não vem no waypoint
const MAX_WP_SPHERES = 2000 // acima disto desenha-se apenas a polilinha
const MAX_PHOTO_SPHERES = 20000 // fotos: acima disto não se desenham

/** Rampa hipsométrica verde → castanho → branco (t em [0,1]). */
const HYPSO_LOW = new THREE.Color('#2f6b3d')
const HYPSO_MID = new THREE.Color('#8a6636')
const HYPSO_HIGH = new THREE.Color('#f1f5f9')
function hypsoColor(t, out) {
  if (t < 0.5) out.copy(HYPSO_LOW).lerp(HYPSO_MID, t * 2)
  else out.copy(HYPSO_MID).lerp(HYPSO_HIGH, (t - 0.5) * 2)
  return out
}

/** Com mais marcas do IMU do que isto, a cena mostra-as sem nome. */
const MAX_IMU_NAMES = 60

/** Etiqueta de texto simples (canvas → Sprite). */
function makeLabelSprite(text, worldHeight, color = '#facc15', ground = 'rgba(2, 6, 23, 0.72)') {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const font = 'bold 44px system-ui, sans-serif'
  ctx.font = font
  canvas.width = Math.min(512, Math.ceil(ctx.measureText(text).width) + 28)
  canvas.height = 64
  // redimensionar o canvas repõe o estado do contexto
  ctx.font = font
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, canvas.width / 2, canvas.height / 2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set((worldHeight * canvas.width) / canvas.height, worldHeight, 1)
  sprite.renderOrder = 10
  return sprite
}

/**
 * Constrói a cena em `hostRef` com o que está em `propsRef` e devolve a limpeza (o corpo do efeito de Map3D).
 * @param {{
 *   hostRef: any,
 *   propsRef: any,
 *   setImagery: (...args: any[]) => any,
 *   setGlError: (...args: any[]) => any,
 *   exagRef: any,
 *   hiddenRef: any,
 *   setPresentLayers: (...args: any[]) => any,
 *   setSceneInfo: (...args: any[]) => any,
 *   apiRef: any,
 * }} o
 */
export function buildScene({
  hostRef,
  propsRef,
  setImagery,
  setGlError,
  exagRef,
  hiddenRef,
  setPresentLayers,
  setSceneInfo,
  apiRef,
}) {
  const host = hostRef.current
  const {
    terrain,
    ring,
    waypoints,
    refElev,
    basePoints,
    breaks,
    pieceColors,
    blocks3d,
    bases3d,
    zones3d,
    calibration,
    imu = [],
    gcps,
    photos,
  } = propsRef.current
  if (!host || !Array.isArray(terrain?.bbox) || typeof terrain.elevationAt !== 'function') return

  setImagery('loading')

  /* --- caixa de pormenor e referencial local ------------------------- */
  // o pormenor é a missão com uma margem, encaixado na grelha do relevo
  // em volta; sem missão, ou com o relevo já recortado por ela, o relevo todo
  const full = orderedBox(terrain.bbox)
  const snap = snapToGrid(
    focusBox(full, [
      ...(Array.isArray(ring) ? ring : []),
      ...(Array.isArray(waypoints) ? waypoints : []),
      ...(Array.isArray(basePoints) ? basePoints : []),
      ...(Array.isArray(photos) ? photos : []),
      ...(Array.isArray(blocks3d) ? blocks3d.flatMap((b) => b?.ring ?? []) : []),
      ...(Array.isArray(bases3d) ? bases3d.map((b) => b?.point) : []),
      ...(Array.isArray(gcps) ? gcps.map((g) => g?.point) : []),
      ...(calibration?.legs.flat() ?? []),
      ...imu.map((m) => m.center),
    ]),
    full,
  )
  const [minLon, minLat, maxLon, maxLat] = snap ? snap.box : full
  const lon0 = (minLon + maxLon) / 2
  const lat0 = (minLat + maxLat) / 2
  const mLon = metersPerDegLon(lat0) || 1
  const toLocal = (p) => [(p[0] - lon0) * mLon, (p[1] - lat0) * M_PER_DEG_LAT]

  const disposables = new Set()
  const track = (r) => {
    disposables.add(r)
    return r
  }

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#020617') // slate-950

  /* --- malha do terreno ---------------------------------------------- */
  const widthM = (maxLon - minLon) * mLon
  const heightM = (maxLat - minLat) * M_PER_DEG_LAT
  const SEGMENTS = meshSegments(Math.max(widthM, heightM))
  const terrainGeo = track(new THREE.PlaneGeometry(widthM, heightM, SEGMENTS, SEGMENTS))
  const posAttr = terrainGeo.attributes.position
  const uvAttr = terrainGeo.attributes.uv
  const vertexCount = posAttr.count
  const terrainZ = new Float32Array(vertexCount) // cotas SEM exagero
  const hasZ = new Uint8Array(vertexCount)

  const nTop = mercatorN(maxLat)
  const nSpan = mercatorN(minLat) - nTop
  const lonSpan = maxLon - minLon || 1
  let sum = 0
  let nKnown = 0
  for (let i = 0; i < vertexCount; i++) {
    const lon = lon0 + posAttr.getX(i) / mLon
    const lat = lat0 + posAttr.getY(i) / M_PER_DEG_LAT
    const raw = terrain.elevationAt(lon, lat)
    if (Number.isFinite(raw)) {
      terrainZ[i] = raw
      hasZ[i] = 1
      sum += raw
      nKnown++
    }
    // UV em Web Mercator, para a textura assentar alinhada com a bbox
    uvAttr.setXY(i, (lon - minLon) / lonSpan, nSpan > 0 ? 1 - (mercatorN(lat) - nTop) / nSpan : 0)
  }
  uvAttr.needsUpdate = true
  fillTerrainGaps(terrainZ, hasZ, SEGMENTS + 1, nKnown > 0 ? sum / nKnown : 0)

  let zMin = Infinity
  let zMax = -Infinity
  for (let i = 0; i < vertexCount; i++) {
    if (terrainZ[i] < zMin) zMin = terrainZ[i]
    if (terrainZ[i] > zMax) zMax = terrainZ[i]
  }
  if (!Number.isFinite(zMin)) {
    zMin = 0
    zMax = 1
  }

  /*
   * Tudo o que "assenta no chão" (contorno da área, base, GCPs, alvo da
   * câmara) lê a MESMA grelha que é desenhada, por interpolação bilinear.
   * Antes usava `terrain.elevationAt` directamente e caía em 0 m onde não
   * houvesse dados — o contorno mergulhava centenas de metros abaixo do
   * relevo, e o alvo da câmara ia para o nível do mar.
   */
  const cellX = widthM / SEGMENTS
  const cellY = heightM / SEGMENTS
  const gridAt = (x, y) => {
    const fx = Math.min(SEGMENTS, Math.max(0, (x + widthM / 2) / cellX))
    const fy = Math.min(SEGMENTS, Math.max(0, (heightM / 2 - y) / cellY))
    const ix = Math.min(SEGMENTS - 1, Math.floor(fx))
    const iy = Math.min(SEGMENTS - 1, Math.floor(fy))
    const tx = fx - ix
    const ty = fy - iy
    const row = SEGMENTS + 1
    const a = terrainZ[iy * row + ix]
    const b = terrainZ[iy * row + ix + 1]
    const c = terrainZ[(iy + 1) * row + ix]
    const d = terrainZ[(iy + 1) * row + ix + 1]
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
  }
  const elevAt = (lon, lat) => gridAt((lon - lon0) * mLon, (lat - lat0) * M_PER_DEG_LAT)

  // Sombreado hipsométrico (também é o plano B se a imagem de satélite falhar)
  const colors = new Float32Array(vertexCount * 3)
  const span = Math.max(1, zMax - zMin)
  const tmpColor = new THREE.Color()
  for (let i = 0; i < vertexCount; i++) {
    hypsoColor((terrainZ[i] - zMin) / span, tmpColor)
    colors[i * 3] = tmpColor.r
    colors[i * 3 + 1] = tmpColor.g
    colors[i * 3 + 2] = tmpColor.b
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  const terrainMat = track(new THREE.MeshLambertMaterial({ vertexColors: true }))
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat)
  // um grupo por camada da legenda (THREE.Group.visible esconde-o inteiro)
  /** @type {Record<string, THREE.Group>} */
  const layer3d = {}
  for (const l of LEGEND_3D) {
    layer3d[l.key] = new THREE.Group()
    scene.add(layer3d[l.key])
  }
  layer3d.terrain.add(terrainMesh)

  /*
   * O relevo em volta: a grelha do relevo inteiro, com um poço no lugar
   * do pormenor. Os vértices de dentro descem abaixo da cota mais baixa
   * do pormenor e os da primeira fila encostam à borda, para a parede do
   * poço ficar a pique: tapa as frestas entre as duas malhas (que não têm
   * os mesmos vértices na borda) sem nunca furar o pormenor.
   */
  let outer = null
  if (snap) {
    const N = OUTER_SEGMENTS
    const fullW = (full[2] - full[0]) * mLon
    const fullH = (full[3] - full[1]) * M_PER_DEG_LAT
    const geo = track(new THREE.PlaneGeometry(fullW, fullH, N, N))
    const pos = geo.attributes.position
    const uv = geo.attributes.uv
    const [offX, offY] = toLocal([(full[0] + full[2]) / 2, (full[1] + full[3]) / 2])
    const z = new Float32Array(pos.count)
    const known = new Uint8Array(pos.count)
    const oTop = mercatorN(full[3])
    const oSpan = mercatorN(full[1]) - oTop
    let oSum = 0
    let oKnown = 0
    for (let i = 0; i < pos.count; i++) {
      const lon = lon0 + (pos.getX(i) + offX) / mLon
      const lat = lat0 + (pos.getY(i) + offY) / M_PER_DEG_LAT
      const raw = terrain.elevationAt(lon, lat)
      if (Number.isFinite(raw)) {
        z[i] = raw
        known[i] = 1
        oSum += raw
        oKnown++
      }
      uv.setXY(
        i,
        (lon - full[0]) / (full[2] - full[0] || 1),
        oSpan > 0 ? 1 - (mercatorN(lat) - oTop) / oSpan : 0,
      )
    }
    uv.needsUpdate = true
    fillTerrainGaps(z, known, N + 1, oKnown > 0 ? oSum / oKnown : zMin)
    const floor = zMin - Math.max(5, Math.max(widthM, heightM) * 0.02)
    const EDGE_M = 0.5
    const xAt = (ix) => -fullW / 2 + (ix * fullW) / N
    const yAt = (iy) => fullH / 2 - (iy * fullH) / N
    const { ix0, ix1, iy0, iy1 } = snap
    for (let iy = iy0 + 1; iy < iy1; iy++) {
      for (let ix = ix0 + 1; ix < ix1; ix++) {
        const i = iy * (N + 1) + ix
        z[i] = floor
        if (ix === ix0 + 1) pos.setX(i, xAt(ix0) + EDGE_M)
        else if (ix === ix1 - 1) pos.setX(i, xAt(ix1) - EDGE_M)
        if (iy === iy0 + 1) pos.setY(i, yAt(iy0) - EDGE_M)
        else if (iy === iy1 - 1) pos.setY(i, yAt(iy1) + EDGE_M)
      }
    }
    const oColors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      hypsoColor(Math.min(1, Math.max(0, (z[i] - zMin) / span)), tmpColor)
      // mais escuro do que o pormenor: é contexto, não a missão
      oColors[i * 3] = tmpColor.r * 0.7
      oColors[i * 3 + 1] = tmpColor.g * 0.7
      oColors[i * 3 + 2] = tmpColor.b * 0.7
    }
    geo.setAttribute('color', new THREE.BufferAttribute(oColors, 3))
    const mat = track(new THREE.MeshLambertMaterial({ vertexColors: true }))
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(offX, offY, 0)
    layer3d.terrain.add(mesh)
    outer = { geo, pos, z, mat }
  }

  /* --- luzes ---------------------------------------------------------- */
  scene.add(new THREE.AmbientLight(0xffffff, 0.6))
  const sun = new THREE.DirectionalLight(0xffffff, 1.0)
  const lightSpan = Math.max(widthM, heightM, 500)
  sun.position.set(-lightSpan, lightSpan, lightSpan * 1.2) // sol a NO
  scene.add(sun)

  /* --- enquadramento (área de interesse) ------------------------------ */
  const wps = Array.isArray(waypoints)
    ? waypoints.filter((w) => Array.isArray(w) && Number.isFinite(w[0]) && Number.isFinite(w[1]))
    : []
  const focus = ring && ring.length >= 3 ? ring : wps.length ? wps : null
  let cx = 0
  let cy = 0
  let extent = Math.max(widthM, heightM, 200)
  if (focus) {
    let ax = Infinity
    let ay = Infinity
    let bx = -Infinity
    let by = -Infinity
    focus.forEach((p) => {
      const [x, y] = toLocal(p)
      ax = Math.min(ax, x)
      ay = Math.min(ay, y)
      bx = Math.max(bx, x)
      by = Math.max(by, y)
    })
    cx = (ax + bx) / 2
    cy = (ay + by) / 2
    extent = Math.max(bx - ax, by - ay, 100)
  }
  const targetZ = elevAt(lon0 + cx / mLon, lat0 + cy / M_PER_DEG_LAT) // sem exagero
  const unit = Math.min(40, Math.max(1.5, extent / 150)) // escala dos marcadores

  /* --- traçado de voo -------------------------------------------------- */
  const known = wps.map((w) => (Number.isFinite(w[2]) ? w[2] : null)).filter((h) => h !== null)
  const defaultHeight = known.length
    ? known.reduce((a, b) => a + b, 0) / known.length
    : DEFAULT_REL_HEIGHT
  const ref = Number.isFinite(refElev) ? refElev : wps.length ? elevAt(wps[0][0], wps[0][1]) : 0

  const pathXY = wps.map(toLocal)
  const pathZ = wps.map((w) => ref + (Number.isFinite(w[2]) ? w[2] : defaultHeight))

  let pathGeo = null
  let wpInstances = null
  let startMarker = null
  let endMarker = null
  const dummy = new THREE.Object3D()

  // os índices onde começa um voo novo (só valem com todos os waypoints válidos)
  const allValid = Array.isArray(waypoints) && wps.length === waypoints.length
  const breakSet = new Set(allValid && Array.isArray(breaks) ? breaks : [])
  const colored = allValid && Array.isArray(pieceColors) && pieceColors.length > 0
  if (wps.length >= 2) {
    pathGeo = track(new THREE.BufferGeometry())
    pathGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wps.length * 3), 3))
    // segmentos i-1 → i, menos os saltos entre voos (não se voam)
    const index = []
    for (let i = 1; i < wps.length; i++) if (!breakSet.has(i)) index.push(i - 1, i)
    pathGeo.setIndex(index)
    if (colored) {
      // cor de cada waypoint: a do voo (troço) a que pertence
      const col = new Float32Array(wps.length * 3)
      const c = new THREE.Color()
      let piece = 0
      for (let i = 0; i < wps.length; i++) {
        if (i > 0 && breakSet.has(i)) piece++
        c.set(pieceColors[piece] || '#22d3ee')
        col[i * 3] = c.r
        col[i * 3 + 1] = c.g
        col[i * 3 + 2] = c.b
      }
      pathGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    }
    const pathMat = track(
      colored
        ? new THREE.LineBasicMaterial({ vertexColors: true })
        : new THREE.LineBasicMaterial({ color: '#22d3ee' }),
    )
    layer3d.route.add(new THREE.LineSegments(pathGeo, pathMat))
    // segundo passe ligeiramente acima, para contraste sobre o relevo
    // (amarelo; com as cores dos voos, branco ténue para não as misturar)
    const glowMat = track(
      new THREE.LineBasicMaterial({
        color: colored ? '#ffffff' : '#fbbf24',
        transparent: true,
        opacity: colored ? 0.25 : 0.55,
      }),
    )
    const glow = new THREE.LineSegments(pathGeo, glowMat)
    glow.position.z = unit * 0.25
    layer3d.route.add(glow)
  }

  if (wps.length > 0 && wps.length <= MAX_WP_SPHERES) {
    const wpGeo = track(new THREE.SphereGeometry(unit * 0.45, 8, 6))
    // com as cores dos voos, o material fica branco e cada esfera leva a sua
    const wpMat = track(new THREE.MeshLambertMaterial({ color: colored ? '#ffffff' : '#22d3ee' }))
    wpInstances = new THREE.InstancedMesh(wpGeo, wpMat, wps.length)
    wpInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    if (colored) {
      const c = new THREE.Color()
      let piece = 0
      for (let i = 0; i < wps.length; i++) {
        if (i > 0 && breakSet.has(i)) piece++
        wpInstances.setColorAt(i, c.set(pieceColors[piece] || '#22d3ee'))
      }
    }
    layer3d.waypoints.add(wpInstances)
  }

  if (wps.length > 0) {
    const markerGeo = track(new THREE.SphereGeometry(unit * 1.1, 16, 12))
    const startMat = track(new THREE.MeshLambertMaterial({ color: '#4ade80' }))
    const endMat = track(new THREE.MeshLambertMaterial({ color: '#ef4444' }))
    startMarker = new THREE.Mesh(markerGeo, startMat)
    endMarker = new THREE.Mesh(markerGeo, endMat)
    layer3d.route.add(startMarker, endMarker)
  }

  /* --- fotos: onde a aeronave dispara, sobre a rota -------------------- */
  // alturas relativas à mesma cota de referência dos waypoints; esferas
  // âmbar um pouco maiores do que as dos waypoints, para que, com foto por
  // waypoint, cada waypoint com foto fique âmbar (os outros ficam como estão)
  const photoList = Array.isArray(photos)
    ? photos.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    : []
  let photoInstances = null
  let photoXY = []
  let photoZ = []
  if (photoList.length > 0 && photoList.length <= MAX_PHOTO_SPHERES) {
    photoXY = photoList.map(toLocal)
    photoZ = photoList.map((p) => ref + (Number.isFinite(p[2]) ? p[2] : defaultHeight))
    const photoGeo = track(new THREE.SphereGeometry(unit * 0.5, 8, 6))
    const photoMat = track(new THREE.MeshLambertMaterial({ color: '#fde68a' }))
    photoInstances = new THREE.InstancedMesh(photoGeo, photoMat, photoList.length)
    photoInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    layer3d.photos.add(photoInstances)
  }

  /* --- a figura de calibração: barras à altura do voo, por cima de tudo --- */
  // { mesh, a, b }: extremos com a cota SEM exagero; fora da missão, a tracejado
  const calBars = []
  const calZ = (p) =>
    Number.isFinite(p[2]) ? ref + p[2] : elevAt(p[0], p[1]) + (calibration?.heightM ?? 0)
  if (calibration) {
    const boxGeo = track(new THREE.BoxGeometry(1, 1, 1))
    const bar = (color, order) =>
      track(new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, ...order }))
    const [halo, core] = [bar('#ffffff', { opacity: 0.9 }), bar(CALIBRATION_COLOR, {})]
    const add = (material, a, b, width, renderOrder) => {
      const mesh = new THREE.Mesh(boxGeo, material)
      mesh.renderOrder = renderOrder
      mesh.userData.width = width
      layer3d.calibration.add(mesh)
      calBars.push({ mesh, a, b })
    }
    for (const leg of calibration.legs) {
      const [a, b] = leg.map((p) => [...toLocal(p), calZ(p)])
      const at = (f) => a.map((v, i) => v + (b[i] - v) * f)
      add(halo, a, b, unit * 0.9, 7)
      const parts = calibration.out ? 5 : 1
      for (let i = 0; i < parts; i++)
        add(core, at((2 * i) / (2 * parts - 1)), at((2 * i + 1) / (2 * parts - 1)), unit * 0.45, 8)
    }
  }

  /* --- linhas drapejadas no terreno (área, blocos, zonas) ------------- */
  // { geo, z }: cotas SEM exagero, reescaladas em applyExaggeration
  const draped = []
  // [x, y, cota do chão] ao longo de um contorno
  const drapedLine = (lonlats) => {
    // densifica cada aresta para a linha acompanhar o relevo
    const closed = [...lonlats, lonlats[0]]
    const pts = []
    for (let i = 0; i < closed.length - 1; i++) {
      const [x0, y0] = toLocal(closed[i])
      const [x1, y1] = toLocal(closed[i + 1])
      const len = Math.hypot(x1 - x0, y1 - y0)
      const steps = Math.max(1, Math.min(400, Math.ceil(len / Math.max(5, extent / 400))))
      for (let k = 0; k < steps; k++) {
        const t = k / steps
        pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
      }
    }
    return pts.map(([x, y]) => [x, y, elevAt(lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT)])
  }
  const drape = (lonlats, color, opacity, liftM = 2, target = layer3d.area) => {
    if (!Array.isArray(lonlats) || lonlats.length < 3) return
    const pts = drapedLine(lonlats)
    const z = new Float32Array(pts.length)
    const pos = new Float32Array(pts.length * 3)
    pts.forEach(([x, y, ground], i) => {
      pos[i * 3] = x
      pos[i * 3 + 1] = y
      z[i] = ground + liftM
    })
    const geo = track(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = track(new THREE.LineBasicMaterial({ color, transparent: true, opacity }))
    target.add(new THREE.LineLoop(geo, mat))
    draped.push({ geo, z })
  }

  // contorno da área
  if (ring && ring.length >= 3) drape(ring, '#ffffff', 0.85)

  // contorno de cada bloco, na cor da sua base
  const blockList = (Array.isArray(blocks3d) ? blocks3d : []).filter(
    (b) => Array.isArray(b?.ring) && b.ring.length >= 3,
  )
  for (const b of blockList) drape(b.ring, b.color || '#22d3ee', 0.95, 3, layer3d.blocks)

  // as zonas de exclusão: o contorno no chão e o número; as de «Não sobrevoar» também com um
  // muro até à altura do voo, que é o que a rota não pode atravessar
  const flownM = pathZ.reduce((m, z, i) => Math.max(m, z - elevAt(wps[i][0], wps[i][1])), 20)
  const zoneList = (Array.isArray(zones3d) ? zones3d : []).filter((z) => z?.ring?.length >= 3)
  for (const { ring: zone, noFly } of zoneList) {
    const color = noFly ? ZONE_3D.noFly : ZONE_3D.survey
    drape(zone, color, 1, 2, layer3d.zones)
    if (!noFly) continue
    const foot = drapedLine(zone)
    const n = foot.length
    const pos = new Float32Array(n * 6)
    const z = new Float32Array(n * 2)
    const index = []
    foot.forEach(([x, y, ground], i) => {
      pos.set([x, y, 0, x, y, 0], i * 6)
      z.set([ground, ground + flownM], i * 2)
      const [a, b] = [i * 2, ((i + 1) % n) * 2]
      index.push(a, b, a + 1, b, b + 1, a + 1)
    })
    const geo = track(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setIndex(index)
    const mat = track(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    layer3d.zones.add(new THREE.Mesh(geo, mat))
    draped.push({ geo, z })
  }

  /* --- objetos ao nível do solo (base, GCPs, etiquetas) ---------------- */
  // { obj, groundZ, lift }: z = groundZ × exagero + lift
  const groundObjects = []

  // as bases do projecto: com rótulo, cor e zona quando vêm do painel,
  // senão só os pontos (âmbar)
  const baseList = Array.isArray(bases3d)
    ? bases3d
    : (basePoints ?? []).map((point) => ({ point, label: null, color: null, radiusM: 0 }))
  for (const base of baseList) {
    const basePoint = base?.point
    if (
      !Array.isArray(basePoint) ||
      !Number.isFinite(basePoint[0]) ||
      !Number.isFinite(basePoint[1])
    )
      continue
    const [bx, by] = toLocal(basePoint)
    const color = base.color || '#f59e0b'
    const group = new THREE.Group()
    const mastGeo = track(new THREE.CylinderGeometry(unit * 0.28, unit * 0.28, unit * 3, 12))
    mastGeo.rotateX(Math.PI / 2) // eixo do cilindro alinhado com Z
    const mat = track(new THREE.MeshLambertMaterial({ color }))
    const mast = new THREE.Mesh(mastGeo, mat)
    mast.position.z = unit * 1.5
    const capGeo = track(new THREE.SphereGeometry(unit * 0.75, 14, 10))
    const cap = new THREE.Mesh(capGeo, mat)
    cap.position.z = unit * 3
    group.add(mast, cap)
    group.position.set(bx, by, 0)
    layer3d.bases.add(group)
    const ground = elevAt(basePoint[0], basePoint[1])
    groundObjects.push({ obj: group, groundZ: ground, lift: unit * 0.4 })
    if (base.label) {
      const sprite = makeLabelSprite(String(base.label), unit * 2.4, color)
      if (sprite) {
        sprite.position.set(bx, by, 0)
        layer3d.bases.add(sprite)
        track(sprite.material.map)
        track(sprite.material)
        groundObjects.push({ obj: sprite, groundZ: ground, lift: unit * 5.2 })
      }
    }
    // zona de descolagem: círculo drapejado com o raio efectivo
    if (Number.isFinite(base.radiusM) && base.radiusM > 0) {
      const mLonB = metersPerDegLon(basePoint[1]) || 1
      const circle = []
      for (let k = 0; k < 48; k++) {
        const a = (2 * Math.PI * k) / 48
        circle.push([
          basePoint[0] + (base.radiusM * Math.sin(a)) / mLonB,
          basePoint[1] + (base.radiusM * Math.cos(a)) / M_PER_DEG_LAT,
        ])
      }
      drape(circle, color, 0.9, 2, layer3d.bases)
    }
  }

  // o número de cada zona, por cima do muro
  for (const { ring: zone, label, noFly } of zoneList) {
    const sprite = makeLabelSprite(
      String(label),
      unit * 3.4,
      noFly ? ZONE_3D.noFly : ZONE_3D.survey,
    )
    if (!sprite) continue
    const xy = zone.map(toLocal)
    const [x, y] = [0, 1].map((k) => xy.reduce((s, p) => s + p[k], 0) / xy.length)
    sprite.position.set(x, y, 0)
    layer3d.zones.add(sprite)
    track(sprite.material.map)
    track(sprite.material)
    groundObjects.push({
      obj: sprite,
      groundZ: elevAt(lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT),
      lift: (noFly ? flownM : 0) + unit * 2.6,
    })
  }

  // rótulo de cada voo no centro do bloco (até 120 blocos)
  if (blockList.length <= 120) {
    for (const b of blockList) {
      if (!b.label || b.label === calibration?.flight) continue
      const open = b.ring
      let sx = 0
      let sy = 0
      for (const p of open) {
        const [x, y] = toLocal(p)
        sx += x
        sy += y
      }
      const x = sx / open.length
      const y = sy / open.length
      const sprite = makeLabelSprite(String(b.label), unit * 1.8, b.color || '#facc15')
      if (!sprite) continue
      sprite.position.set(x, y, 0)
      layer3d.blocks.add(sprite)
      track(sprite.material.map)
      track(sprite.material)
      groundObjects.push({
        obj: sprite,
        groundZ: elevAt(lon0 + x / mLon, lat0 + y / M_PER_DEG_LAT),
        lift: unit * 2.4,
      })
    }
  }

  // o nome da figura, em branco: o contrário dos rótulos dos voos
  if (calibration) {
    const sprite = makeLabelSprite(calibration.name, unit * 4, '#0a0f1c', '#ffffff')
    if (sprite) {
      const [x, y] = toLocal(calibration.center)
      sprite.position.set(x, y, 0)
      sprite.renderOrder = 11
      layer3d.calibration.add(sprite)
      track(sprite.material.map)
      track(sprite.material)
      groundObjects.push({
        obj: sprite,
        groundZ: calZ(calibration.legs[0][0]),
        lift: unit * 10,
      })
    }
  }

  // onde a L3 calibra o IMU: um disco no ponto e um anel no raio que ela não passa, à altura
  // da rota; de muitos voos, sem os nomes
  const imuMat = track(
    new THREE.MeshBasicMaterial({
      ...{ color: CALIBRATION_COLOR, side: THREE.DoubleSide },
      ...{ depthTest: false, transparent: true, opacity: 0.95 },
    }),
  )
  for (const m of imu) {
    const [x, y] = toLocal(m.center)
    const groundZ = Number.isFinite(m.heightM) ? ref + m.heightM : elevAt(...m.center)
    const place = (obj, lift, order) => {
      obj.position.set(x, y, 0)
      obj.renderOrder = order
      layer3d.imu.add(obj)
      groundObjects.push({ obj, groundZ, lift })
    }
    const w = unit * 0.35
    const ring3d = track(new THREE.RingGeometry(Math.max(m.radiusM - w, 0), m.radiusM, 48))
    place(new THREE.Mesh(ring3d, imuMat), 0, 7)
    place(new THREE.Mesh(track(new THREE.CircleGeometry(unit * 0.8, 20)), imuMat), 0, 7)
    const sprite =
      m.name && imu.length <= MAX_IMU_NAMES
        ? makeLabelSprite(m.name, unit * 2.6, '#0a0f1c', '#ffffff')
        : null
    if (!sprite) continue
    place(sprite, unit * 5, 11)
    track(sprite.material.map)
    track(sprite.material)
  }

  if (Array.isArray(gcps) && gcps.length > 0) {
    const gcpGeo = track(new THREE.OctahedronGeometry(unit * 0.7))
    const gcpMat = track(new THREE.MeshLambertMaterial({ color: '#facc15' }))
    gcps.forEach((g) => {
      const p = g?.point
      if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return
      const [x, y] = toLocal(p)
      const ground = elevAt(p[0], p[1])
      const mesh = new THREE.Mesh(gcpGeo, gcpMat)
      mesh.position.set(x, y, 0)
      layer3d.gcps.add(mesh)
      groundObjects.push({ obj: mesh, groundZ: ground, lift: unit * 0.7 })

      if (g.id != null && gcps.length <= 60) {
        const sprite = makeLabelSprite(String(g.id), unit * 1.6)
        if (sprite) {
          sprite.position.set(x, y, 0)
          layer3d.gcps.add(sprite)
          track(sprite.material.map)
          track(sprite.material)
          groundObjects.push({ obj: sprite, groundZ: ground, lift: unit * 2.6 })
        }
      }
    })
  }

  /* --- câmara e controlos ---------------------------------------------- */
  const width0 = host.clientWidth || 1
  const height0 = host.clientHeight || 1
  const camera = new THREE.PerspectiveCamera(
    55,
    width0 / height0,
    Math.max(1, extent / 2000),
    extent * 40 + 40000,
  )
  camera.up.set(0, 0, 1) // mundo com Z para cima

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    })
  } catch (err) {
    // fora do corpo do efeito (a regra react-hooks/set-state-in-effect):
    // a falha vem de um sistema externo, o WebGL, e é dita no próximo tique
    const msg = String(err?.message ?? err).slice(0, 200)
    queueMicrotask(() => setGlError(msg))
    return undefined
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width0, height0)
  renderer.domElement.style.display = 'block'
  host.appendChild(renderer.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.screenSpacePanning = false
  controls.maxPolarAngle = Math.PI * 0.495 // não passar por baixo do terreno
  controls.minDistance = Math.max(5, unit * 2)
  controls.maxDistance = extent * 30 + 20000

  // câmara inclinada ~45°, vista de SE
  const camDist = extent * 1.7 + 200
  const camOffset = new THREE.Vector3(0.5, -0.5, Math.SQRT1_2).multiplyScalar(camDist)

  let currentExag = exagRef.current

  const resetView = () => {
    controls.target.set(cx, cy, targetZ * currentExag)
    camera.position.copy(controls.target).add(camOffset)
    controls.update()
  }

  /**
   * Aplica o exagero vertical sem reconstruir a cena: reescala as cotas do
   * terreno, do traçado e dos marcadores e desloca câmara+alvo do mesmo
   * valor, para o enquadramento não saltar.
   */
  const applyExaggeration = (k) => {
    if (!(k > 0) || k === currentExag) return
    for (let i = 0; i < vertexCount; i++) posAttr.setZ(i, terrainZ[i] * k)
    posAttr.needsUpdate = true
    terrainGeo.computeVertexNormals()
    terrainGeo.computeBoundingSphere()
    if (outer) {
      for (let i = 0; i < outer.pos.count; i++) outer.pos.setZ(i, outer.z[i] * k)
      outer.pos.needsUpdate = true
      outer.geo.computeVertexNormals()
      outer.geo.computeBoundingSphere()
    }

    if (pathGeo) {
      const arr = pathGeo.attributes.position
      for (let i = 0; i < pathXY.length; i++) {
        arr.setXYZ(i, pathXY[i][0], pathXY[i][1], pathZ[i] * k)
      }
      arr.needsUpdate = true
      pathGeo.computeBoundingSphere()
    }
    if (wpInstances) {
      for (let i = 0; i < pathXY.length; i++) {
        dummy.position.set(pathXY[i][0], pathXY[i][1], pathZ[i] * k)
        dummy.updateMatrix()
        wpInstances.setMatrixAt(i, dummy.matrix)
      }
      wpInstances.instanceMatrix.needsUpdate = true
      wpInstances.computeBoundingSphere()
    }
    for (const { mesh, a, b } of calBars) {
      const [from, to] = [a, b].map(([x, y, z]) => new THREE.Vector3(x, y, z * k))
      const { width } = mesh.userData
      mesh.position.copy(from).add(to).multiplyScalar(0.5)
      mesh.scale.set(from.distanceTo(to) || 1, width, width)
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(1, 0, 0),
        to.clone().sub(from).normalize(),
      )
    }
    if (startMarker && endMarker) {
      const last = pathXY.length - 1
      startMarker.position.set(pathXY[0][0], pathXY[0][1], pathZ[0] * k)
      endMarker.position.set(pathXY[last][0], pathXY[last][1], pathZ[last] * k)
    }
    if (photoInstances) {
      for (let i = 0; i < photoXY.length; i++) {
        dummy.position.set(photoXY[i][0], photoXY[i][1], photoZ[i] * k)
        dummy.updateMatrix()
        photoInstances.setMatrixAt(i, dummy.matrix)
      }
      photoInstances.instanceMatrix.needsUpdate = true
      photoInstances.computeBoundingSphere()
    }
    for (const { geo, z } of draped) {
      const arr = geo.attributes.position
      for (let i = 0; i < z.length; i++) arr.setZ(i, z[i] * k)
      arr.needsUpdate = true
      geo.computeBoundingSphere()
    }
    groundObjects.forEach(({ obj, groundZ, lift }) => {
      obj.position.z = groundZ * k + lift
    })

    const dz = targetZ * (k - currentExag)
    controls.target.z += dz
    camera.position.z += dz
    currentExag = k
    controls.update()
  }

  // estado inicial (força a primeira aplicação partindo de um valor neutro)
  currentExag = 0
  applyExaggeration(exagRef.current)
  resetView()
  // camadas: a visibilidade escolhida na legenda (também depois de a cena
  // ser reconstruída) e as que têm conteúdo
  const setLayerVisible = (key, visible) => {
    if (layer3d[key]) layer3d[key].visible = visible
  }
  for (const key of Object.keys(layer3d)) setLayerVisible(key, !hiddenRef.current.has(key))
  setPresentLayers(LEGEND_3D.filter((l) => layer3d[l.key].children.length > 0).map((l) => l.key))
  // para a legenda: a rampa vai de zMin a zMax, e as cores da rota
  setSceneInfo({ zMin, zMax, colored, waypoints: wps.length, photos: photoList.length })
  apiRef.current = { applyExaggeration, resetView, setLayerVisible }

  /* --- textura de satélite (assíncrona, com plano B) -------------------- */
  let cancelled = false
  // 4096 px só onde a placa gráfica e a memória o aguentam (um portátil
  // ou uma secretária); num telemóvel ficam os 2048
  const caps = renderer.capabilities
  const roomy = caps.maxTextureSize >= 8192 && !(/** @type {any} */ (navigator).deviceMemory < 4)
  const finePx = Math.min(caps.maxTextureSize, roomy ? IMAGERY_PX_FINE : IMAGERY_PX)
  if (outer) {
    buildImageryCanvas([full[0], full[1], full[2], full[3]], () => cancelled, IMAGERY_PX_OUTER)
      .then((canvas) => {
        if (cancelled || !canvas) return
        const texture = new THREE.CanvasTexture(canvas)
        texture.colorSpace = THREE.SRGBColorSpace
        texture.needsUpdate = true
        track(texture)
        outer.mat.map = texture
        outer.mat.vertexColors = false
        outer.mat.color.set(0xb4b4b4)
        outer.mat.needsUpdate = true
      })
      .catch(() => {})
  }
  buildImageryCanvas([minLon, minLat, maxLon, maxLat], () => cancelled, finePx)
    .then((canvas) => {
      if (cancelled) return
      if (!canvas) {
        setImagery('fallback')
        return
      }
      paintBlocks(canvas, blockList, [minLon, minLat, maxLon, maxLat])
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
      texture.needsUpdate = true
      track(texture)
      terrainMat.map = texture
      terrainMat.vertexColors = false
      terrainMat.color.set(0xffffff)
      terrainMat.needsUpdate = true
      setImagery('ok')
    })
    .catch(() => {
      if (!cancelled) setImagery('fallback')
    })

  /* --- redimensionamento e ciclo de render ------------------------------ */
  const resize = () => {
    const w = host.clientWidth || 1
    const h = host.clientHeight || 1
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
  ro?.observe(host)
  window.addEventListener('resize', resize)

  let raf = 0
  const tick = () => {
    raf = requestAnimationFrame(tick)
    controls.update()
    renderer.render(scene, camera)
  }
  tick()

  /* --- limpeza ----------------------------------------------------------- */
  return () => {
    cancelled = true
    cancelAnimationFrame(raf)
    ro?.disconnect()
    window.removeEventListener('resize', resize)
    controls.dispose()
    apiRef.current = null
    if (wpInstances) wpInstances.dispose()
    disposables.forEach((r) => r?.dispose?.())
    disposables.clear()
    scene.clear()
    renderer.dispose()
    renderer.forceContextLoss?.()
    renderer.domElement.remove()
  }
}
