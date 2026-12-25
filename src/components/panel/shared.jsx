// Auxiliares comuns aos cartões e às gavetas do painel da área.

/** mm:ss (ou h:mm:ss), o mesmo formato do painel de métricas (M3-U13). */
export function fmtClock(sec) {
  if (!Number.isFinite(sec)) return '—'
  const tt = Math.round(sec)
  const h = Math.floor(tt / 3600)
  const m = Math.floor((tt % 3600) / 60)
  const ss = String(tt % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Duração: «12 min 05 s», ou «17 h 19 min» a partir de uma hora. */
export function fmtTime(s) {
  if (!Number.isFinite(s)) return '—'
  const t = Math.round(s)
  if (t >= 3600) {
    const h = Math.floor(t / 3600)
    const min = Math.round((t % 3600) / 60)
    return min === 60 ? `${h + 1} h 00 min` : `${h} h ${String(min).padStart(2, '0')} min`
  }
  return `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')} s`
}

/** Um rótulo de grupo de controlos (o nome por cima de um controlo segmentado). */
export const GroupLabel = ({ children }) => (
  <span className="text-xs text-slate-400">{children}</span>
)
