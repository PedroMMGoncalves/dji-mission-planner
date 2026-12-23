import { useT } from '../i18n.jsx'
import { shortText } from '../i18n/sets.js'

/**
 * Nota branda quando a missão precisa de mais voos do que os conjuntos de
 * baterias que a equipa tem (flightsVsSets, mission/equipment.js). Só
 * aparece com a contagem conhecida — não bloqueia nada: recarregar no campo
 * é uma opção. Com os recarregados por dia também conhecidos, a régua é o que
 * cabe num dia, e a nota diz quantos dias são (#177).
 * @param {{check: import('../mission/equipment.js').SetsCheck|null, battery: string}} props
 */
export default function BatterySetsNote({ check, battery }) {
  const t = useT()
  if (!check?.short) return null
  return (
    <p
      data-testid="sets-note"
      className="mt-2 rounded-sm border border-slate-700 bg-slate-800/60 p-2 text-xs leading-relaxed text-slate-300"
    >
      {shortText(t, check, battery)}
    </p>
  )
}
