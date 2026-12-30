// Mapa: as camadas da legenda.
import { CALIBRATION_COLOR } from '../../mission/calibrationFlight.js'

/**
 * Camadas da missão na legenda do mapa: o grupo Leaflet de cada uma, o
 * texto e o símbolo, com as cores com que esta página as desenha. A
 * legenda só mostra as que têm conteúdo.
 */
export const LEGEND_LAYERS = [
  { key: 'polygon', label: 'legend.area', kind: 'area', color: '#38bdf8' },
  { key: 'buffer', label: 'legend.buffer', kind: 'dashed', color: '#f59e0b' },
  { key: 'lines', label: 'legend.lines', kind: 'lines', color: '#22d3ee' },
  {
    key: 'calibration',
    label: 'legend.calibration',
    kind: 'calibration',
    color: CALIBRATION_COLOR,
  },
  { key: 'imu', label: 'legend.imu', kind: 'imu', color: CALIBRATION_COLOR },
  { key: 'done', label: 'legend.done', kind: 'done', color: '#10b981' },
  { key: 'flown', label: 'legend.flown', kind: 'flown', color: '#34d399' },
  { key: 'photos', label: 'legend.photos', kind: 'photos', color: '#fde68a' },
  { key: 'gcps', label: 'legend.gcps', kind: 'gcp', color: '#fde047' },
  { key: 'bases', label: 'legend.bases', kind: 'base', color: '#38bdf8' },
  { key: 'inspect', label: 'legend.inspect', kind: 'inspect', color: '#f97316' },
  { key: 'corridor', label: 'legend.corridor', kind: 'corridor', color: '#f97316' },
  { key: 'face', label: 'legend.face', kind: 'face', color: '#f97316' },
  { key: 'orbit', label: 'legend.orbit', kind: 'orbit', color: '#38bdf8' },
  { key: 'circular', label: 'legend.circular', kind: 'circular', color: '#fde047' },
]

/** As camadas do plano da área, que nos outros modos ficam em segundo plano. */
export const AREA_LAYERS = new Set([
  'polygon',
  'buffer',
  'lines',
  'calibration',
  'imu',
  'gcps',
  'inspect',
])
