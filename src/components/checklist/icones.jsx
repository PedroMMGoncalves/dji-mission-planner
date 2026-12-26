// Checklist de campo: os ícones que só esta página usa.

/* ------------------------------ Ícones ------------------------------ */

/** Ícone de traço 24×24 (o estilo de Icons.jsx), decorativo: o nome é do botão. */
export function Svg({ children, className = 'h-4 w-4', strokeWidth = 1.8 }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
    >
      {children}
    </svg>
  )
}

/** @param {{className?: string}} props */
export function IconArrowLeft({ className }) {
  return (
    <Svg className={className} strokeWidth={2}>
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </Svg>
  )
}

/** @param {{className?: string}} props */
export function IconChevronLeft({ className }) {
  return (
    <Svg className={className} strokeWidth={2}>
      <path d="m15 18-6-6 6-6" />
    </Svg>
  )
}

/** Impressora — imprimir. */
/** @param {{className?: string}} props */
export function IconPrinter({ className }) {
  return (
    <Svg className={className}>
      <path d="M6 9V2h12v7" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </Svg>
  )
}

/** Folha em branco — imprimir em branco. */
/** @param {{className?: string}} props */
export function IconFile({ className }) {
  return (
    <Svg className={className}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </Svg>
  )
}

/** @param {{className?: string}} props */
export function IconPlus({ className }) {
  return (
    <Svg className={className} strokeWidth={2}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

/** Seta para a linha de base — trazer do plano. */
/** @param {{className?: string}} props */
export function IconImport({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
    </Svg>
  )
}

/** Octógono com «!» — item crítico. */
/** @param {{className?: string}} props */
export function IconCritical({ className }) {
  return (
    <Svg className={className} strokeWidth={2.4}>
      <path d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86z" />
      <path d="M12 8v4M12 16h.01" />
    </Svg>
  )
}
