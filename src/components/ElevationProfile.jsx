import { useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n.jsx'
import { buildProfile } from '../mission/elevationProfile.js'
import { PROFILE_MIN_WINDOW_M } from '../mission/limits/interface.js'
import { CLEARANCE_WARN_M } from '../mission/limits/preflight.js'
import {
  lineInView,
  lineRange,
  lowLimitM,
  lowestIn,
  lowestRange,
  profileLines,
  zoomRange,
} from '../mission/profileView.js'
import { IconBlocked, IconChart, IconCheckCircle, IconChevronRight, IconWarning } from './Icons.jsx'
import ProfileChart from './profile/ProfileChart.jsx'
import ProfileStrip from './profile/ProfileStrip.jsx'
import { BAND, fmtDist, fmtM } from './profile/shared.js'
import { buttonClass } from './ui/Button.jsx'
import {
  BACKDROP,
  CloseKeyButton,
  WINDOW,
  WindowHeader,
  useDialogFocus,
  useEscape,
} from './ui/Window.jsx'

/* ------------------------------------------------------------------ *
 * PERFIL DE ELEVAÇÃO DO VOO
 * -------------------------
 * Gráfico SVG puro (sem bibliotecas) que sobrepõe:
 *
 *  - o TERRENO sob a rota, amostrado ao passo da folga do preflight
 *    (interpolação linear em lon/lat entre waypoints consecutivos — os
 *    segmentos têm poucos km, o erro face à geodésica é desprezável);
 *  - a LINHA DE VOO, linear entre as altitudes absolutas dos waypoints
 *    (`refElev + alturaRel`).
 *
 * A métrica que interessa ao piloto é a diferença entre as duas curvas: a
 * altura real acima do solo (AGL) e, sobretudo, a FOLGA MÍNIMA — o ponto
 * onde o drone passa mais perto do relevo, em destaque ao lado do gráfico,
 * com os limites das cores escritos, e marcada no gráfico.
 *
 * Bilingue PT/EN com dicionário interno (mesmo padrão do ChecklistPage).
 * ------------------------------------------------------------------ */

/** Par bilingue PT/EN. */
const bi = (pt, en) => ({ pt, en })

/** Resolve um par bilingue (ou string simples) na língua pedida. */
const tr = (v, lang) => {
  if (v == null) return ''
  if (typeof v === 'string') return v
  return v[lang] ?? v.pt ?? ''
}

/** Hook de conveniência: `const L = useL()` e depois `L(par)` ou `L(par, { n: 3 })`. */
function useL() {
  const lang = useLang()
  return (v, vars = null) => {
    let s = tr(v, lang)
    if (vars) for (const [k, x] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(x))
    return s
  }
}

const TXT = {
  title: bi('Perfil de elevação do voo', 'Flight elevation profile'),
  subtitle: bi(
    'A altura a que o voo passa do terreno. A roda do rato ou dois dedos aproximam.',
    'How high the flight passes above the terrain. Use the mouse wheel or two fingers to zoom.',
  ),
  close: bi('Fechar', 'Close'),
  closeTitle: bi('Fechar (Esc)', 'Close (Esc)'),
  selection: bi('Selecção', 'Selection'),
  selectionGroup: bi('Selecção: a rota toda ou um voo', 'Selection: the whole route or one flight'),
  byBase: bi('Cada voo na cor da sua base', 'Each flight in its base’s colour'),
  all: bi('Tudo', 'All'),
  terrain: bi('Terreno', 'Terrain'),
  flight: bi('Voo', 'Flight'),
  agl: bi('Altura de voo (AGL)', 'Flight height (AGL)'),
  clearance: bi('Folga mínima', 'Minimum clearance'),
  clearanceAt: bi('aos {d}', 'at {d}'),
  limits: bi(
    'Onde o voo passa mais perto do relevo. Verde a partir de {ok} m, âmbar de {warn} a {ok} m, vermelho abaixo de {warn} m.',
    'Where the flight passes closest to the terrain. Green from {ok} m, amber from {warn} to {ok} m, red below {warn} m.',
  ),
  limitsLow: bi(
    'Onde o voo passa mais perto do relevo. Vermelho abaixo de {floor} m: mais baixo do que a altura pedida e a tolerância deixam.',
    'Where the flight passes closest to the terrain. Red below {floor} m: lower than the requested height and the tolerance allow.',
  ),
  summary: bi('Resumo do perfil', 'Profile summary'),
  reference: bi('Referência (descolagem)', 'Reference (take-off)'),
  refBase: bi('base', 'base'),
  refAreaMin: bi('mínima da área', 'lowest of the area'),
  refBases: bi('a mais baixa das zonas das bases', 'lowest of the base zones'),
  refZone: bi('zona da base', 'base zone'),
  refCalibration: bi('ponto de calibração', 'calibration point'),
  length: bi('Percurso', 'Route length'),
  lengthNote: bi(
    'só o que se voa, sem as passagens entre voos',
    'only what is flown, without the jumps between flights',
  ),
  waypoints: bi('Waypoints', 'Waypoints'),
  waypointsNote: bi('dos {n} voos', 'of the {n} flights'),
  axisDist: bi('Distância acumulada', 'Cumulative distance'),
  axisLine: bi('Distância na linha', 'Distance along the line'),
  view: bi('O que o gráfico mostra', 'What the chart shows'),
  viewHeight: bi('Altura ao terreno', 'Height above terrain'),
  viewAltitude: bi('Altitude', 'Altitude'),
  band: bi('altura pedida {h} m ± {t} m', 'requested height {h} m ± {t} m'),
  bandKey: bi('Altura pedida e tolerância', 'Requested height and tolerance'),
  aboveGround: bi('do terreno', 'above terrain'),
  altitude: bi('altitude', 'altitude'),
  goLowest: bi('Ir ao ponto mais baixo', 'Go to the lowest point'),
  prevLine: bi('Linha anterior', 'Previous line'),
  nextLine: bi('Linha seguinte', 'Next line'),
  lineOf: bi('Linha {i} de {n}', 'Line {i} of {n}'),
  controlOf: bi('Controlo {i} de {n}', 'Control {i} of {n}'),
  linesN: bi('{n} linhas', '{n} lines'),
  whole: bi('Ver tudo', 'Show all'),
  zoomIn: bi('Aproximar', 'Zoom in'),
  zoomOut: bi('Afastar', 'Zoom out'),
  strip: bi('O percurso inteiro, com a parte que se vê', 'The whole route, with the part shown'),
  marksTolerance: bi(
    'Os pontos marcam as linhas que passam abaixo da tolerância. Toque numa linha para a ver.',
    'The dots mark the lines that go below the tolerance. Tap a line to see it.',
  ),
  marksLow: bi(
    'Os pontos marcam as linhas que passam a menos de {m} m do terreno. Toque numa linha para a ver.',
    'The dots mark the lines that pass less than {m} m from the terrain. Tap a line to see it.',
  ),
  noTerrain: bi(
    'Sem dados de relevo — mostra-se apenas a linha de voo.',
    'No terrain data — only the flight line is shown.',
  ),
  allFlights: bi(
    '«Tudo» junta os {n} voos; um voo sozinho usa a cota de referência da zona da sua base.',
    '“All” joins the {n} flights; a single flight uses the reference elevation of its base’s zone.',
  ),
  gaps: bi(
    'As falhas no perfil são zonas sem relevo ou a passagem de um voo para o seguinte.',
    'Gaps in the profile are areas without terrain or the jump from one flight to the next.',
  ),
  empty: bi(
    'São precisos pelo menos dois waypoints para traçar o perfil.',
    'At least two waypoints are needed to draw the profile.',
  ),
  na: bi('sem dados', 'no data'),
}

const CLEAR_OK_M = 30 // folga confortável
const CLEAR_WARN_M = CLEARANCE_WARN_M // folga no limite

/**
 * Cores da folga mínima: verde ≥ 30 m, âmbar 15–30 m, vermelho < 15 m (o
 * cartão em destaque e o traço no gráfico). Num levantamento magnético baixo, `floorM`: a
 * folga que a altura pedida deixa (magClearanceFloorM), verde daí para cima.
 */
function clearanceTone(v, floorM = null) {
  if (v == null || !Number.isFinite(v)) {
    return {
      key: 'none',
      box: 'border-slate-700 bg-surface',
      title: 'text-slate-300',
      text: 'text-slate-200',
      note: 'text-slate-400',
      stroke: '#94a3b8',
      icon: IconChart,
    }
  }
  if (v >= (floorM ?? CLEAR_OK_M)) {
    return {
      key: 'ok',
      box: 'border-[#1F5C47] bg-[#0D2A21]',
      title: 'text-emerald-200',
      text: 'text-emerald-300',
      note: 'text-[#9DD9C0]',
      stroke: '#34d399',
      icon: IconCheckCircle,
    }
  }
  if (floorM == null && v >= CLEAR_WARN_M) {
    return {
      key: 'warn',
      box: 'border-[#6B4A12] bg-[#1F170A]',
      title: 'text-amber-200',
      text: 'text-amber-300',
      note: 'text-amber-100/80',
      stroke: '#fbbf24',
      icon: IconWarning,
    }
  }
  return {
    key: 'danger',
    box: 'border-[#7A2530] bg-[#2B1215]',
    title: 'text-red-200',
    text: 'text-red-300',
    note: 'text-red-100/80',
    stroke: '#f87171',
    icon: IconBlocked,
  }
}

/* ---------------- Peças de UI ---------------- */

/** Uma linha do resumo: o rótulo à esquerda, o valor à direita e uma nota por baixo. */
function Row({ label, value, note = null, testId, first = false }) {
  return (
    <div
      data-testid={testId}
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-[7px] ${
        first ? '' : 'border-t border-slate-800'
      }`}
    >
      <dt className="text-[12.5px] text-slate-300">{label}</dt>
      <dd className="m-0 whitespace-nowrap text-[13.5px] font-medium tabular-nums text-slate-100">
        {value}
      </dd>
      {note && (
        <dd className="col-span-2 m-0 mt-0.5 text-xs leading-snug text-slate-400">{note}</dd>
      )}
    </div>
  )
}

/** Símbolo de 22 × 12 da legenda do gráfico. */
function Key({ children, label }) {
  return (
    <span className="inline-flex items-center gap-[7px]">
      <svg aria-hidden="true" width="22" height="12" viewBox="0 0 22 12">
        {children}
      </svg>
      {label}
    </span>
  )
}

/* ---------------- Componente ---------------- */

export default function ElevationProfile({
  terrain,
  waypoints,
  breaks = null,
  refElev,
  reference = null,
  blocks,
  routeLines = null,
  target = null,
  colorOf = null,
  floorM = null,
  onClose,
}) {
  const L = useL()
  const [sel, setSel] = useState('all')
  const boxRef = useRef(/** @type {HTMLDivElement|null} */ (null))
  useDialogFocus(boxRef)

  useEscape(boxRef, () => onClose?.())

  const blockList = useMemo(
    () =>
      (Array.isArray(blocks) ? blocks : []).filter(
        (b) => b && Array.isArray(b.waypoints) && b.waypoints.length >= 2,
      ),
    [blocks],
  )

  // Se os blocos mudarem e a seleção deixar de existir, volta a "Tudo".
  const active = blockList.some((b) => String(b.id) === sel) ? sel : 'all'

  // Um bloco com cota de referência própria (bases múltiplas: a zona da sua
  // base) usa-a; a rota inteira usa a comum
  const selected = active !== 'all' ? blockList.find((x) => String(x.id) === active) : null
  const wps = useMemo(
    () => (selected ? selected.waypoints : Array.isArray(waypoints) ? waypoints : []),
    [selected, waypoints],
  )
  const ref = Number.isFinite(selected?.refElev) ? selected.refElev : refElev
  const shownRef = selected?.reference ?? reference

  // a rota inteira com bases tem saltos entre voos; um bloco só, não
  const wpBreaks = selected ? null : breaks
  const p = useMemo(() => buildProfile(wps, terrain, ref, wpBreaks), [wps, terrain, ref, wpBreaks])

  // as linhas do que se vê: as do voo, as de todos os voos ou as da rota sem divisão
  const lines = useMemo(() => {
    if (!p.ok) return []
    const flights = selected
      ? [selected]
      : blockList.length
        ? blockList
        : routeLines
          ? [{ ...routeLines, waypoints: wps }]
          : []
    return profileLines(flights, p.nodes)
  }, [p, selected, blockList, routeLines, wps])

  // a janela que se vê; outra rota volta a mostrar-se inteira
  const [view, setView] = useState(/** @type {{p: any, range: any}|null} */ (null))
  const whole = { from: 0, to: p.totalM }
  const range = view?.p === p ? view.range : whole
  const setRange = (r) => setView({ p, range: r })
  const isWhole = range.to - range.from >= p.totalM * 0.999
  const [mode, setMode] = useState(/** @type {'height'|'altitude'} */ ('height'))
  const shownMode = p.hasTerrain ? mode : 'altitude'

  const lowM = lowLimitM(target)
  const dangerM = floorM ?? Math.min(CLEAR_WARN_M, lowM)
  const marks = useMemo(
    () =>
      lines.flatMap((l, index) => {
        const v = lowestIn(p.samples, l)?.agl
        return v < lowM ? [{ index, danger: v < dangerM }] : []
      }),
    [lines, p, lowM, dangerM],
  )
  const lineAt = isWhole ? -1 : lineInView(lines, range)
  const line = lines[lineAt] ?? null
  const sameKind = line ? lines.filter((l) => l.control === line.control).length : 0
  const step = (by) => {
    const mid = (range.from + range.to) / 2
    const next =
      lineAt >= 0
        ? lineAt + by
        : isWhole
          ? by > 0
            ? 0
            : lines.length - 1
          : by > 0
            ? lines.findIndex((l) => l.from > mid)
            : lines.filter((l) => l.to < mid).length - 1
    if (lines[next]) setRange(lineRange(lines[next], p.totalM))
  }
  const low = p.hasTerrain ? (isWhole ? p.worst : lowestIn(p.samples, range)) : null
  const zoom = (f) => setRange(zoomRange(range, f, (range.from + range.to) / 2, p.totalM))

  const tone = clearanceTone(p.aglMin, floorM)
  // os voos do selector, com a cor da base de cada um (com bases)
  const choices = [
    { key: 'all', label: L(TXT.all), color: null },
    ...blockList.map((b, i) => {
      const n = Number(b.id)
      return {
        key: String(b.id),
        label: b.label
          ? String(b.label)
          : Number.isFinite(n)
            ? `B${String(n).padStart(2, '0')}`
            : String(b.id ?? i + 1),
        color: colorOf?.(b.id) ?? null,
      }
    }),
  ]
  const tinted = choices.some((c) => c.color)
  // com bases, cada voo sozinho usa a cota da zona da sua base
  const zoneRefs = blockList.some((b) => Number.isFinite(b.refElev))
  const ToneIcon = tone.icon
  const clearanceValue = p.hasTerrain ? fmtM(p.aglMin, 1) : L(TXT.na)
  const refNote = !shownRef
    ? null
    : shownRef.source === 'zone'
      ? `${L(TXT.refZone)} ${shownRef.base ?? ''}`.trim()
      : shownRef.source === 'calibration'
        ? L(TXT.refCalibration)
        : L(
            shownRef.source === 'base'
              ? TXT.refBase
              : shownRef.source === 'bases'
                ? TXT.refBases
                : TXT.refAreaMin,
          )
  return (
    <div className={`${BACKDROP} z-2600 bg-[rgba(4,7,15,0.78)]`} onClick={onClose}>
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
        aria-describedby="profile-sub"
        data-testid="elevation-profile"
        tabIndex={-1}
        className={`${WINDOW} max-w-[1200px] border-slate-700`}
        onClick={(e) => e.stopPropagation()}
      >
        <WindowHeader
          id="profile-title"
          subtitleId="profile-sub"
          className="py-3.5 pl-5 pr-4"
          iconClass="flex h-9 w-9 flex-none items-center justify-center rounded-[9px] border border-[#1E2E4A] bg-[#10233A] text-sky-300"
          icon={<IconChart className="h-[18px] w-[18px]" />}
          title={L(TXT.title)}
          subtitle={L(TXT.subtitle)}
        >
          <CloseKeyButton text={L(TXT.close)} title={L(TXT.closeTitle)} onClick={onClose} />
        </WindowHeader>

        <div className="min-h-0 overflow-y-auto">
          {/* Seletor de bloco */}
          {blockList.length > 0 && (
            <div className="px-5 pt-3.5">
              <div className="mb-2 flex items-baseline justify-between gap-3 text-xs text-slate-400">
                <span>{L(TXT.selection)}</span>
                {tinted && <span>{L(TXT.byBase)}</span>}
              </div>
              <div
                role="group"
                aria-label={L(TXT.selectionGroup)}
                data-testid="profile-selection"
                // colunas iguais: com muitos voos, as linhas de baixo alinham com as de cima
                className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-0.5 rounded-[9px] border border-slate-800 bg-field p-[3px]"
              >
                {choices.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={active === c.key}
                    onClick={() => setSel(c.key)}
                    className={`flex h-[34px] min-w-0 items-center justify-center gap-[5px] whitespace-nowrap rounded-md px-1 text-[12.5px] tabular-nums transition-colors ${
                      active === c.key
                        ? 'bg-[#1E3A52] font-semibold text-sky-100'
                        : 'font-medium text-slate-200 hover:bg-raised'
                    }`}
                  >
                    {c.color && (
                      <span
                        aria-hidden="true"
                        className="h-[7px] w-[7px] flex-none rounded-full"
                        style={{ background: c.color }}
                      />
                    )}
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!p.ok ? (
            <p className="m-0 px-5 py-10 text-center text-sm text-slate-400">{L(TXT.empty)}</p>
          ) : (
            <div className="grid gap-5 px-5 pb-5 pt-4 lg:grid-cols-[minmax(0,1fr)_290px]">
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                  <div
                    role="group"
                    aria-label={L(TXT.view)}
                    className="flex gap-0.5 rounded-[9px] border border-slate-800 bg-field p-[3px]"
                  >
                    {['height', 'altitude'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        data-testid={`profile-mode-${m}`}
                        aria-pressed={shownMode === m}
                        disabled={m === 'height' && !p.hasTerrain}
                        onClick={() => setMode(/** @type {any} */ (m))}
                        className={`h-[38px] rounded-md px-3.5 text-[13px] transition-colors disabled:opacity-40 ${
                          shownMode === m
                            ? 'bg-[#1E3A52] font-semibold text-sky-100'
                            : 'font-medium text-slate-200 hover:bg-raised'
                        }`}
                      >
                        {L(m === 'height' ? TXT.viewHeight : TXT.viewAltitude)}
                      </button>
                    ))}
                  </div>
                  {p.worst && (
                    <button
                      type="button"
                      data-testid="profile-go-lowest"
                      onClick={() => setRange(lowestRange(p.worst, lines, p.totalM))}
                      className={`inline-flex h-11 items-center gap-2 rounded-lg border px-3.5 text-[13px] font-medium ${tone.box} ${tone.title}`}
                    >
                      <ToneIcon className="h-4 w-4" />
                      {L(TXT.goLowest)} · {clearanceValue}
                    </button>
                  )}
                </div>
                <ProfileChart
                  profile={p}
                  range={range}
                  mode={shownMode}
                  target={target}
                  lowM={lowM}
                  dangerM={dangerM}
                  low={low}
                  lowStroke={clearanceTone(low?.agl, floorM).stroke}
                  origin={line ? line.from : 0}
                  onRange={setRange}
                  text={{
                    titleHeight: L(TXT.viewHeight),
                    titleAltitude: L(TXT.title),
                    axis: L(line ? TXT.axisLine : TXT.axisDist),
                    band: target
                      ? L(TXT.band, {
                          h: +target.heightM.toFixed(1),
                          t: +target.toleranceM.toFixed(1),
                        })
                      : '',
                    aboveGround: L(TXT.aboveGround),
                    altitude: L(TXT.altitude),
                    noGround: L(TXT.na),
                  }}
                />
                <div className="mb-2 mt-3 flex flex-wrap items-center gap-2">
                  {lines.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label={L(TXT.prevLine)}
                        title={L(TXT.prevLine)}
                        data-testid="profile-prev"
                        disabled={lineAt === 0}
                        onClick={() => step(-1)}
                        className={`${buttonClass('secondary', 'icon')} h-11! w-11!`}
                      >
                        <IconChevronRight className="h-4 w-4 rotate-180" />
                      </button>
                      <span
                        data-testid="profile-line"
                        aria-live="polite"
                        className="min-w-[104px] text-center text-[13.5px] font-semibold tabular-nums"
                      >
                        {line
                          ? L(line.control ? TXT.controlOf : TXT.lineOf, { i: line.n, n: sameKind })
                          : L(TXT.linesN, { n: lines.length })}
                      </span>
                      <button
                        type="button"
                        aria-label={L(TXT.nextLine)}
                        title={L(TXT.nextLine)}
                        data-testid="profile-next"
                        disabled={lineAt === lines.length - 1}
                        onClick={() => step(1)}
                        className={`${buttonClass('secondary', 'icon')} h-11! w-11!`}
                      >
                        <IconChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    data-testid="profile-whole"
                    disabled={isWhole}
                    onClick={() => setRange(whole)}
                    className={`${buttonClass('secondary', 'md')} h-11!`}
                  >
                    {L(TXT.whole)}
                  </button>
                  <span className="ml-auto flex gap-2">
                    {[
                      ['out', '−', 2, isWhole],
                      ['in', '+', 0.5, range.to - range.from <= PROFILE_MIN_WINDOW_M],
                    ].map(([id, sign, f, off]) => (
                      <button
                        key={String(id)}
                        type="button"
                        aria-label={L(id === 'in' ? TXT.zoomIn : TXT.zoomOut)}
                        title={L(id === 'in' ? TXT.zoomIn : TXT.zoomOut)}
                        data-testid={`profile-zoom-${id}`}
                        disabled={Boolean(off)}
                        onClick={() => zoom(Number(f))}
                        className={`${buttonClass('secondary', 'icon')} h-11! w-11! text-lg!`}
                      >
                        {sign}
                      </button>
                    ))}
                  </span>
                </div>
                <ProfileStrip
                  profile={p}
                  range={range}
                  lines={lines}
                  marks={marks}
                  onRange={setRange}
                  label={L(TXT.strip)}
                />
                {marks.length > 0 && (
                  <p
                    data-testid="profile-marks-note"
                    className="m-0 mt-1.5 text-xs leading-normal text-slate-400"
                  >
                    {L(target ? TXT.marksTolerance : TXT.marksLow, { m: CLEAR_WARN_M })}
                  </p>
                )}

                {/* Legenda */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-slate-200">
                  <Key label={L(TXT.flight)}>
                    <path d="M1 6h20" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" />
                  </Key>
                  {shownMode === 'altitude' ? (
                    <Key label={L(TXT.terrain)}>
                      <path d="M1 4h20v8H1z" fill="#B45309" fillOpacity="0.45" />
                      <path d="M1 4h20" stroke="#F59E0B" strokeWidth="1.6" />
                    </Key>
                  ) : (
                    target && (
                      <Key label={L(TXT.bandKey)}>
                        <path d="M1 1h20v10H1z" fill={BAND} fillOpacity="0.25" />
                        <path d="M1 6h20" stroke="#34D399" strokeDasharray="4 3" />
                      </Key>
                    )
                  )}
                  <Key label={L(TXT.clearance)}>
                    <path
                      d="M11 3v9"
                      stroke={tone.stroke}
                      strokeWidth="1.6"
                      strokeDasharray="2.5 2"
                    />
                    <circle cx="11" cy="2.6" r="2.2" fill={tone.stroke} />
                  </Key>
                </div>
                <p className="m-0 mt-2 max-w-[820px] text-xs leading-normal text-slate-400">
                  {!selected && zoneRefs && blockList.length > 1
                    ? `${L(TXT.allFlights, { n: blockList.length })} `
                    : ''}
                  {p.hasTerrain ? L(TXT.gaps) : L(TXT.noTerrain)}
                </p>
              </div>

              {/* Resumo: a folga mínima em destaque, com os limites, e os valores */}
              <aside aria-label={L(TXT.summary)} className="flex min-w-0 flex-col gap-2.5">
                <div
                  data-testid="profile-clearance"
                  data-tone={tone.key}
                  className={`rounded-[10px] border px-3.5 py-3 ${tone.box}`}
                >
                  <div
                    className={`flex items-center gap-2 text-[12.5px] font-medium ${tone.title}`}
                  >
                    <ToneIcon className="h-4 w-4" />
                    {L(TXT.clearance)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                    <span
                      data-testid="profile-clearance-value"
                      className={`text-2xl font-semibold tabular-nums tracking-[-0.01em] ${tone.text}`}
                    >
                      {clearanceValue}
                    </span>
                    {p.hasTerrain && (
                      <span className={`text-[12.5px] tabular-nums ${tone.title}`}>
                        {L(TXT.clearanceAt, { d: fmtDist(p.worst.d, p.totalM) })}
                      </span>
                    )}
                  </div>
                  <p
                    data-testid="profile-limits"
                    className={`m-0 mt-1.5 text-xs leading-snug ${tone.note}`}
                  >
                    {floorM == null
                      ? L(TXT.limits, { ok: CLEAR_OK_M, warn: CLEAR_WARN_M })
                      : L(TXT.limitsLow, { floor: Math.round(floorM) })}
                  </p>
                </div>
                <dl className="m-0 rounded-[10px] border border-slate-800 bg-surface px-3.5 py-0.5">
                  <Row
                    first
                    testId="profile-agl"
                    label={L(TXT.agl)}
                    value={
                      p.hasTerrain
                        ? `${Math.round(p.aglMin)} – ${Math.round(p.aglMax)} m`
                        : L(TXT.na)
                    }
                  />
                  <Row
                    testId="profile-terrain"
                    label={L(TXT.terrain)}
                    value={
                      p.hasTerrain ? `${Math.round(p.gMin)} – ${Math.round(p.gMax)} m` : L(TXT.na)
                    }
                  />
                  {shownRef?.elev != null && (
                    <Row
                      testId="profile-ref"
                      label={L(TXT.reference)}
                      value={`${Math.round(shownRef.elev)} m`}
                      note={refNote}
                    />
                  )}
                  <Row
                    testId="profile-length"
                    label={L(TXT.length)}
                    value={fmtDist(p.totalM, p.totalM)}
                    note={wpBreaks?.length ? L(TXT.lengthNote) : null}
                  />
                  <Row
                    testId="profile-wps"
                    label={L(TXT.waypoints)}
                    value={p.wpCount}
                    note={
                      !selected && blockList.length > 1
                        ? L(TXT.waypointsNote, { n: blockList.length })
                        : null
                    }
                  />
                </dl>
              </aside>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
