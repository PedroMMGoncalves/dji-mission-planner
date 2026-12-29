import { useEffect, useMemo, useRef, useState } from 'react'
import { sensorCaps } from '../data/sensorTypes.js'
import { useLang, useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { missionTimeOf } from '../mission/blocks.js'
import { calibrationName } from '../mission/calibrationMark.js'
import { preflightCounts } from '../mission/preflight.js'
import { DEFAULT_SAFETY } from '../mission/safety.js'
import { rthRangeLabel } from '../mission/transitLegs.js'
import { sha256Hex } from '../utils/sha256.js'
import { flightViewText } from './BaseFieldSheets.jsx'
import { cleanView, flightRows } from './report/flightRows.js'
import FlightsCard from './report/FlightsCard.jsx'
import { fin, joinAnd, longDate, minutes } from './report/format.js'
import GcpsCard from './report/GcpsCard.jsx'
import IdentCard from './report/IdentCard.jsx'
import InspectCard from './report/InspectCard.jsx'
import {
  buildView,
  CANVAS_H,
  CANVAS_W,
  drawArea,
  drawBase,
  drawBlockBadges,
  drawCalibration,
  drawFallback,
  drawFlightLines,
  drawGcps,
  drawScale,
  drawTakeoffZone,
  drawTarget,
  drawTiles,
  drawTransits,
  drawZoneLabels,
  drawZones,
  groupLinesByBlock,
  LINE_COLOR,
  loadTiles,
  mapPoints,
} from './report/mapCanvas.js'
import MapCard from './report/MapCard.jsx'
import ParamsCard from './report/ParamsCard.jsx'
import { PRINT_CSS } from './report/printCss.js'
import ReportBar from './report/ReportBar.jsx'
import ReportFooter from './report/ReportFooter.jsx'
import ReportPreflight from './report/ReportPreflight.jsx'
import ReproCard from './report/ReproCard.jsx'
import SafetyCard from './report/SafetyCard.jsx'
import { Card } from './report/shared.jsx'
import { tr, UI } from './report/texts.js'
import ZonesCard from './report/ZonesCard.jsx'
import { fmtClock } from './StatsPanel.jsx'
import { Badge } from './ui/Pill.jsx'
import { useDialogFocus, useEscape } from './ui/Window.jsx'

/* ------------------------------------------------------------------ *
 * Relatório de plano de missão — página imprimível (A4 retrato).
 *
 * Sobreposição em ecrã inteiro sobre o planeador, com uma barra (as
 * secções, imprimir e fechar) que não se imprime, e por baixo: a
 * identificação, o mapa estático composto em <canvas> (tiles Esri World
 * Imagery + geometria desenhada no contexto 2D) com a operação e a legenda
 * ao lado, os parâmetros de voo, os voos por base (a ficha de campo de cada
 * base numa linha; as fichas inteiras abrem-se por baixo da tabela), os
 * GCPs, os pontos de inspecção, a segurança, o preflight, a
 * reprodutibilidade e as assinaturas. Os voos e as bases têm os nomes e as
 * cores do planeador (A-1 … T-20). Impresso, sai em branco, sem a barra.
 *
 * Bilingue PT/EN com dicionário interno (`bi`), como em ChecklistPage:
 * os textos só desta página vivem junto do sítio onde são usados, sem
 * passar pelo dicionário global; os que o planeador já diz (preflight,
 * métricas, fichas das bases, segurança) vêm de lá, com as mesmas palavras.
 *
 * Convenção de coordenadas (ver src/utils/geo.js): [lon, lat] em WGS84.
 * ------------------------------------------------------------------ */

/* ------------------------------ Página ------------------------------ */

export default function MissionReport({
  missionName,
  // o separador aberto; fora do da Área, `spec` tem a forma do que se voa (modeSpec), os
  // blocos são os ficheiros que ele exporta (modeMission) e `target` são os pontos da face
  // ou do alvo da órbita, para o mapa
  mode = 'area',
  target = null,
  // a figura de calibração do magnetómetro (calibrationMark), ou null
  calibration = null,
  droneLabel,
  // a câmara que o KMZ declara no lugar do sensor (declaredStandIn)
  declared = null,
  // a descrição do payload (payloadDesc) e o sensor resolvido (focal)
  camera = null,
  sensor = null,
  // o que o ficheiro leva, por tipo de sensor (planSpec)
  spec,
  // a divisão em voos, por palavras
  splitText = null,
  // quantas linhas de controlo o plano tem; null num mosaico, que só tem troços
  controlLines = null,
  // as zonas de exclusão e o que o trânsito faz por elas (reportZones), ou null
  zones = null,
  // os rótulos dos voos marcados como feitos no registo
  done = null,
  inspectPoints,
  params,
  spacing,
  gsd,
  gsdOblique = null,
  // pegada no solo (computeFootprint), como no cartão de métricas
  footprint = null,
  // densidade LiDAR, a do cartão de métricas (null com uma câmara)
  pointDensity = null,
  stats,
  blocks,
  ring,
  // as bases do planeador (summarizeBases): ponto, letra e cor
  bases = null,
  // voos por bloco (layoutBlocks): rótulo «A-1» e cor da base de cada bloco
  baseLayout = null,
  // ficha de campo por base (baseFieldSheets), com a área dividida e bases
  baseSheets = [],
  // «Altura acima da descolagem» ou «Altura AGL (segue o terreno)» (M3-U2)
  terrainFollowOn = false,
  // altura de regresso (RTH) e subida de descolagem escritas no KMZ (M3-U3)
  rthInfo = null,
  // a linha do dia por cima das fichas (daySummary)
  daySheets = null,
  // os voos de cada dia (splitIntoDays), null sem a capacidade do dia (#177)
  days = null,
  // tempo útil por voo (s), sem bases (com elas vem em cada ficha)
  usefulS = null,
  // o resumo da operação (opsSummary), o das métricas: o tempo total e o voo
  // mais longo, com o trânsito e o tempo fixo
  ops = null,
  // o relevo carregado (viewshedTerrainModel), para a identificação
  terrainModel = null,
  // acções de segurança escritas no KMZ (src/mission/safety.js)
  safety = null,
  gcps,
  lines,
  reproducibility = null,
  onClose,
}) {
  const lang = useLang()
  const t = useT()
  const L = (v, vars = null) => tr(v, lang, vars)

  const rootRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  // o foco entra no relatório, dá a volta dentro dele e volta ao botão que o abriu
  useDialogFocus(rootRef)
  const canvasRef = useRef(null)
  const [imagery, setImagery] = useState(null) // null = a carregar · true/false
  const [sheetsOpen, setSheetsOpen] = useState(false)
  const now = useMemo(() => new Date(), [])
  const [projectHash, setProjectHash] = useState(null)
  useEffect(() => {
    // so o resultado assincrono entra no estado; sem crypto.subtle fica em branco
    let alive = true
    const json = reproducibility?.projectJson
    if (!json || !globalThis.crypto?.subtle) return undefined
    sha256Hex(json)
      .then((hex) => alive && setProjectHash(hex))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [reproducibility?.projectJson])

  useEscape(rootRef, () => onClose?.())

  /* ----------------------- Composição do mapa (canvas) ---------------------- */
  const byBlock = baseLayout?.byBlock ?? null
  const groups = useMemo(() => groupLinesByBlock(lines, blocks, byBlock), [lines, blocks, byBlock])

  const calName = calibration ? calibrationName(t, calibration) : ''
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined

    let cancelled = false
    const pending = new Set()

    const marks = target ?? []
    const outline = ring?.length >= 3 ? ring : null
    const points = mapPoints({
      ring: outline,
      marks: [...marks, ...(calibration?.legs.flat() ?? [])],
      groups,
      bases,
      zones,
    })
    const view = outline || marks.length || mode !== 'area' ? buildView(points) : null
    const placed = (bases ?? []).filter(
      (b) => Array.isArray(b?.point) && Number.isFinite(b.point[0]) && Number.isFinite(b.point[1]),
    )
    const colorOf = (id) => groups.find((g) => g.id === id)?.color ?? LINE_COLOR

    const paintOverlay = () => {
      if (!view) return
      if (outline) drawArea(ctx, view, outline)
      if (groups.length > 0) drawFlightLines(ctx, view, groups)
      if (zones) {
        drawZones(ctx, view, zones)
        drawTransits(ctx, view, zones.paths, colorOf)
      }
      if (marks.length) drawTarget(ctx, view, marks)
      for (const b of placed) drawTakeoffZone(ctx, view, b)
      if (groups.length > 0)
        drawBlockBadges(ctx, view, groups, calibration?.id ?? null, [
          ...placed.map((b) => b.point),
          ...(calibration ? [calibration.center, calibration.top] : []),
          ...(zones?.zones ?? []).map((z) => z.ring[0]),
        ])
      // todas as bases do projecto, cada uma com a sua cor e letra
      for (const b of placed) drawBase(ctx, view, b)
      if (calibration) drawCalibration(ctx, view, calibration, calName)
      if (zones)
        drawZoneLabels(ctx, view, zones, (ha) => t('cp.zones.lostLabel', { ha: ha.toFixed(2) }))
      if (Array.isArray(gcps) && gcps.length > 0) drawGcps(ctx, view, gcps)
      drawScale(ctx, view, points[0][1])
    }

    // 1) desenho imediato sobre fundo neutro — o relatório nunca fica vazio
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
    drawFallback(ctx)
    paintOverlay()

    if (!view) {
      setImagery(false)
      return () => {
        cancelled = true
      }
    }

    // 2) mosaico de satélite por cima, quando (e se) chegar
    setImagery(null)
    loadTiles(view, pending)
      .then((tiles) => {
        if (cancelled) return
        ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
        drawFallback(ctx)
        if (tiles.length > 0) drawTiles(ctx, view, tiles)
        paintOverlay()
        setImagery(tiles.length > 0)
      })
      .catch(() => {
        if (!cancelled) setImagery(false)
      })

    return () => {
      cancelled = true
      pending.forEach((img) => {
        img.onload = null
        img.onerror = null
        img.src = ''
      })
      pending.clear()
    }
  }, [ring, target, mode, groups, bases, gcps, zones, t, calibration, calName])

  /* ---------------------------- Dados derivados ---------------------------- */
  const p = params || {}
  const sheets = useMemo(() => (Array.isArray(baseSheets) ? baseSheets : []), [baseSheets])
  const unc = reproducibility?.uncertainty ?? null
  const items = Array.isArray(reproducibility?.preflight) ? reproducibility.preflight : null
  const counts = items ? preflightCounts(items) : null
  const counted = (n, one, many) => `${n} ${t(n === 1 ? one : many)}`
  const countBadges = counts && (
    <span className="flex flex-wrap gap-1.5">
      <Badge tone={counts.block > 0 ? 'block' : 'neutral'}>
        {counted(counts.block, 'preflight.word.blocker', 'preflight.word.blockers')}
      </Badge>
      <Badge
        tone={counts.warn > 0 ? 'warn' : 'neutral'}
        className={counts.warn > 0 ? 'font-semibold' : ''}
      >
        {counted(counts.warn, 'preflight.word.warning', 'preflight.word.warnings')}
      </Badge>
      <Badge tone={counts.info > 0 ? 'info' : 'neutral'}>
        {counted(counts.info, 'preflight.word.note', 'preflight.word.notes')}
      </Badge>
    </span>
  )

  // os voos pela ordem de voo, com a ficha da base de cada um
  const rows = useMemo(
    () => flightRows({ blocks, byBlock, sheets, stats }),
    [blocks, byBlock, sheets, stats],
  )
  const withBases = rows.some((r) => r.sheet)
  const nFlights = rows.length || (stats ? 1 : 0)
  const flightsText = nFlights === 1 ? L(UI.flightsOne) : L(UI.flightsN, { n: nFlights })
  // (a ficha do ponto de calibração não é de uma base, nem a do alvo sem base marcada)
  const baseOnly = sheets.filter((x) => !x.calibration && !x.target)
  const onlyTarget = sheets.some((x) => x.target)
  const basesText = onlyTarget
    ? L(UI.noBase)
    : tCount(t, 'bases.count', baseOnly.length, { n: baseOnly.length })
  // o tempo útil de cada voo: o da ficha (com bases) ou o da missão
  const usefulOf = (r) => r.sheet?.usefulS ?? (fin(usefulS) && usefulS > 0 ? usefulS : null)
  const useful = rows.length ? usefulOf(rows[0]) : fin(usefulS) && usefulS > 0 ? usefulS : null
  const longest = rows.length
    ? rows.reduce((m, r) => (r.totalS > m.totalS ? r : m))
    : ops
      ? {
          label: null,
          flightS: ops.longest.timeS - ops.longest.transitS,
          transitS: ops.longest.transitS,
          totalS: ops.longest.timeS,
        }
      : stats && fin(stats.flightTimeS)
        ? { label: null, flightS: missionTimeOf(stats), transitS: 0, totalS: missionTimeOf(stats) }
        : null
  const pctOf = (r) =>
    r.f?.pctUseful ?? (useful && fin(r.totalS) ? Math.round((100 * r.totalS) / useful) : null)
  const barLabel = (r) => {
    const pct = pctOf(r)
    const vars = {
      flight: r.label ?? '',
      fly: fmtClock(r.flightS),
      transit: fmtClock(r.transitS),
      total: fmtClock(r.totalS),
      useful: fmtClock(useful),
      pct,
    }
    return L(r.transitS > 0 ? UI.barLabel : UI.barLabelNoTransit, vars)
  }
  // a zona pedida, quando é a mesma em todas as bases, na linha comum
  const requested = [...new Set(baseOnly.map((x) => Math.round(x.requestedRadiusM)))]
  const sameRequested = requested.length === 1 && fin(requested[0]) ? requested[0] : null
  // deslocação: numa só linha por cima da tabela quando é a mesma em todos os voos
  const transitMins = [...new Set(rows.filter((r) => r.sheet).map((r) => minutes(r.transitS)))]
  const sameTransit = transitMins.length === 1 ? transitMins[0] : null
  // a vista da base: «100 % visível» de todos numa linha; o resto, na linha do voo
  const sheetRows = rows.filter((r) => r.f)
  const allClean = sheetRows.length > 0 && sheetRows.every((r) => cleanView(r.f.view))
  const viewPending = sheets.some((s) => s.viewPending)
  const viewRow = (r) => (r.f?.view && !cleanView(r.f.view) ? flightViewText(t, r.f.view) : null)
  const worst = sheetRows.reduce(
    (m, r) => (fin(r.f.worstVlosM) && (m == null || r.f.worstVlosM > m.f.worstVlosM) ? r : m),
    null,
  )
  const vlosM = sheets[0]?.vlosM ?? null

  // o controlo: as linhas do plano, ou os troços que os voos levam
  const pieces = (blocks ?? []).reduce(
    (n, b) => n + (Number.isInteger(b.controlFrom) ? b.lines.length - b.controlFrom : 0),
    0,
  )
  const controlText =
    controlLines != null
      ? L(UI.controlLines, { n: controlLines })
      : pieces > 0
        ? L(UI.controlPieces, { n: pieces })
        : null
  // onde se voa a calibração: num voo só dela, ou no início do primeiro
  const calBlock = (blocks ?? []).find((b) => b.calibrationOnly)
  const calRow = calBlock && rows.find((r) => r.key === String(calBlock.id))
  const calibrationText = calRow
    ? !calRow.sheet
      ? L(UI.calOwnNoBase, { flight: calRow.label })
      : calRow.sheet.calibration
        ? L(UI.calOwnPoint, { flight: calRow.label })
        : L(UI.calOwn, { flight: calRow.label, base: calRow.sheet.label })
    : L(UI.calHead, { flight: rows[0]?.label ?? '1' })

  const anyTransit = rows.some((r) => r.transitS > 0)

  const validGcps = Array.isArray(gcps)
    ? gcps.filter((g) => Array.isArray(g?.point) && fin(g.point[0]) && fin(g.point[1]))
    : []
  const hasInspect = Array.isArray(inspectPoints) && inspectPoints.length > 0

  const dateText = longDate(now, lang)
  const hasRing = Array.isArray(ring) && ring.length >= 3
  const outlineKey =
    { corridor: 'mapCorridor', face: 'mapFace', orbit: 'mapPoi' }[mode] ?? 'mapArea'
  const mapParts = [
    ...(hasRing || target ? [L(UI[outlineKey])] : []),
    L(groups.length > 1 ? UI.mapLinesByFlight : UI.mapLines),
    ...((bases ?? []).length > 0 ? [L(UI.mapBases)] : []),
    ...(zones ? [L(UI.mapZones)] : []),
    ...(validGcps.length > 0 ? [L(UI.mapGcps)] : []),
  ]
  const mapWhat = joinAnd(mapParts, L(UI.and))
  const mapWhatCap = mapWhat.charAt(0).toUpperCase() + mapWhat.slice(1)
  const caption =
    !hasRing && mode === 'area'
      ? L(UI.mapMissing)
      : imagery === null
        ? L(UI.mapLoading)
        : `${mapWhatCap} · ${L(imagery ? UI.mapImagery : UI.mapOffline)}`

  // as cores das bases, para as tabelas do preflight
  const baseColors = useMemo(
    () => Object.fromEntries((bases ?? []).map((b) => [b.label, b.color])),
    [bases],
  )
  const firstBase = (bases ?? [])[0] ?? null
  const s = { ...DEFAULT_SAFETY, ...(safety ?? {}) }
  const rthRange = rthInfo ? rthRangeLabel(rthInfo) : null

  const sections = [
    { id: 'rep-mapa', label: L(UI.mapTitle) },
    { id: 'rep-parametros', label: L(UI.paramsNav) },
    ...(zones ? [{ id: 'rep-zonas', label: L(UI.zonesTitle) }] : []),
    ...(rows.length > 0
      ? [{ id: 'rep-voos', label: L(withBases ? UI.flightsByBase : UI.flights) }]
      : []),
    ...(validGcps.length > 0 ? [{ id: 'rep-gcps', label: L(UI.gcpsTitle) }] : []),
    ...(hasInspect ? [{ id: 'rep-inspeccao', label: L(UI.inspectNav) }] : []),
    { id: 'rep-seguranca', label: L(UI.safetyTitle) },
    ...(items ? [{ id: 'rep-preflight', label: t('preflight.title') }] : []),
    ...(reproducibility ? [{ id: 'rep-reprodutibilidade', label: L(UI.reproNav) }] : []),
  ]
  // a secção sobe para debaixo da barra e o foco vai para o título dela
  const goTo = (e, id) => {
    e.preventDefault()
    const el = document.getElementById(id)
    el?.scrollIntoView({ block: 'start' })
    document.getElementById(`${id}-t`)?.focus({ preventScroll: true })
  }

  return (
    <>
      {/* as regras de impressão ficam fora do diálogo, que recebe o foco */}
      <style>{PRINT_CSS}</style>
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rep-title"
        tabIndex={-1}
        className="rep-root fixed inset-0 z-2500 overflow-y-auto bg-slate-950 text-slate-100 outline-hidden"
      >
        {/* ------------- Barra: o relatório, as secções, imprimir e fechar ------------- */}
        <ReportBar
          t={t}
          missionName={missionName}
          L={L}
          sections={sections}
          goTo={goTo}
          onClose={onClose}
        />

        <div className="rep-page mx-auto flex max-w-[1216px] flex-col gap-5 px-4 pb-12 pt-7">
          {/* --------------------------- Identificação --------------------------- */}
          <IdentCard
            L={L}
            mode={mode}
            counts={counts}
            t={t}
            countBadges={countBadges}
            missionName={missionName}
            dateText={dateText}
            droneLabel={droneLabel}
            declared={declared}
            camera={camera}
            sensor={sensor}
            withBases={withBases && !onlyTarget}
            flightsText={flightsText}
            basesText={basesText}
            stats={stats}
            terrainModel={terrainModel}
            unc={unc}
          />

          {/* --------------------- Mapa, operação e legenda --------------------- */}
          <MapCard
            outline={hasRing || target ? L(UI[`${outlineKey}Legend`]) : null}
            withBases={withBases && !onlyTarget}
            nFlights={nFlights}
            rows={rows}
            L={L}
            basesText={basesText}
            longest={longest}
            useful={useful}
            caption={caption}
            canvasRef={canvasRef}
            mapWhat={mapWhat}
            t={t}
            daySheets={daySheets}
            ops={ops}
            stats={stats}
            barLabel={barLabel}
            worst={worst}
            vlosM={vlosM}
            sheetRows={sheetRows}
            firstBase={firstBase}
            groups={groups}
            validGcps={validGcps}
            zones={zones}
            calibration={calibration}
            takeoffZones={(bases ?? []).some((b) => b.radiusM > 0)}
          />

          {/* --------------------- Parâmetros e estatísticas --------------------- */}
          <ParamsCard
            p={p}
            spec={spec}
            gsd={gsd}
            gsdOblique={gsdOblique}
            unc={unc}
            L={L}
            terrainFollowOn={terrainFollowOn}
            pointDensity={pointDensity}
            t={t}
            footprint={footprint}
            spacing={spacing}
            nFlights={nFlights}
            splitText={splitText}
            controlText={controlText}
            calibrationText={calibrationText}
            stats={stats}
          />

          {/* ------------------------- Zonas de exclusão ------------------------- */}
          {zones && <ZonesCard L={L} t={t} data={zones} nFlights={nFlights} mode={mode} />}

          {/* -------------------------- Voos (por base) -------------------------- */}
          {rows.length > 0 && (
            <FlightsCard
              useful={useful}
              L={L}
              usefulOf={usefulOf}
              pctOf={pctOf}
              longest={longest}
              rows={rows}
              withBases={withBases}
              t={t}
              sameTransit={sameTransit}
              barLabel={barLabel}
              sameRequested={sameRequested}
              viewRow={viewRow}
              worst={worst}
              sheetRows={sheetRows}
              sheets={sheets}
              basesText={basesText}
              nFlights={nFlights}
              anyTransit={anyTransit}
              ops={ops}
              flightsText={flightsText}
              allClean={allClean}
              viewPending={viewPending}
              days={days}
              sheetsOpen={sheetsOpen}
              setSheetsOpen={setSheetsOpen}
              daySheets={daySheets}
              done={done}
              lineSurvey={mode === 'area' && sensorCaps(sensor?.type).lineSurvey}
              areaHa={stats?.areaHa}
            />
          )}

          {/* ------------------------------ GCPs ------------------------------ */}
          {validGcps.length > 0 && <GcpsCard L={L} validGcps={validGcps} />}

          {/* ---------------------- Pontos de inspecção (R2.9) ---------------------- */}
          {hasInspect && <InspectCard L={L} inspectPoints={inspectPoints} />}

          {/* ----------------------- Segurança e preflight ----------------------- */}
          <div className="rep-pair grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
            <SafetyCard
              L={L}
              t={t}
              s={s}
              rthInfo={rthInfo}
              rthRange={rthRange}
              withBases={withBases}
              onlyTarget={onlyTarget}
              nFlights={nFlights}
            />

            {items && (
              <Card
                id="rep-preflight"
                title={t('preflight.title')}
                after={countBadges}
                className="rep-flow"
              >
                <ReportPreflight items={items} counts={counts} baseColors={baseColors} />
              </Card>
            )}
          </div>

          {/* ------------------ Reprodutibilidade e incerteza ------------------ */}
          {reproducibility && (
            <ReproCard
              L={L}
              reproducibility={reproducibility}
              unc={unc}
              t={t}
              counts={counts}
              counted={counted}
              projectHash={projectHash}
            />
          )}

          {/* ----------------------------- Assinaturas ----------------------------- */}
          <ReportFooter L={L} />
        </div>
      </div>
    </>
  )
}
