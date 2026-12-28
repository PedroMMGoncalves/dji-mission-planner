/**
 * Parâmetros de voo da área e o que deles sai antes da geometria: a
 * velocidade limitada à aeronave, a pegada, o espaçamento, o intervalo de
 * disparo, o GSD, a densidade LiDAR e os avisos do obturador; os presets, o
 * GSD alvo e o que um WPML reimportado traz. Os atalhos que precisam do
 * polígono (direcção das linhas, margem, minutos de um quadrado) ficam no
 * App, depois da geometria.
 */
import { useCallback, useMemo, useState } from 'react'
import { sensorCaps } from '../data/sensorTypes.js'
import { MISSION_PRESETS, presetFits } from '../data/drones.js'
import { DEFAULT_PARAMS, clampParam } from '../mission/defaults.js'
import {
  areaGsdPitch,
  areaOptions,
  areaPace,
  areaSpacingM,
  areaTrigger,
  photoCounting,
  speedWithin,
} from '../mission/areaPipeline/options.js'
import { minTriggerOf, photoPace } from '../mission/photoPace.js'
import { effectiveParams } from '../mission/effectiveParams.js'
import { computeFootprint, computeGSD, lidarPasses, lidarPointDensity } from '../utils/geo.js'
import { useSame } from './useSame.js'
import { GSD_MIN_PITCH_DEG } from '../mission/limits/preflight.js'

