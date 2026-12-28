// Cartão 2 do painel da área: copiar as coordenadas dos vértices, da área ou da zona
// de que há um vértice seleccionado no mapa (#274). Serve também a área feita de células,
// em que não se selecciona nenhum.
import { useCoordSystem } from '../../hooks/useCoordSystem.js'
import { CoordSystemSelect, CopyCoordinates } from '../CoordControls.jsx'
import { GroupLabel } from './shared.jsx'

/** @param {{t: (key: string) => string, target: {n: number|null, ring: number[][]}}} props */
export default function AreaCoordinates({ t, target }) {
  const { system, choose } = useCoordSystem(target.ring[0])
  return (
    <div className="flex flex-col gap-2" data-testid="area-coordinates">
      <GroupLabel>{t('coord.title')}</GroupLabel>
      <CoordSystemSelect system={system} onChange={choose} />
      <CopyCoordinates ring={target.ring} zoneNumber={target.n} system={system} />
    </div>
  )
}
