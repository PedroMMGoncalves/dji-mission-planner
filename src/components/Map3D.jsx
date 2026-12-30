import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import Header3D from './map3d/Header3D.jsx'
import Hints3D from './map3d/Hints3D.jsx'
import Legend3D from './map3d/Legend3D.jsx'
import { calibrationName } from '../mission/calibrationMark.js'
import { imuDesc, imuName } from '../mission/imuMarks.js'
import { EXAG_OPTIONS, LEGEND_3D, ZONE_3D } from './map3d/options.js'
import { buildScene } from './map3d/scene.js'
import { distinct, Ramp, symbolOf } from './map3d/symbols.jsx'
import { useMedia } from './MapOverlay.jsx'
import { useDialogFocus, useEscape } from './ui/Window.jsx'

/** O primeiro e o último rótulo de voo pela numeração (A-1 … T-20). */
function flightRange(labels) {
  const num = (s) => Number(/(\d+)\s*$/.exec(s)?.[1] ?? NaN)
  const sorted = labels.filter(Boolean).sort((a, b) => num(a) - num(b) || a.localeCompare(b))
  return sorted.length ? [sorted[0], sorted[sorted.length - 1]] : null
}

export default function Map3D({
  terrain,
  ring,
  waypoints,
  refElev,
  basePoints = null,
  breaks = null,
  pieceColors = null,
  blocks3d = null,
  bases3d = null,
  // as zonas de exclusão: { ring, noFly, label }
  zones3d = null,
  // a figura de calibração: { legs, out, heightM, flight } (calibrationMark)
  calibration = null,
  // onde os voos calibram o IMU, com a altura (marksWithHeights)
  imu = null,
  gcps,
  photos = null,
  missionName = '',
  modeLabel = '',
  onClose,
}) {
  const t = useT()
  const hostRef = useRef(null)
  const boxRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  const apiRef = useRef(null) // { applyExaggeration, resetView } da cena viva
  const propsRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const exagRef = useRef(1)
  useDialogFocus(boxRef)

  const [exag, setExag] = useState(1)
  const [imagery, setImagery] = useState('loading') // 'loading' | 'ok' | 'fallback'
  // um browser sem WebGL: a mensagem fica na janela, o planeador continua (M3-C4)
  const [glError, setGlError] = useState(null)
  // legenda: aberta (de início, num ecrã largo), camadas escondidas (um ref
  // para a cena reconstruída as repor) e as que têm conteúdo
  const wide = useMedia('(min-width: 1024px)')
  const [legendChoice, setLegendOpen] = useState(/** @type {boolean|null} */ (null))
  const legendOpen = legendChoice ?? wide
  const [hiddenLayers, setHiddenLayers] = useState(() => new Set())
  const hiddenRef = useRef(hiddenLayers)
  const [presentLayers, setPresentLayers] = useState(/** @type {string[]} */ ([]))
  // o que a cena calculou e a legenda mostra: as cotas da rampa do relevo e
  // se a rota vem nas cores dos voos
  const [sceneInfo, setSceneInfo] = useState(
    /** @type {{zMin: number, zMax: number, colored: boolean, waypoints: number, photos: number}|null} */ (
      null
    ),
  )

  const calName = calibration ? calibrationName(t, calibration) : ''
  // Escrito num efeito e não durante o render: mutar um ref no corpo do
  // componente é inseguro com renderização concorrente (React pode repetir
  // ou descartar o render). Os handlers imperativos abaixo só disparam por
  // acção do utilizador, sempre depois de o efeito ter corrido, pelo que
  // continuam a ler a versão mais recente.
  useEffect(() => {
    propsRef.current = {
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
      calibration: calibration && { ...calibration, name: calName },
      imu: (imu ?? []).map((m) => ({ ...m, name: m.when === 'mid' ? '' : imuName(t, m) })),
      gcps,
      photos,
    }
    onCloseRef.current = onClose
    exagRef.current = exag
  })

  const hasTerrain =
    Array.isArray(terrain?.bbox) &&
    terrain.bbox.length >= 4 &&
    typeof terrain?.elevationAt === 'function'

  // Assinatura primitiva do conteúdo: evita reconstruir a cena só porque o pai
  // recriou os arrays com a mesma informação.
  const sig = [
    hasTerrain ? terrain.bbox.join(',') : 'none',
    ring?.length ?? 0,
    waypoints?.length ?? 0,
    Number.isFinite(refElev) ? Math.round(refElev) : 'x',
    (basePoints ?? []).map((p) => p.join(',')).join(';') || '-',
    (breaks ?? []).join(','),
    (pieceColors ?? []).join(','),
    (blocks3d ?? []).map((b) => `${b.label}:${b.color}:${b.ring?.length ?? 0}`).join(';'),
    (bases3d ?? [])
      .map((b) => `${b.label}:${b.color}:${b.point?.join(',')}:${Math.round(b.radiusM ?? 0)}`)
      .join(';'),
    (zones3d ?? []).map((z) => `${z.label}:${z.noFly}:${z.ring.flat().join(',')}`).join(';'),
    calibration ? `${calName}:${calibration.heightM}:${calibration.legs.flat(2).join(',')}` : '-',
    (imu ?? []).map((m) => `${imuName(t, m)}:${m.heightM}:${m.center.join(',')}`).join(';'),
    gcps?.length ?? 0,
    photos?.length ?? 0,
  ].join('|')

  useEscape(boxRef, () => onCloseRef.current?.())

  // Construção da cena (uma vez por conjunto de dados)
  useEffect(
    () =>
      buildScene({
        hostRef,
        propsRef,
        setImagery,
        setGlError,
        exagRef,
        hiddenRef,
        setPresentLayers,
        setSceneInfo,
        apiRef,
      }),
    // a cena é reconstruída apenas quando o CONTEÚDO muda (ver `sig`)
    [sig],
  )

  // Exagero vertical: atualiza a cena existente
  useEffect(() => {
    apiRef.current?.applyExaggeration(exag)
  }, [exag, sig])

  // Legenda: mostrar/esconder camadas na cena viva (e lembrar para a próxima)
  useEffect(() => {
    hiddenRef.current = hiddenLayers
    for (const l of LEGEND_3D) apiRef.current?.setLayerVisible?.(l.key, !hiddenLayers.has(l.key))
  }, [hiddenLayers])
  const toggleLayer = (key) =>
    setHiddenLayers((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  // as cores com que a cena desenha cada camada (as mesmas que o efeito usa)
  const colored = Boolean(sceneInfo?.colored)
  const palette = {
    imagery,
    pieces: colored ? distinct((pieceColors ?? []).map((c) => c || '#22d3ee')) : null,
    blocks: distinct((blocks3d ?? []).map((b) => b.color || '#22d3ee')),
    calibrationOut: Boolean(calibration?.out),
    bases: distinct(
      (bases3d ?? []).map((b) => b.color || '#f59e0b'),
      3,
    ),
    zones: distinct((zones3d ?? []).map((z) => (z.noFly ? ZONE_3D.noFly : ZONE_3D.survey))),
  }
  const nBases = (bases3d ?? []).filter((b) => Array.isArray(b?.point)).length
  const nGcps = Array.isArray(gcps) ? gcps.length : 0
  const exagLabel = EXAG_OPTIONS.find((o) => o.value === exag)?.label ?? `${exag}×`
  const zMin = Math.round(sceneInfo?.zMin ?? 0)
  const zMax = Math.round(sceneInfo?.zMax ?? 0)
  const reliefScale =
    zMin === zMax ? (
      <p className="m-0 text-xs leading-snug text-slate-400">{t('map3d.scaleFlat', { v: zMin })}</p>
    ) : imagery === 'ok' ? (
      <p className="m-0 text-xs leading-snug text-slate-400">
        {t('map3d.scaleImagery', { min: zMin, max: zMax })}
      </p>
    ) : (
      <>
        <svg
          role="img"
          aria-label={t('map3d.scaleAria', { min: zMin, max: zMax })}
          width="100%"
          height="8"
          viewBox="0 0 220 8"
          preserveAspectRatio="none"
          className="block"
        >
          <Ramp id="map3d-ramp" />
          <rect width="220" height="8" rx="4" fill="url(#map3d-ramp)" />
        </svg>
        <div
          aria-hidden="true"
          data-testid="map3d-scale"
          className="mt-1 flex justify-between text-[11.5px] tabular-nums text-slate-200"
        >
          <span>{zMin} m</span>
          <span>{zMax} m</span>
        </div>
        <p className="m-0 mt-1 text-xs leading-snug text-slate-400">
          {t(imagery === 'loading' ? 'map3d.scaleLoading' : 'map3d.scaleFallback')}
        </p>
      </>
    )
  const desc = {
    terrain:
      terrain?.source === 'file'
        ? t('map3d.terrainFile', {
            label: terrain.label,
            res: Number.isFinite(terrain.resolutionM) ? +terrain.resolutionM.toFixed(1) : '?',
          })
        : t('map3d.terrainGlobal'),
    area: t('map3d.areaDesc'),
    zones: [true, false]
      .filter((no) => (zones3d ?? []).some((z) => z.noFly === no))
      .map((no) => t(no ? 'map3d.zonesNoFly' : 'map3d.zonesSurvey'))
      .join(' · '),
    blocks: t('map3d.blocksDesc'),
    route: (
      <span className="inline-flex flex-wrap items-center gap-[5px]">
        {colored ? t('map3d.routeBase') : t('map3d.routePlain')} · {t('legend.start')}
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#4ade80]" />· {t('legend.end')}
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#ef4444]" />
      </span>
    ),
    waypoints: colored
      ? t('map3d.inBaseColour', { n: sceneInfo?.waypoints ?? 0 })
      : String(sceneInfo?.waypoints ?? 0),
    calibration: calibration?.out
      ? t('legend.calibrationOut')
      : calibration?.flight
        ? t('legend.calibrationFlight', { flight: calibration.flight })
        : t('legend.calibrationLines'),
    imu: imuDesc(t, imu),
    photos: colored
      ? t('map3d.photosOver', { n: sceneInfo?.photos ?? 0 })
      : String(sceneInfo?.photos ?? 0),
    bases: tCount(t, 'map3d.basesDesc', nBases, { n: nBases }),
    gcps: tCount(t, 'map3d.gcpsDesc', nGcps, { n: nGcps }),
  }
  const legendItems = LEGEND_3D.filter((l) => presentLayers.includes(l.key)).map((l) => ({
    key: l.key,
    label: t(l.label),
    symbol: symbolOf(l.key, palette),
    desc: desc[l.key],
    extra:
      l.key === 'terrain' ? (
        <>
          {reliefScale}
          <p data-testid="map3d-exag" className="m-0 mt-1 text-xs leading-snug text-slate-300">
            {t('map3d.exag', { k: exagLabel })}
          </p>
        </>
      ) : null,
  }))
  // a pastilha da legenda recolhida: as cores dos voos (ou da rota), senão as das bases
  const pillColors =
    palette.pieces ?? (palette.blocks.length ? palette.blocks : ['#22d3ee', '#fbbf24'])
  // na área, sem GCP diz-se porquê a camada não aparece
  const legendNote =
    Array.isArray(gcps) && !presentLayers.includes('gcps') ? t('map3d.noteNoGcp') : t('legend.note')

  // o resumo do cabeçalho: o modo, os voos (do primeiro ao último) e as bases
  const nFlights = blocks3d?.length || (waypoints?.length ? (breaks?.length ?? 0) + 1 : 0)
  const range = flightRange((blocks3d ?? []).map((b) => b.label))
  const summary = [
    modeLabel,
    nFlights > 1 && range
      ? t('map3d.flightsRange', { n: nFlights, first: range[0], last: range[1] })
      : nFlights > 0
        ? tCount(t, 'map3d.flights', nFlights, { n: nFlights })
        : null,
    nBases > 0 ? tCount(t, 'map3d.bases', nBases, { n: nBases }) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const status =
    imagery === 'ok'
      ? t('map3d.imageryOk')
      : imagery === 'loading'
        ? t('map3d.imageryLoading')
        : t('map3d.imageryFallback')

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="map3d-title"
      data-testid="map3d"
      tabIndex={-1}
      className="fixed inset-0 z-2000 flex flex-col bg-[#020617] text-slate-100 outline-hidden"
    >
      <Header3D
        t={t}
        missionName={missionName}
        summary={summary}
        hasTerrain={hasTerrain}
        imagery={imagery}
        status={status}
        exag={exag}
        setExag={setExag}
        apiRef={apiRef}
        onClose={onClose}
      />

      <div className="relative min-h-0 flex-1">
        <div ref={hostRef} className="absolute inset-0" />
        {!glError && hasTerrain && (
          <Legend3D
            items={legendItems}
            hidden={hiddenLayers}
            onToggle={toggleLayer}
            open={legendOpen}
            onOpenChange={setLegendOpen}
            colors={pillColors}
            note={legendNote}
          />
        )}
        {glError ? (
          <div
            data-testid="map3d-error"
            className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-amber-300"
          >
            {t('map3d.noWebgl', { msg: glError })}
          </div>
        ) : hasTerrain ? (
          <Hints3D t={t} />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-slate-400">
            {t('map3d.noTerrain')}
          </div>
        )}
      </div>
    </div>
  )
}