export function useAreaParams({
  aircraftRef,
  speedRange,
  sensor,
  payload,
  aircraftId,
  missionName = null,
  setMissionName,
}) {
  // os parâmetros escritos no painel; os que o plano lê são os do sensor
  // (`params`, mais abaixo: um magnetómetro impõe o espaçamento manual e o
  // prolongamento do corte do processamento)
  const [rawParams, setParams] = useState(() => ({ ...DEFAULT_PARAMS }))

  // `set`, aqui e nos outros que escolhem o valor: por onde ele entra (os painéis passam
  // o que pergunta antes de perder voos feitos, useGuardedSettings)
  /** Um parâmetro, ou vários de uma vez (`key` um objecto). */
  const setParam = useCallback(
    (key, value, set = setParams) => {
      const patch = typeof key === 'string' ? { [key]: value } : key
      const speedLimits = aircraftRef.current?.speedRange ?? { min: 1, max: 20 }
      set((p) => {
        const next = { ...p }
        for (const [k, v] of Object.entries(patch)) {
          if (!Number.isFinite(v) && typeof v === 'number') continue
          // a velocidade é sempre limitada aos limites da aeronave selecionada, e os
          // outros parâmetros numéricos aos seus (M3-C9)
          next[k] = clampParam(k, k === 'speed' ? speedWithin(v, speedLimits) : v)
        }
        return next
      })
    },
    [aircraftRef],
  )

  // A velocidade gravada pode ficar fora dos limites quando a aeronave muda —
  // pelo selector, por carregar um projecto ou por aplicar um preset. Em vez
  // de a corrigir com um efeito (um render extra e uma cascata de estado),
  // limita-se aqui, no render: é este o valor que o painel mostra e que entra
  // no plano, nas estatísticas e na exportação. A escrita já vinha limitada
  // por setParam, pelo que isto só actua quando a aeronave muda por baixo.
  const speed = speedWithin(rawParams.speed, speedRange)
  const params = useMemo(
    () => effectiveParams(rawParams, sensor, speed),
    [rawParams, sensor, speed],
  )

  // Mesma regra para o corredor, que tem o seu proprio campo de velocidade: o
  // painel aceita ate 25 m/s (normalizeCorridorConfig) e um M3E voa 15. Sem
  // limitar, o WPML saia com autoFlightSpeed acima do que a aeronave faz e o
  // tempo estimado ficava optimista — e e desse tempo que sai o numero de
  // baterias que o operador leva para o campo.

  const footprint = useMemo(
    () => computeFootprint(sensor, params.altitude),
    [sensor, params.altitude],
  )
  // Espaçamento e intervalo de disparo mantêm-se nadir-based mesmo com o
  // gimbal oblíquo — decisão deliberada (R2.4): a pegada oblíqua no chão é
  // maior do que a nadir, pelo que a sobreposição real fica sempre ≥ à
  // pedida (erro conservador). Só o GSD apresentado usa o alcance inclinado.
  const spacing = areaSpacingM(
    {
      spacingMode: params.spacingMode,
      manualSpacing: params.manualSpacing,
      sideOverlap: params.sideOverlap,
    },
    footprint.across,
  )
  // intervalo de disparo: automático (pela sobreposição frontal) ou o que o
  // piloto escreve, em metros ou em segundos (src/mission/triggerInterval.js);
  // `interval` é o efectivo, em metros, que o plano, as fotos e os avisos usam
  const trigger = useMemo(
    () =>
      areaTrigger(
        {
          frontOverlap: params.frontOverlap,
          triggerMode: params.triggerMode,
          intervalMode: params.intervalMode,
          manualIntervalM: params.manualIntervalM,
          manualIntervalS: params.manualIntervalS,
        },
        { alongM: footprint.along, sensorType: sensor.type, speed },
      ),
    [
      footprint,
      params.frontOverlap,
      params.triggerMode,
      params.intervalMode,
      params.manualIntervalM,
      params.manualIntervalS,
      sensor.type,
      speed,
    ],
  )
  const interval = trigger.intervalM
  // o passo entre fotos que a câmara dá a esta velocidade (photoPace.js): é ele,
  // e não o pedido, que entra na contagem, na sobreposição e no mapa
  const pace = useMemo(
    () =>
      areaPace({ triggerMode: params.triggerMode, waypointStops: params.waypointStops }, trigger, {
        alongM: footprint.along,
        sensorType: sensor.type,
        speed,
        payload,
      }),
    [
      params.triggerMode,
      params.waypointStops,
      trigger,
      footprint.along,
      sensor.type,
      speed,
      payload,
    ],
  )
  const photoCount = useSame(photoCounting(pace, { params, spacingM: spacing }))
  // as opções de cada etapa do plano: cada grupo só muda com o que a sua etapa lê
  const all = useMemo(
    () => areaOptions(params, { sensor, spacingM: spacing, intervalM: interval, speed }),
    [params, sensor, spacing, interval, speed],
  )
  const planOptions = useSame(all.plan)
  const divisionOptions = useSame(all.division)
  const squareOptions = useSame(all.square)
  const calibrationOptions = useSame(all.calibration)
  const repeats = useSame(all.repeats)
  const exportOptions = useSame(all.export)
  const { lineSurvey, reciprocal, overheadS } = all
  const options = useMemo(
    () => ({
      plan: planOptions,
      division: divisionOptions,
      square: squareOptions,
      calibration: calibrationOptions,
      repeats,
      export: exportOptions,
      lineSurvey,
      reciprocal,
      overheadS,
    }),
    [
      planOptions,
      divisionOptions,
      squareOptions,
      calibrationOptions,
      repeats,
      exportOptions,
      lineSurvey,
      reciprocal,
      overheadS,
    ],
  )
  // com a passagem nadir extra é o GSD nadir que se mostra e que serve de alvo
  const gsdPitch = areaGsdPitch({
    crosshatch: params.crosshatch,
    includeNadir: params.includeNadir,
    gimbalPitch: params.gimbalPitch,
  })
  const gsd = useMemo(
    () => computeGSD(sensor, params.altitude, gsdPitch),
    [sensor, params.altitude, gsdPitch],
  )
  // e o das passagens oblíquas, que com a nadir extra são duas em cada três
  const gsdOblique =
    params.gimbalPitch !== gsdPitch ? computeGSD(sensor, params.altitude, params.gimbalPitch) : null

  // densidade de pontos LiDAR no solo (T2.1) — só para payloads com PRR; as
  // grelhas da dupla grelha somam-se (#176)
  const passes = lidarPasses(params)
  const pointDensity = useMemo(
    () =>
      sensor.type === 'lidar' && payload.maxPrr
        ? lidarPointDensity({
            prr: payload.maxPrr,
            speed: speed,
            swathM: footprint.across,
            spacingM: spacing,
            passes,
          })
        : null,
    [sensor.type, payload, speed, footprint, spacing, passes],
  )

  // intervalo entre fotos abaixo do que o obturador consegue?
  const triggerWarn = pace?.warn ?? null
  // a mesma conta para um passo que não é o da área (as fotos ao longo de um
  // círculo, de uma volta da órbita ou do corredor)
  const paceOf = useCallback(
    (askedM, v, more = {}) =>
      sensor.type === 'camera'
        ? photoPace({ askedM, speed: v, minS: minTriggerOf(payload), ...more })
        : null,
    [sensor.type, payload],
  )
  // Reimportar um WPML devolve nome, altitude e velocidade da missão antiga;
  // devolve o que os repõe, para o Ctrl+Z desfazer a importação inteira (#153)
  /**
   * O que ela muda além da área, para a pergunta dos voos feitos (useFlownGuard): a
   * altura e, com outro nome, o registo de voos, que é o dessa missão.
   */
  const importedChange = useCallback(
    ({ name, altitude }) =>
      name && missionName != null && name !== missionName
        ? { ring: null }
        : { params: Number.isFinite(altitude) ? { altitude } : {} },
    [missionName],
  )
  const onImportedMission = useCallback(
    ({ name, altitude, speed: s }) => {
      const change = () => {
        if (name) setMissionName(name)
        setParams((p) => {
          const next = { ...p }
          if (Number.isFinite(altitude)) next.altitude = altitude
          if (Number.isFinite(s)) {
            const r = aircraftRef.current?.speedRange ?? { min: 1, max: 20 }
            next.speed = Math.min(r.max, Math.max(r.min, s))
          }
          return next
        })
      }
      change()
      const before = { altitude: rawParams.altitude, speed: rawParams.speed }
      return () => {
        if (name && missionName != null) setMissionName(missionName)
        setParams((p) => ({ ...p, ...before }))
        return change // Ctrl+Y
      }
    },
    [aircraftRef, missionName, setMissionName, rawParams.altitude, rawParams.speed],
  )

  // Catálogo de presets de missão aplicáveis ao sensor ativo, com a
  // velocidade já resolvida para a aeronave selecionada
  const flightPresets = useMemo(() => {
    const kind =
      sensor.type === 'lidar' || sensorCaps(sensor.type).noOptics ? sensor.type : 'camera'
    return MISSION_PRESETS.filter((p) => presetFits(p, kind, payload)).map((p) => ({
      id: p.id,
      name: p.name,
      desc: p.desc,
      values: {
        ...p.values,
        speed: p.speedByProfile?.[aircraftId] ?? p.values.speed,
      },
    }))
  }, [sensor.type, payload, aircraftId])

  const applyPreset = useCallback(
    (presetId, set = setParams) => {
      const preset = flightPresets.find((p) => p.id === presetId)
      if (preset) set((prev) => ({ ...prev, ...preset.values }))
    },
    [flightPresets],
  )

  // GSD alvo → altitude (inverso do cálculo do GSD, com o mesmo alcance
  // inclinado do gimbal oblíquo)
  const setAltitudeFromGsd = useCallback(
    (gsdTarget, set = setParams) => {
      if (sensor.type !== 'camera' || !sensor.imageWidth || !(gsdTarget > 0)) return
      const absPitch = Math.max(GSD_MIN_PITCH_DEG, Math.min(90, Math.abs(gsdPitch)))
      const slantToAlt = Math.sin((absPitch * Math.PI) / 180)
      const alt =
        ((gsdTarget * sensor.focalLength * sensor.imageWidth) / (sensor.sensorWidth * 100)) *
        slantToAlt
      set((p) => ({ ...p, altitude: Math.round(alt * 10) / 10 }))
    },
    [sensor, gsdPitch],
  )

  return {
    params,
    // os parâmetros como o utilizador os deixou, sem o que o sensor impõe:
    // são estes que o projecto e a sessão gravam (#107)
    rawParams,
    setParams,
    setParam,
    speed,
    footprint,
    spacing,
    trigger,
    interval,
    pace,
    // o que a contagem das fotos pede (areaPhotoCount)
    photoCount,
    // as opções de cada etapa do plano (areaPipeline/options.js)
    options,
    gsdPitch,
    gsd,
    gsdOblique,
    pointDensity,
    triggerWarn,
    paceOf,
    onImportedMission,
    importedChange,
    flightPresets,
    applyPreset,
    setAltitudeFromGsd,
  }
}
