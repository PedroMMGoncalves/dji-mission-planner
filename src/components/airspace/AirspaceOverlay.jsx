/** «Espaço aéreo» só se carrega quando se abre; se não chegar, diz-se e volta-se à missão. */
import { Suspense, lazy } from 'react'
import ErrorBoundary from '../ErrorBoundary.jsx'

const AirspacePage = lazy(() => import('./AirspacePage.jsx'))

/** @param {import('react').ComponentProps<typeof import('./AirspacePage.jsx').default>} props */
export default function AirspaceOverlay(props) {
  return (
    <ErrorBoundary onClose={props.onClose}>
      <Suspense
        fallback={<div aria-busy="true" className="absolute inset-0 z-1100 bg-slate-950" />}
      >
        <AirspacePage {...props} />
      </Suspense>
    </ErrorBoundary>
  )
}
