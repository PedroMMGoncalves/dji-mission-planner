import DayPanel from '../components/DayPanel.jsx'
import { missionTimeOf } from '../mission/blocks.js'
import { batteryLabel } from '../mission/equipment.js'

/** O painel da operação do dia, com o que o App lhe liga. */
export default function DayPane({
  t,
  hw,
  setShowSettings,
  area,
  ops,
  sheets,
  day,
  dayToggleFocus,
  openPlace,
}) {
  const { vlosM, missionBatteryType, batteryMin } = hw
  const { planOk } = area
  const { statsOps } = ops
  const { fieldSheetsDay } = sheets

  return (
    <DayPanel
      flights={day.flights}
      done={day.done}
      unmatched={day.unmatched}
      labelOnly={day.labelOnly}
      onConfirm={day.confirm}
      over={day.over}
      next={day.next}
      focusId={day.focusId}
      ops={statsOps}
      daySheets={fieldSheetsDay}
      days={ops.days}
      missionTimeS={missionTimeOf(planOk?.stats)}
      battery={batteryLabel(missionBatteryType, t)}
      usefulMin={batteryMin}
      estimated={Boolean(missionBatteryType.estimated && !hw.batteryOverridden)}
      vlosM={vlosM}
      onToggle={day.toggle}
      onMark={day.mark}
      onShow={day.show}
      closeRef={dayToggleFocus.ref}
      onClose={() => {
        dayToggleFocus.mark()
        day.setOpen(false)
      }}
      onOpenSettings={() => setShowSettings(true)}
      // o tempo útil por voo está na secção 4 do painel da área
      onAdjustUseful={() => openPlace({ mode: 'area', card: 'divisao' })}
    />
  )
}
