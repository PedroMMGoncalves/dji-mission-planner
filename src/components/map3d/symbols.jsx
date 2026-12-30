// Vista 3D: os símbolos da legenda, nas cores com que a cena desenha cada camada.

import { CALIBRATION_COLOR } from '../../mission/calibrationFlight.js'
import { ZONE_3D } from './options.js'

/* --- legenda: os símbolos nas cores com que a cena desenha cada camada --- */

/** As cores distintas de uma lista, pela ordem (até `max`). */
export const distinct = (colors, max = 4) => [...new Set(colors.filter(Boolean))].slice(0, max)

/** Caixa de 28 × 20 dos símbolos. */
const Sym = ({ children }) => (
  <svg aria-hidden="true" width="28" height="20" viewBox="0 0 28 20" className="flex-none">
    {children}
  </svg>
)

/** A rampa hipsométrica da cena (hypsoColor), como gradiente SVG. */
export const Ramp = ({ id }) => (
  <defs>
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#2f6b3d" />
      <stop offset="0.5" stopColor="#8a6636" />
      <stop offset="1" stopColor="#f1f5f9" />
    </linearGradient>
  </defs>
)

/**
 * Símbolo de cada camada: o relevo (a rampa das cotas, ou a imagem de
 * satélite), o contorno da área, os blocos, a rota e os waypoints nas cores
 * dos voos (ou o ciano com o realce âmbar), as fotos, as bases com a zona e
 * os alvos GCP.
 */
export function symbolOf(
  key,
  { imagery, pieces, blocks, bases, zones = [], calibrationOut = false },
) {
  if (key === 'terrain')
    return imagery === 'ok' ? (
      <Sym>
        <rect x="2" y="4" width="24" height="12" rx="2.5" fill="#55624a" />
        <path
          d="M2 12 9 8l5 4 5-3 7 4v1.5a2.5 2.5 0 0 1-2.5 2.5h-19A2.5 2.5 0 0 1 2 13.5Z"
          fill="#8a7b62"
        />
      </Sym>
    ) : (
      <Sym>
        <Ramp id="map3d-ramp-mini" />
        <rect x="2" y="4" width="24" height="12" rx="2.5" fill="url(#map3d-ramp-mini)" />
      </Sym>
    )
  if (key === 'calibration')
    return (
      <Sym>
        <path d="M2 10h24" stroke="#ffffff" strokeWidth="6" />
        <path
          d="M2 10h24"
          stroke={CALIBRATION_COLOR}
          strokeWidth="3"
          strokeDasharray={calibrationOut ? '5 4' : undefined}
        />
      </Sym>
    )
  if (key === 'imu')
    return (
      <Sym>
        <circle cx="14" cy="10" r="7.5" fill="none" stroke={CALIBRATION_COLOR} strokeWidth="2" />
        <circle cx="14" cy="10" r="3" fill={CALIBRATION_COLOR} stroke="#ffffff" />
      </Sym>
    )
  if (key === 'area')
    return (
      <Sym>
        <rect
          x="3"
          y="4"
          width="22"
          height="12"
          rx="1.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.6"
        />
      </Sym>
    )
  if (key === 'zones')
    return (
      <Sym>
        {zones.map((c, i) => (
          <rect
            key={c}
            x={zones.length > 1 ? 2 + i * 13 : 6}
            y="4"
            width={zones.length > 1 ? 11 : 16}
            height="12"
            fill={c}
            fillOpacity={c === ZONE_3D.noFly ? 0.35 : 0}
            stroke={c}
            strokeWidth="1.5"
            strokeDasharray={c === ZONE_3D.noFly ? undefined : '3 2'}
          />
        ))}
      </Sym>
    )
  if (key === 'blocks') {
    const c = blocks.length ? blocks : ['#22d3ee']
    return (
      <Sym>
        {[
          [2, 3],
          [15, 3],
          [2, 11],
          [15, 11],
        ].map(([x, y], i) => (
          <rect
            key={i}
            x={x}
            y={y}
            width="11"
            height="6.5"
            fill="none"
            stroke={c[i % c.length]}
            strokeWidth="1.5"
          />
        ))}
      </Sym>
    )
  }
  if (key === 'route')
    return pieces ? (
      <Sym>
        {['M2 14 8 6', 'M8 6l6 8', 'M14 14l6-8', 'M20 6l6 8'].map((d, i) => (
          <path
            key={d}
            d={d}
            stroke={pieces[i % pieces.length]}
            strokeWidth="2"
            strokeLinecap="round"
          />
        ))}
      </Sym>
    ) : (
      <Sym>
        <path
          d="M2 14 8 6l6 8 6-8 6 8"
          fill="none"
          stroke="#fbbf24"
          strokeOpacity="0.55"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M2 14 8 6l6 8 6-8 6 8"
          fill="none"
          stroke="#22d3ee"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </Sym>
    )
  if (key === 'waypoints') {
    const c = pieces ?? ['#22d3ee']
    return (
      <Sym>
        {[4.5, 11, 17.5, 24].map((x, i) => (
          <circle key={x} cx={x} cy="10" r="2.6" fill={c[i % c.length]} />
        ))}
      </Sym>
    )
  }
  if (key === 'photos')
    return (
      <Sym>
        {[4, 9.3, 14.6, 19.9, 25.2].map((x) => (
          <circle key={x} cx={x} cy="10" r="2.2" fill="#fde68a" />
        ))}
      </Sym>
    )
  if (key === 'bases') {
    const c = bases[0] ?? '#f59e0b'
    return (
      <Sym>
        <circle
          cx="14"
          cy="10"
          r="8"
          fill="none"
          stroke={c}
          strokeOpacity="0.9"
          strokeWidth="1.3"
        />
        <circle cx="14" cy="10" r="3.4" fill={c} />
      </Sym>
    )
  }
  return (
    <Sym>
      <rect
        x="9"
        y="5"
        width="10"
        height="10"
        fill="#facc15"
        stroke="#0f172a"
        transform="rotate(45 14 10)"
      />
    </Sym>
  )
}
