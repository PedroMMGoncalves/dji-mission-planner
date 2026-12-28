/**
 * O Alt solta o cursor dos vértices e lados existentes (#274), enquanto se desenha ou
 * mede. Sem o evento a seguir, o browser abria o menu dele e ficava com o teclado.
 */
import { useEffect } from 'react'
import { pageOpen } from './keyLayers.js'

/** @param {{store: any, active: boolean}} o `store`: o do desenho (useDraftEntry) */
export function useAltKey({ store, active }) {
  useEffect(() => {
    if (!active) return
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.key !== 'Alt' || (e.type === 'keydown' && pageOpen())) return
      e.preventDefault()
      store.set({ alt: e.type === 'keydown' })
    }
    const off = () => store.set({ alt: false })
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKey, true)
      window.removeEventListener('blur', off)
      off()
    }
  }, [store, active])
}
