// Vista 3D: as camadas da cena na legenda e as opções do exagero vertical.

/** Camadas da cena na legenda: um THREE.Group por chave (só as que têm conteúdo). */
export const LEGEND_3D = [
  { key: 'terrain', label: 'legend.terrain' },
  { key: 'area', label: 'legend.area' },
  { key: 'zones', label: 'legend.zones' },
  { key: 'blocks', label: 'legend.blocks' },
  { key: 'route', label: 'legend.route' },
  { key: 'calibration', label: 'legend.calibration' },
  { key: 'imu', label: 'legend.imu' },
  { key: 'waypoints', label: 'legend.waypoints' },
  { key: 'photos', label: 'legend.photos' },
  { key: 'bases', label: 'legend.bases' },
  { key: 'gcps', label: 'legend.gcps' },
]
/** As zonas de exclusão, nas cores do mapa: a não sobrevoar e só sem levantamento. */
export const ZONE_3D = Object.freeze({ noFly: '#f87171', survey: '#e2e8f0' })
export const EXAG_OPTIONS = [
  { value: 1, label: '1×' },
  { value: 1.5, label: '1,5×' },
  { value: 2, label: '2×' },
]
