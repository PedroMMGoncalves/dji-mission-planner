/**
 * Os parâmetros de voo que valem com o sensor escolhido: os escritos no
 * painel, com o que o sensor impõe (sensorParams) e sem os controlos que ele
 * não usa (sensorControls), que passam ao valor que se voa. Um gimbal a −45°
 * ou um rumo fixo escritos para uma câmara não mudam nada numa L3, e não se
 * podem mostrar nem imprimir como se mudassem.
 *
 * É daqui que lêem o plano, a exportação, o painel, o relatório e as fichas
 * (useAreaParams e planFromProject); os escritos (`rawParams`) são só para
 * gravar. Lógica pura.
 */
import { sensorControls } from '../data/sensorTypes.js'
import { sensorParams } from './magnetometer.js'
import { withSmartOblique } from './smartOblique.js'

/**
 * @param {Record<string, any>} params os escritos (DEFAULT_PARAMS)
 * @param {{type: string, pointCloud?: any, smartOblique?: {views: number}}} sensor o sensor resolvido (resolveSensor)
 * @param {number} speed a velocidade escrita, já limitada à aeronave (m/s); a que se voa
 *   só é outra com uma câmara (areaFlight), em que nada aqui depende dela
 * @returns {Record<string, any>} o mesmo objecto quando o sensor usa tudo
 */
export function effectiveParams(params, sensor, speed) {
  const own = withSmartOblique(sensorParams(params, sensor.type, speed, sensor), sensor)
  const uses = sensorControls(sensor)
  if (uses.trigger && uses.gimbal && uses.heading) return own
  return {
    ...own,
    ...(uses.trigger ? {} : { triggerMode: 'distance', intervalMode: 'auto' }),
    ...(uses.gimbal ? {} : { gimbalPitch: -90 }),
    ...(uses.heading ? {} : { headingMode: 'route' }),
  }
}
