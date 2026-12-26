import { flightsArchiveName } from '../mission/flightFiles.js'
import { missionExportLabel } from '../i18n/format.js'

/** A exportação do separador aberto: o que faz, se pode, e o que diz o botão. */
export function modeExportOf({
  t,
  missionMode,
  orbit,
  face,
  corridorOnTerrain,
  area,
  circular,
  ops,
  routeView,
  preflightState,
}) {
  const { orbitPlan, handleExportOrbitSingle } = orbit
  const { facePlan, handleExportFace } = face
  const {
    corridorRoute: corridorPlan,
    handleExportCorridor,
    corridorExportKind,
  } = corridorOnTerrain
  const {
    blocks,
    canExportKMZ,
    handleExportKMZ,
    exportKind: areaExportKind,
    exportSelection: areaExportSelection,
    exportBaseName,
  } = area
  const { circularPlan, handleExportCircularSingle } = circular
  const { statsOps } = ops
  const { faceTakeoff, orbitTakeoff } = routeView
  const { exportBlocked } = preflightState

  // Exportação da missão do SEPARADOR ABERTO, sempre atrás do preflight dela:
  // o botão do cabeçalho e os botões de cada painel. Antes o cabeçalho
  // exportava a área com o preflight do outro modo ao lado, e os painéis
  // exportavam rotas que o preflight bloqueava (rota dentro do relevo,
  // waypoints repetidos, base inalcançável).
  const modeExport = {
    area: handleExportKMZ,
    face: () => handleExportFace(faceTakeoff),
    orbit: () => handleExportOrbitSingle(orbitTakeoff),
    corridor: handleExportCorridor,
    circular: handleExportCircularSingle,
  }[missionMode]
  const modePlan = {
    face: facePlan,
    orbit: orbitPlan,
    corridor: corridorPlan,
    circular: circularPlan,
  }[missionMode]
  const modePlanOk = missionMode === 'area' ? canExportKMZ : Boolean(modePlan && !modePlan.error)
  // o que esse clique escreve (KMZ, ou ZIP com um KMZ por voo), decidido dos
  // mesmos dados da exportação: o rótulo do botão diz o que sai
  const modeExportKind = {
    area: areaExportKind,
    face: 'kmz',
    orbit: 'kmz',
    corridor: corridorExportKind,
    circular: 'kmz',
  }[missionMode]
  // o rótulo, um só no cabeçalho e no fim do painel: o destino e quantos voos
  // saem (os KMZ). Sem plano não há voos a contar, e uma rota única que não
  // cabe na bateria sai num ficheiro mas não é um voo: aí não se diz número
  const exportedFlights =
    modeExportKind === 'zip'
      ? ((missionMode === 'area' ? blocks?.length : corridorPlan?.flights?.length) ?? null)
      : statsOps?.flights > 1 || statsOps?.longestFrac > 1
        ? null
        : 1
  const modeExportLabel = missionExportLabel(t, modePlanOk ? exportedFlights : null)
  // a dica do mesmo botão, no cabeçalho e no fim do painel do separador: com
  // a área em vários voos diz qual dos ZIP de «Exportar voos» sai
  const modeExportTitle =
    missionMode === 'area' && areaExportKind === 'zip'
      ? t(
          areaExportSelection === 'byBase' ? 'app.exportWpmlByBaseTitle' : 'app.exportWpmlAllTitle',
          { file: `${flightsArchiveName(exportBaseName, { kind: areaExportSelection })}.zip` },
        )
      : t('app.exportWpmlTitle')
  const gated = (fn) => () => {
    if (!exportBlocked) fn()
  }

  return { modeExport, modePlanOk, modeExportLabel, modeExportTitle, gated }
}
