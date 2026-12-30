import { IconBlocked, IconWarning } from '../Icons.jsx'
import { BOX, SMALL } from './boxes.js'
import { Units } from './Units.jsx'

/**
 * Aviso com o ícone à esquerda (o triângulo, ou o octógono de um bloqueio).
 * @param {{tone?: 'warn'|'error', children?: any, testId?: string}} props
 */
export function Notice({ tone = 'warn', children = null, testId }) {
  const Icon = tone === 'error' ? IconBlocked : IconWarning
  return (
    <div data-testid={testId} className={`flex items-start gap-2.5 ${SMALL} ${BOX[tone]}`}>
      <Icon
        className={`mt-px h-4 w-4 flex-none ${tone === 'error' ? 'text-red-300' : 'text-amber-500'}`}
      />
      <div className="min-w-0 flex-1">
        <Units>{children}</Units>
      </div>
    </div>
  )
}
