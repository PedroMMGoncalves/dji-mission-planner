import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { tCount } from '../i18n/format.js'
import { NO_FLY_LOST_HA } from '../mission/limits/controlLines.js'
import { IconBlocked, IconClose, IconInfo } from './Icons.jsx'
import { ICON_BUTTON } from './MapOverlay.jsx'

/**
 * Quanto fica uma mensagem que só informa (ms): 6 s, e 50 ms por letra, para se ler sem
 * pressa. Uma recusa fica até se fechar, ou até ao gesto seguinte.
 */
export const noteMs = (/** @type {string} */ text) => 6000 + 50 * text.length

/** A folga entre a mensagem e a coluna (px). */
const GAP = 8

/**
 * O que aconteceu à zona ou ao vértice que se acabou de desenhar ou de mexer, por
 * baixo da barra de desenho: é para o mapa que se está a olhar. E o que o Ctrl+Z ou o
 * Ctrl+Y acabou de mudar (`undo`), que uma recusa tapa. A que só informa sai
 * sozinha (o que diz lê-se também no cartão das zonas). A caixa está
 * sempre montada, para o leitor de ecrã ouvir o texto quando chega. Num mapa estreito
 * chega à coluna da direita, que então desce para baixo dela (`--note-bottom`).
 * Os voos feitos que a mudança deixou fixos (`fixed`, useFlownGuard) dizem-se com ela.
 * @param {{note: import('../hooks/areaGeometry/useZones.js').ZoneNote|null, onClose: () => void,
 *   undo?: {undone: boolean, code: string, vars?: Record<string, any>}|null,
 *   onCloseUndo?: () => void, fixed?: {n: number}|null, onCloseFixed?: () => void,
 *   lostHa?: number, gone?: boolean, columnRef: {current: HTMLElement|null}}} props `lostHa`: o que as zonas
 *   cortam da área e o plano não voa
 */
export default function ZoneNote({
  note: zoneNote,
  undo = null,
  lostHa = 0,
  gone = false,
  onClose: onCloseZone,
  onCloseUndo,
  fixed = null,
  onCloseFixed,
  columnRef,
}) {
  const t = useT()
  const ref = useRef(/** @type {HTMLDivElement|null} */ (null))
  // com o rato por cima, ou o foco lá dentro, fica enquanto se lê
  const [held, setHeld] = useState(false)
  const undoShown = undo && !zoneNote?.error ? undo : null
  const fixedShown = fixed && !undoShown && !zoneNote?.error ? fixed : null
  const note = undoShown ?? zoneNote ?? fixedShown
  const error = !undoShown && Boolean(zoneNote?.error)
  const onClose = () => {
    if (undoShown) onCloseUndo?.()
    else if (zoneNote) onCloseZone()
    if (fixedShown) onCloseFixed?.()
  }
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (!note || error || held) return
    const wait = setTimeout(
      () => {
        setHeld(false)
        close.current()
      },
      noteMs(ref.current?.textContent ?? ''),
    )
    return () => clearTimeout(wait)
  }, [note, error, held])
  useLayoutEffect(() => {
    const box = ref.current
    const over = box?.parentElement
    if (!box || !over || !note) return
    const place = () => {
      const column = columnRef.current
      const meets =
        column && box.getBoundingClientRect().right > column.getBoundingClientRect().left
      const bottom = meets ? box.offsetTop + box.offsetHeight + GAP : 0
      over.style.setProperty('--note-bottom', `${bottom}px`)
    }
    place()
    // a coluna muda de largura com as métricas, e o mapa com a janela
    const seen = new ResizeObserver(place)
    for (const el of [box, over, columnRef.current]) if (el) seen.observe(el)
    return () => {
      seen.disconnect()
      over.style.removeProperty('--note-bottom')
    }
  }, [note, columnRef])
  const Mark = error ? IconBlocked : IconInfo
  return (
    <div
      ref={ref}
      role="status"
      data-testid="zone-note"
      className="pointer-events-none absolute left-[72px] top-[70px] z-1001 w-80 max-w-[calc(100%-88px)]"
    >
      {note && (
        <div
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 text-[12.5px] leading-snug shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
            error
              ? 'border-[#7A2530] bg-[#2B1215] text-red-200'
              : 'border-slate-700 bg-slate-900 text-slate-100'
          }`}
        >
          <Mark className={`mt-px h-4 w-4 flex-none ${error ? 'text-red-300' : 'text-sky-300'}`} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {undoShown ? (
              <p>
                {t(undoShown.undone ? 'undo.undone' : 'undo.redone', {
                  what: t(`undo.what.${undoShown.code}`, {
                    names: undoShown.vars?.names,
                    // (o nome de um campo é uma chave)
                    label: undoShown.vars?.label && t(undoShown.vars.label),
                  }),
                })}
              </p>
            ) : (
              zoneNote?.items.map(({ code, vars }) => (
                <p key={code}>{t(`cp.zones.note.${code}`, vars)}</p>
              ))
            )}
            {fixedShown && (
              <p data-testid="fixed-note">
                {tCount(t, 'cp.split.fixedNote', fixedShown.n, { n: fixedShown.n })}
              </p>
            )}
            {!undoShown && !error && zoneNote && lostHa > NO_FLY_LOST_HA && (
              <p className="text-amber-200">
                {gone ? t('cp.zones.gone') : t('cp.zones.lost', { ha: lostHa.toFixed(2) })}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setHeld(false)
              onClose()
            }}
            aria-label={t('cp.zones.closeNote')}
            className={`-mr-1 -mt-1 h-7 w-7 flex-none ${ICON_BUTTON}`}
          >
            <IconClose className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
