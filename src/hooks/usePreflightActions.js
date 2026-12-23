/**
 * As acções dos itens do preflight (src/mission/preflightActions.js) ligadas
 * ao estado: para cada item, o rótulo do botão e o que o clique faz. `leaves`
 * diz para onde a acção leva — o mapa ou o painel —, e a lista, que ficaria
 * por cima, fecha-se. Nada corre sem o clique.
 */
import { preflightAction } from '../mission/preflightActions.js'

export function usePreflightActions({
  t,
  missionMode,
  terrainState,
  geom,
  setMode,
  setWpmlVersion,
  onLeaveDay,
  openPlace,
  revealCard,
  showMode,
}) {
  const { terrain, terrainCovers, setTerrainFollow, handleLoadTerrain } = terrainState
  const context = {
    missionMode,
    // as mesmas condições dos controlos do painel
    canFollowTerrain: missionMode === 'area' && terrain.status === 'ready' && terrainCovers,
    canSplitBlocks: missionMode === 'area' && !geom.gridCells,
  }
  /** @returns {{label: string, onClick: () => void, leaves?: 'map'|'panel'}|null} */
  return (item) => {
    const a = preflightAction(item, context)
    if (!a) return null
    switch (a.do) {
      case 'open': {
        const place = t(a.place.title)
        return {
          label:
            a.place.mode === missionMode
              ? t('preflight.act.open', { place })
              : t('preflight.act.openIn', { place, mode: t(`mode.${a.place.mode}`) }),
          onClick: () => openPlace(a.place),
          leaves: 'panel',
        }
      }
      case 'go-mode':
        return {
          label: t('preflight.act.goMode', { mode: t(`mode.${a.mode}`) }),
          onClick: () => showMode(a.mode),
          leaves: 'panel',
        }
      case 'load-terrain':
        return { label: t('cp.terrain.downloadGlobal'), onClick: handleLoadTerrain }
      case 'follow-terrain':
        return {
          label: t('preflight.act.followTerrain'),
          onClick: () => setTerrainFollow((f) => ({ ...f, enabled: true })),
        }
      case 'split-blocks':
        return {
          label: t('preflight.act.splitBlocks'),
          onClick: () => geom.setSplitParam('mode', 'blocks'),
        }
      case 'set-wpml':
        return {
          label: t('preflight.act.setWpml', { v: a.version }),
          onClick: () => setWpmlVersion(a.version),
        }
      case 'mark-base':
        return {
          label: t('preflight.act.markBase'),
          onClick: () => {
            onLeaveDay()
            setMode('base')
          },
          leaves: 'map',
        }
      case 'pick-calibration':
        return {
          label: t('preflight.act.pickCalibration'),
          onClick: () => {
            onLeaveDay()
            setMode('magcal')
            // o cartão que tem o ponto diz que se está a escolher
            revealCard('voo')
          },
          leaves: 'map',
        }
      default:
        return null
    }
  }
}
