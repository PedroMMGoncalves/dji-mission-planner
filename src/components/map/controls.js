// Mapa: o zoom e o controlo de camadas, na língua activa.
import L from 'leaflet'

/** Ícones do zoom e das camadas (traço, na cor do texto), em HTML para o Leaflet. */
const svgIcon = (size, sw, body) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const ICON_ZOOM_IN = svgIcon(18, 2, '<path d="M12 5v14M5 12h14"/>')
const ICON_ZOOM_OUT = svgIcon(18, 2, '<path d="M5 12h14"/>')
const ICON_LAYERS = svgIcon(
  20,
  1.8,
  '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
)

/** A atribuição de cada camada na língua activa; o Leaflet só a lê ao juntar a camada. */
function creditIn(map, credits, t) {
  for (const [layer, key] of credits ?? []) {
    const shown = map.hasLayer(layer)
    if (shown && layer.options.attribution)
      map.attributionControl.removeAttribution(layer.options.attribution)
    layer.options.attribution = t(key)
    if (shown) map.attributionControl.addAttribution(layer.options.attribution)
  }
}

/**
 * Refaz o zoom e o controlo de camadas com os nomes na língua activa.
 * @param {{
 *   mapRef: any,
 *   layersRef: any,
 *   t: (key: string, vars?: Record<string, any>) => string,
 * }} o
 */
export function addControls({ mapRef, layersRef, t }) {
  const map = mapRef.current
  const refs = layersRef.current
  if (!map || !refs?.baseLayers) return
  creditIn(map, refs.credits, t)
  if (refs.zoomControl) map.removeControl(refs.zoomControl)
  if (refs.layersControl) map.removeControl(refs.layersControl)
  refs.zoomControl = L.control
    .zoom({
      position: 'topleft',
      zoomInText: ICON_ZOOM_IN,
      zoomInTitle: t('map.zoomIn'),
      zoomOutText: ICON_ZOOM_OUT,
      zoomOutTitle: t('map.zoomOut'),
    })
    .addTo(map)
  refs.layersControl = L.control
    .layers(
      {
        [t('map.hybrid')]: refs.baseLayers.hybrid,
        [t('map.satellite')]: refs.baseLayers.sat,
        [t('map.topo')]: refs.baseLayers.topo,
        OpenStreetMap: refs.baseLayers.osm,
      },
      {
        [t('map.municipalities')]: refs.caopOverlays.municipios,
        [t('map.parishes')]: refs.caopOverlays.freguesias,
        [t('map.geo50k')]: refs.geologia.geo50k,
        [t('map.geo200k')]: refs.geologia.geo200k,
        [t('map.geo500k')]: refs.geologia.geo500k,
        [t('map.geo1m')]: refs.geologia.geo1m,
        [t('map.magnetic')]: refs.geologia.magnetic,
        [t('map.viewsheds')]: refs.viewshed,
        [t('map.airspace')]: refs.airspace,
      },
      { position: 'topleft' },
    )
    .addTo(map)
  // o botão que abre a lista: o ícone em traço e o nome na língua activa
  const toggle = refs.layersControl.getContainer()?.querySelector('.leaflet-control-layers-toggle')
  if (toggle) {
    toggle.innerHTML = ICON_LAYERS
    toggle.title = t('map.layers')
    toggle.setAttribute('aria-label', t('map.layers'))
  }
}
