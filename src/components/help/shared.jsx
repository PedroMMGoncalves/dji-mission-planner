// Ajuda: as peças que os tópicos usam nas duas línguas.
import { VERSION_NOTES } from '../../data/versionNotes.js'

/** Chip de tecla/acção, estilo visualizador de mapas. */
export function Kbd({ children }) {
  return (
    <kbd className="inline-block min-w-[18px] rounded-[5px] border border-b-2 border-[#2C3A55] bg-surface px-1.5 text-center font-sans text-xs font-semibold leading-5 text-slate-100">
      {children}
    </kbd>
  )
}

/** As notas de versão (src/data/versionNotes.js), por versão. */
export function whatChanged(lang) {
  return (
    <ul>
      {VERSION_NOTES.flatMap((n) =>
        (lang === 'en' ? n.en : n.pt).map((txt, i) => (
          <li key={`${n.version}-${i}`}>
            <span className="font-mono text-xs text-slate-400">{n.version}</span> {txt}
          </li>
        )),
      )}
    </ul>
  )
}

/** O botão que reabre o aviso, com aspecto de ligação. */
export const DISCLAIMER_LINK =
  'mt-3 inline-flex min-h-[34px] items-center font-medium text-sky-300 underline underline-offset-2 hover:text-sky-200'
