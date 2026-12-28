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
    corridorZipName,
  } = corridorOnTerrain
  const {
    blocks,
    canExportKMZ,
    handleExportKMZ,
    exportKind: areaExportKind,
    exportSelection: areaExportSelection,
    exportBaseName,
  } = area
  const {
    circularPlan,
    circularBlocks,
    handleExportCircular,
    circularExportKind,
    circularZipName,
  } = circular
  const { statsOps } = ops
  const { faceTakeoff, orbitTakeoff } = routeView
  const { exportBlocked, leftOut = null } = preflightState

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
    circular: handleExportCircular,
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
    circular: circularExportKind,
  }[missionMode]
  // o rótulo, um só no cabeçalho e no fim do painel: o destino e quantos voos
  // saem (os KMZ). Sem plano não há voos a contar, e uma rota única que não
  // cabe na bateria sai num ficheiro mas não é um voo: aí não se diz número
  const zipFlights = {
    // (sem os já feitos por cima de uma zona, que não saem)
    area: leftOut?.size ? blocks?.filter((b) => !leftOut.has(b.id)) : blocks,
    corridor: corridorPlan?.flights,
    circular: circularBlocks,
  }[missionMode]
  const exportedFlights =
    modeExportKind === 'zip'
      ? zipFlights?.length || null
      : statsOps?.flights > 1 || statsOps?.longestFrac > 1
        ? null
        : 1
  const modeExportLabel = missionExportLabel(t, modePlanOk ? exportedFlights : null)
  // a dica do mesmo botão, no cabeçalho e no fim do painel do separador: em
  // vários voos diz o ZIP que sai (na área, qual dos de «Exportar voos»)
  // (com o preflight a bloquear, a dica diz porque é que o botão está apagado)
  const zipName = {
    area: () => `${flightsArchiveName(exportBaseName, { kind: areaExportSelection })}.zip`,
    corridor: () => corridorZipName,
    circular: () => circularZipName,
  }[missionMode]
  const modeExportTitle = exportBlocked
    ? t('bases.export.blocked')
    : modeExportKind === 'zip'
      ? t(
          missionMode === 'area' && areaExportSelection === 'byBase'
            ? 'app.exportWpmlByBaseTitle'
            : 'app.exportWpmlAllTitle',
          { file: zipName() },
        )
      : t('app.exportWpmlTitle')
  const gated = (fn) => () => {
    if (!exportBlocked) fn()
  }

  return { modeExport, modePlanOk, modeExportLabel, modeExportTitle, gated }
}
