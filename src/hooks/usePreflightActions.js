/**
 * As acções dos itens do preflight (src/mission/preflightActions.js) ligadas
 * ao estado: para cada item, o rótulo de cada botão e o que o clique faz. `leaves`
 * diz para onde a acção leva — o mapa ou o painel —, e a lista, que ficaria
 * por cima, fecha-se. Nada corre sem o clique.
 */
import { proposalCost } from '../mission/lidarProposal.js'
import { preflightActionsFor, resolvePlace } from '../mission/preflightActions.js'

export function usePreflightActions({
  t,
  missionMode,
  terrainState,
  geom,
  // a cobertura do LiDAR: o que a resolve e o que o aplica (useLidarPlanning)
  lidar,
  // a folga por voo que faz os blocos caber na bateria (useBlockSlack)
  slack,
  // a altura que respeita o tecto do sensor (useHeightUnderCap)
  height = () => null,
  // o que liga os voos do magnetómetro (useFlightLinks)
  links,
  // o espaçamento que o objectivo do magnetómetro pede (usePreflightChanges)
  spacing,
  // «Propor bases», como no cartão delas (useBaseActions)
  proposal,
  // os raios da zona de descolagem que o relevo deixa (useBases)
  applyZoneRadii,
  setMode,
  setWpmlVersion,
  setParams,
  onLeaveDay,
  openPlace,
  revealCard,
  showMode,
  // «Espaço aéreo», na missão aberta
  showAirspace,
}) {
  const { terrain, terrainCovers, setTerrainFollow, handleLoadTerrain } = terrainState
  const context = {
    missionMode,
    // as mesmas condições dos controlos do painel
    canFollowTerrain: missionMode === 'area' && terrain.status === 'ready' && terrainCovers,
    canSplitBattery: missionMode === 'area' && !geom.gridCells,
    canUseSpacing: spacing.wanted != null,
    canProposeBases: missionMode === 'area' && proposal.ready && !proposal.running,
  }
  /**
   * @returns {{label: string, onClick?: () => void, leaves?: 'map'|'panel', link?: boolean,
   *   busy?: boolean, onShow?: () => (() => void)|undefined}|null} `busy`: ainda não se pode
   *   carregar; `onShow`: o que se faz com o botão à vista, e devolve o que o pára
   */
  const button = (a, items) => {
    switch (a.do) {
      case 'open': {
        const place = t(a.place.title)
        return {
          label: a.label
            ? t(a.label)
            : a.place.mode === missionMode
              ? t('preflight.act.open', { place })
              : t('preflight.act.openIn', { place, mode: t(`mode.${a.place.mode}`) }),
          onClick: () => openPlace(a.place),
          leaves: 'panel',
          ...(a.link ? { link: true } : {}),
        }
      }
      case 'open-airspace':
        return { label: t('preflight.act.airspace'), onClick: showAirspace, leaves: 'panel' }
      case 'use-spacing':
        return {
          label: t('preflight.act.useSpacing', { s: spacing.wanted }),
          onClick: spacing.apply,
        }
      case 'use-height': {
        const h = height()
        return {
          label: t('preflight.act.useHeight', { h }),
          onClick: () => setParams((p) => ({ ...p, altitude: h })),
        }
      }
      case 'use-zone-radius': {
        const zones = items.map((i) => i.params)
        return {
          label:
            zones.length > 1
              ? t('preflight.act.zoneRadii', { n: zones.length })
              : t('preflight.act.zoneRadius', { r: zones[0].r }),
          onClick: () => applyZoneRadii(zones),
        }
      }
      case 'propose-bases':
        // o progresso, o resultado e o desfazer são os do cartão
        return {
          label: t('preflight.act.proposeBases'),
          onClick: () => {
            openPlace(resolvePlace('bases', missionMode))
            proposal.start()
          },
          leaves: 'panel',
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
      case 'unfollow-terrain':
        return {
          label: t('preflight.act.unfollowTerrain'),
          onClick: () => setTerrainFollow((f) => ({ ...f, enabled: false })),
        }
      case 'tighten-lines': {
        const p = lidar.advice.tighten()
        const cost = proposalCost(p)
        return {
          label: t('preflight.act.tightenLines', {
            s: p.spacingM.toFixed(1),
            cost: t(cost.key, cost.params),
          }),
          onClick: () => lidar.apply(p.patch),
        }
      }
      case 'cover-edge': {
        const p = lidar.advice.edge()
        const said = proposalCost(p)
        const cost = t(said.key, said.params)
        const { bufferPct, angle } = p.patch
        return {
          label:
            bufferPct != null
              ? t('preflight.act.coverMargin', { pct: bufferPct, cost })
              : angle != null
                ? t('preflight.act.coverAngle', { deg: angle, cost })
                : t('preflight.act.tightenLines', { s: p.spacingM.toFixed(1), cost }),
          onClick: () => lidar.apply(p.patch),
        }
      }
      case 'block-slack': {
        const p = slack()
        const counts = { n: p.flights, now: p.flightsNow }
        // (o lado que a divisão já baixou sozinha é parte do que se propõe)
        const side = p.sideM ?? geom.autoSlack?.sideM ?? null
        return {
          label:
            p.sideM == null
              ? t('preflight.act.blockSlack', { pct: p.pct, ...counts })
              : t('preflight.act.blockSide', { m: p.sideM, ...counts }),
          onClick: () =>
            geom.chooseSplit({
              slackPct: p.pct,
              ...(side == null ? {} : { maxSide: side, maxSideAuto: false }),
            }),
        }
      }
      case 'divide-again':
        // pergunta antes pelos voos feitos que se perdem, como no cartão da divisão
        return { label: t('cp.split.linkFlights'), onClick: geom.linkFlights }
      case 'link-flights': {
        const p = links.found
        // ainda por procurar: procura-se com o botão à vista
        if (!p) return { label: t('preflight.act.linkSearch'), busy: true, onShow: links.search }
        const cost = [
          p.timePct > 0
            ? t('preflight.act.linkTime', { pct: p.timePct })
            : t('preflight.act.linkNoTime'),
          p.warns.length > 0 &&
            t('preflight.act.linkWarns', {
              warns: p.warns.map((w) => t(`preflight.act.linkWarn.${w}`)).join(', '),
            }),
        ]
          .filter(Boolean)
          .join('; ')
        const what =
          p.angle != null
            ? t('preflight.act.linkAngle', { deg: p.angle })
            : [
                p.patch.magControlEvery && t('preflight.act.linkControl', { n: p.every }),
                p.corners && t('preflight.act.linkCorners'),
              ]
                .filter(Boolean)
                .join(t('preflight.act.linkAnd'))
        return {
          label: `${what[0].toUpperCase()}${what.slice(1)} (${cost})`,
          onClick: () => links.apply(p.patch),
        }
      }
      case 'restore-cells':
        return { label: t('preflight.act.restoreCells'), onClick: geom.restoreAllTiles }
      case 'split-battery':
        // já em «Bateria», com os quadrados dos voos feitos: o botão do cartão
        return geom.split.keptCells
          ? { label: t('cp.split.linkFlights'), onClick: geom.linkFlights }
          : {
              label: t('preflight.act.splitBattery'),
              onClick: () => geom.setSplitParam('mode', 'battery'),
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
      case 'calibration-from-point':
        // desfaz-se no interruptor do cartão 3
        return {
          label: t('preflight.act.calibrationFromPoint'),
          onClick: () => setParams((p) => ({ ...p, magCalFromPoint: true })),
        }
      default:
        return null
    }
  }
  // `items`: os do mesmo aviso, quando se juntam numa tabela com um só botão
  return (item, items = [item]) => {
    // os itens da cobertura só oferecem o que os tira, verificado com o plano
    const cover = /^lidar-(gap|overlap|edge-low)/.test(item.code) ? lidar.advice : null
    const c = cover
      ? {
          ...context,
          canFollowTerrain: context.canFollowTerrain && cover.follows(),
          ...(/edge/.test(item.code)
            ? { canCoverEdge: Boolean(cover.edge()) }
            : { canTightenLines: Boolean(cover.tighten()) }),
        }
      : /^battery-block/.test(item.code) && missionMode === 'area'
        ? { ...context, canBlockSlack: Boolean(slack()) }
        : item.code === 'mag-flights-unlinked-active'
          ? { ...context, canLinkFlights: links.found !== null }
          : item.code === 'agl-cap'
            ? { ...context, canUseHeight: height() != null }
            : context
    return preflightActionsFor(item, c)
      .map((a) => button(a, items))
      .filter(Boolean)
  }
}
