import type { Cell } from './models'

/** Small preview, without grid or rulers. */
export function Thumb({ cells, width, height }: { cells: Cell[]; width: number; height: number }) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} shapeRendering="crispEdges" aria-hidden="true">
      {cells.map(
        (c, i) => c && <rect key={i} x={i % width} y={Math.floor(i / width)} width={1} height={1} fill={c} />,
      )}
    </svg>
  )
}

export type Shape = 'square' | 'round'

interface BoardProps {
  cells: Cell[]
  width: number
  height: number
  shape: Shape
  studs: boolean
  highlight: string | null
  label: string
}

const UNIT = 40
const RULER = 22

/** Large building view: one square per brick, with numbered rows and columns. */
export function Board({ cells, width, height, shape, studs, highlight, label }: BoardProps) {
  const range = (n: number) => Array.from({ length: n }, (_, i) => i)
  return (
    <svg
      className="board"
      role="img"
      aria-label={label}
      viewBox={`${-RULER} ${-RULER} ${width * UNIT + RULER * 2} ${height * UNIT + RULER * 2}`}
    >
      {range(width).map((x) => (
        <text key={`x${x}`} x={(x + 0.5) * UNIT} y={-RULER / 2}>
          {x + 1}
        </text>
      ))}
      {range(height).map((y) => (
        <text key={`y${y}`} x={-RULER / 2} y={(y + 0.5) * UNIT}>
          {y + 1}
        </text>
      ))}
      {cells.map((c, i) => {
        const x = (i % width) * UNIT
        const y = Math.floor(i / width) * UNIT
        return (
          <g key={i} opacity={highlight && c !== highlight ? 0.12 : 1}>
            {c && shape === 'square' ? (
              <rect className="cell" x={x} y={y} width={UNIT} height={UNIT} fill={c} />
            ) : (
              <rect className="cell empty" x={x} y={y} width={UNIT} height={UNIT} />
            )}
            {c && shape === 'round' && (
              <circle className="cell" cx={x + UNIT / 2} cy={y + UNIT / 2} r={UNIT * 0.48} fill={c} />
            )}
            {c && studs && <circle className="stud" cx={x + UNIT / 2} cy={y + UNIT / 2} r={UNIT * 0.3} fill={c} />}
          </g>
        )
      })}
    </svg>
  )
}
