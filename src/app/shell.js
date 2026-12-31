// A moldura da aplicação: o que o App lembra ou pede ao browser, fora da missão.
import { useEffect, useState } from 'react'
import { browserStorage } from '../utils/browserStorage.js'

/** Camada «Bacias de visão» ligada neste aparelho ('1') ou não. */
const VIEWSHED_LAYER_KEY = 'dji-mission-planner:viewshedLayer'

/** As páginas por cima do planeador, com a ligação directa de cada uma. */
const HASHES = { checklist: '#checklist', airspace: '#espaco-aereo' }

/** A página aberta: 'planner', 'checklist' ou 'airspace'. */
export function useAppView() {
  const [view, setView] = useState(
    () => Object.keys(HASHES).find((v) => HASHES[v] === window.location.hash) ?? 'planner',
  )
  useEffect(() => {
    const hash = HASHES[view] ?? ''
    if (window.location.hash !== hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search + hash)
    }
  }, [view])

  return { view, setView }
}

/** A camada das bacias de visão no mapa, ligada ou não. */
export function useViewshedLayer() {
  // camada das bacias de visão: desligada por omissão, lembrada neste aparelho
  const [viewshedLayerOn, setViewshedLayerOn] = useState(
    () => browserStorage()?.getItem(VIEWSHED_LAYER_KEY) === '1',
  )
  useEffect(() => {
    try {
      browserStorage()?.setItem(VIEWSHED_LAYER_KEY, viewshedLayerOn ? '1' : '0')
    } catch {
      /* ignora */
    }
  }, [viewshedLayerOn])

  return { viewshedLayerOn, setViewshedLayerOn }
}

/** O cartão pedido de fora do painel fica à vista. */
export function useRevealedCard({ reveal, setReveal }) {
  // o cartão pedido abriu-se neste render (o painel abre-o sem mudar a escolha
  // guardada): fica à vista, com o foco no título (numa gaveta, o foco é
  // dela), e o pedido acaba, para não se repetir quando o painel remontar
  useEffect(() => {
    if (!reveal) return
    const card = document.querySelector(`[data-testid="card-${reveal.card}"]`)
    // só a coluna do painel rola: o scrollIntoView rolava também a página, e
    // o cabeçalho saía do ecrã
    const column = card?.closest('[role="region"]')
    // com um grupo pedido lá dentro, é ele que fica à vista, e com o foco
    const box = reveal.box && card?.querySelector(`[data-testid="box-${reveal.box}"]`)
    const target = box || card
    if (column)
      column.scrollTop +=
        target.getBoundingClientRect().top - column.getBoundingClientRect().top - 8
    if (!reveal.drawer && !reveal.quiet) {
      const title = /** @type {HTMLElement|null} */ (
        // (uma caixa sem título é um campo: o foco vai para ele)
        target?.querySelector(box ? 'h4 > button, input' : 'h3 > button') ?? null
      )
      title?.focus({ preventScroll: true })
    }
    const id = setTimeout(() => setReveal(null))
    return () => clearTimeout(id)
  }, [reveal, setReveal])
}

/** Pede cedo os blocos carregados sob demanda. */
export function useIdlePrefetch() {
  // Os blocos sob demanda (vista 3D, relatório, perfil) pedem-se depois do
  // arranque, para ficarem na cache do browser antes de se ir para o campo
  // sem rede (M3-C4); uma falha aqui não é erro: a janela volta a pedi-los
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 3000))
    const cancel = window.cancelIdleCallback ?? clearTimeout
    const id = idle(() => {
      import('../components/Map3D.jsx').catch(() => {})
      import('../components/MissionReport.jsx').catch(() => {})
      import('../components/ElevationProfile.jsx').catch(() => {})
      import('../components/airspace/AirspacePage.jsx').catch(() => {})
    })
    return () => cancel(id)
  }, [])
}
