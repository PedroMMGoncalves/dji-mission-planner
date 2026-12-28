/**
 * Com o rectângulo ou o quadrado pelo centro na mão: o que faz o próximo clique no mapa,
 * e como se larga a ferramenta. Posta a forma, ela continua na mão, para acertar o sítio.
 */
import { useT } from '../i18n.jsx'
import MapBar from './MapBar.jsx'

/**
 * @param {{map: any, columnRef: {current: HTMLElement|null}, placed: boolean}} props
 *   `placed`: a forma já está no mapa
 */
export default function AnchorBar({ map, columnRef, placed }) {
  const t = useT()
  return (
    <MapBar map={map} columnRef={columnRef} label={t('anchor.bar')} testId="anchor-bar">
      <span role="status">{t(placed ? 'anchor.move' : 'anchor.place')}</span>
    </MapBar>
  )
}
