import { useRef, useState } from 'react'
import { useT } from '../i18n.jsx'
import { FOCUS, Icon, useMedia } from './MapOverlay.jsx'

/**
 * Ferramentas de desenho do modo Área, numa barra por cima do mapa, ao lado
 * do zoom: as formas da área (polígono livre, rectângulo por um
 * lado ou pelo centro, conforme a escolha no cartão 2, e quadrado centrado num ponto) e, depois do separador,
 * desenhar uma zona de exclusão (a do cartão 2, só com área), marcar uma base e
 * os pontos de inspecção (os mesmos dos cartões 5 e 6), e a régua, que só mede.
 * Cada botão chama a mesma acção do painel; a ferramenta activa fica
 * premida. Sem área, as três formas ficam realçadas (o primeiro passo).
 * A mesma acção tem o mesmo nome em todo o lado: «Base» e «Inspecção» são
 * rótulos curtos de «Marcar base» e «Marcar pontos de inspecção», os nomes
 * (e as dicas) dos botões dos cartões. É uma barra de ferramentas: uma só
 * paragem do Tab, e as setas, Home e End passam de um botão ao outro. O
 * `ref` é o da barra: o enquadramento da área fica por baixo dela.
 */

/**
 * @param {{mode: string, anchorShape: string, hasArea: boolean,
 *   rectWay: 'baseline'|'centre', onDraw: () => void, onRect: () => void, onSquare: () => void,
 *   onZone: () => void, onBase: () => void, onInspect: () => void,
 *   onRuler: () => void, drawingZone?: boolean,
 *   ref?: import('react').Ref<HTMLDivElement>}} props
 */
export default function MapDrawTools({
  ref,
  mode,
  anchorShape,
  hasArea,
  onDraw,
  rectWay,
  onRect,
  onSquare,
  onZone,
  onBase,
  onInspect,
  onRuler,
  drawingZone = false,
}) {
  const t = useT()
  const refs = useRef([])
  const [focusIdx, setFocusIdx] = useState(0)
  // num mapa estreito a barra inteira não cabe: abaixo de 1024 px fica só o
  // ícone das formas, e abaixo de 1200 px o da base, o da inspecção e o da régua. O nome
  // continua no botão, para o leitor de ecrã, e na dica: a de uma forma só
  // com o ícone começa pelo nome dela; a da base e a da inspecção é o nome
  // da acção, que já contém o rótulo
  const shapeLabels = useMedia('(min-width: 1024px)')
  const tools = [
    {
      key: 'polygon',
      label: t('cp.area.polygon'),
      title: t('cp.area.polygonTitle'),
      on: mode === 'draw' && !drawingZone,
      act: onDraw,
      shape: true,
      d: 'M12 2.5 21.5 9.4 17.9 20.5H6.1L2.5 9.4z',
    },
    {
      key: 'rect',
      label: t('cp.area.rect'),
      title: t(rectWay === 'baseline' ? 'cp.area.rectBaseTitle' : 'cp.area.rectTitle'),
      on: mode === 'rect' || (mode === 'anchor' && anchorShape === 'rect'),
      act: onRect,
      shape: true,
      icon: <rect x="3" y="6" width="18" height="12" rx="1.5" />,
    },
    {
      key: 'square',
      label: t('cp.area.square'),
      title: t('cp.area.squareTitle'),
      on: mode === 'anchor' && anchorShape === 'square',
      act: onSquare,
      shape: true,
      icon: <rect x="4" y="4" width="16" height="16" rx="1.5" />,
    },
    {
      key: 'zone',
      label: t('map.toolZone'),
      name: t('cp.zones.draw'),
      // sem área não há onde a pôr: fica inactiva, com o foco e a dica
      off: !hasArea,
      title: hasArea ? t('cp.zones.drawTitle') : t('cp.zones.drawNoArea'),
      on: drawingZone,
      act: onZone,
      icon: (
        <>
          <path d="M12 2.5 21.5 9.4 17.9 20.5H6.1L2.5 9.4z" strokeDasharray="3 3" />
          <path d="m9.5 10 5 5M14.5 10l-5 5" />
        </>
      ),
    },
    {
      key: 'base',
      label: t('map.toolBase'),
      name: t('cp.area.markBase'),
      on: mode === 'base',
      act: onBase,
      icon: (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 7.5v9M15 7.5v9M9 12h6" />
        </>
      ),
    },
    {
      key: 'inspect',
      label: t('map.toolInspect'),
      name: t('cp.inspect.mark'),
      on: mode === 'inspect',
      act: onInspect,
      icon: (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.2" />
        </>
      ),
    },
    {
      key: 'ruler',
      label: t('ruler.tool'),
      name: t('ruler.name'),
      on: mode === 'ruler',
      act: onRuler,
      icon: (
        <>
          <path d="M16.5 2.5 21.5 7.5 7.5 21.5 2.5 16.5z" />
          <path d="m13 6 2 2M9.5 9.5l3 3M6 13l2 2" />
        </>
      ),
    },
  ]
  const move = (i) => {
    const n = tools.length
    const next = ((i % n) + n) % n
    setFocusIdx(next)
    refs.current[next]?.focus()
  }
  const onKeyDown = (e) => {
    const i = refs.current.indexOf(document.activeElement)
    if (i < 0) return
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? i + 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? i - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? tools.length - 1
              : null
    if (to == null) return
    e.preventDefault()
    move(to)
  }
  const button = (tool, i) => (
    <button
      key={tool.key}
      ref={(el) => {
        refs.current[i] = el
      }}
      type="button"
      tabIndex={i === focusIdx ? 0 : -1}
      onFocus={() => setFocusIdx(i)}
      onClick={tool.off ? undefined : tool.act}
      aria-pressed={tool.on}
      aria-disabled={tool.off || undefined}
      aria-label={tool.name}
      title={
        (tool.off ? tool.title : tool.name) ??
        (shapeLabels ? tool.title : t('map.toolTip', { label: tool.label, tip: tool.title }))
      }
      className={`flex h-9 items-center gap-[7px] rounded-[7px] px-2.5 text-[13px] font-medium transition-colors ${FOCUS} ${
        tool.off
          ? 'cursor-not-allowed text-slate-400'
          : tool.on
            ? 'bg-sky-400/15 text-sky-300'
            : !hasArea && tool.shape
              ? 'text-sky-100 hover:bg-slate-800'
              : 'text-slate-200 hover:bg-slate-800 hover:text-slate-100'
      }`}
    >
      <Icon d={tool.d} sw={1.8}>
        {tool.icon}
      </Icon>
      <span className={tool.shape ? 'sr-only lg:not-sr-only' : 'sr-only min-[1200px]:not-sr-only'}>
        {tool.label}
      </span>
    </button>
  )
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={t('map.drawTools')}
      data-testid="map-draw-tools"
      onKeyDown={onKeyDown}
      className="map-tools absolute left-[72px] top-4 z-1000 flex items-center gap-0.5 max-[759px]:right-4 max-[759px]:flex-wrap rounded-[10px] border border-slate-700 bg-slate-900/95 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
    >
      {/* sem área, as formas realçadas: é por aqui que se começa */}
      <span
        className={`flex items-center gap-0.5 rounded-lg ${
          hasArea ? '' : 'bg-sky-400/10 ring-1 ring-sky-400/30'
        }`}
      >
        {tools.slice(0, 3).map(button)}
      </span>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-slate-700" />
      {tools.slice(3).map((tool, i) => button(tool, i + 3))}
    </div>
  )
}
