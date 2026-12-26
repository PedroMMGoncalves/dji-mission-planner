// Relatório da missão: os pontos de inspecção.
import { Table } from '../ui/Table.jsx'
import { DASH } from './format.js'
import { Card } from './shared.jsx'
import { UI } from './texts.js'

/**
 * Os pontos de inspecção numa tabela.
 * @param {{
 *   L: (v: any, vars?: any) => string,
 *   inspectPoints: any,
 * }} props
 */
export default function InspectCard({ L, inspectPoints }) {
  return (
    <Card id="rep-inspeccao" title={L(UI.inspectTitle)} note={L(UI.inspectNote)}>
      <Table
        label={L(UI.inspectTitle)}
        columns={[
          { key: 'n', label: L(UI.inspectIdx) },
          { key: 'label', label: L(UI.inspectLabel) },
          { key: 'coords', label: L(UI.inspectCoords) },
          { key: 'h', label: L(UI.inspectHeight), align: 'right' },
          { key: 'photo', label: L(UI.inspectPhoto) },
        ]}
        rows={inspectPoints.map((ip, i) => ({
          key: String(ip.id ?? i),
          cells: [
            <span key="n" className="font-semibold text-orange-300">
              {i + 1}
            </span>,
            ip.label,
            `${ip.point[1].toFixed(6)}, ${ip.point[0].toFixed(6)}`,
            Number.isFinite(ip.heightM) ? ip.heightM : DASH,
            ip.photo === false ? L(UI.inspectNo) : L(UI.inspectYes),
          ],
        }))}
        className="rep-table"
      />
    </Card>
  )
}
