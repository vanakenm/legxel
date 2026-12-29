import data from './data/models.json'
import names from './data/names.json'

export type Cell = string | null

export interface Model {
  id: string
  name: string
  source: string
  width: number
  height: number
  cells: Cell[]
}

export interface Source {
  id: string
  title: string
  credit: string | null
  background: string
}

export const sources: Source[] = data.sources
export const lego: Record<string, { name: string; hex: string }> = data.lego

export const models: Model[] = data.models.map((m) => ({
  ...m,
  name: (names as Record<string, string>)[m.id] ?? m.id,
}))

export interface Part {
  color: string
  legoName: string
  legoHex: string
  count: number
}

/** Colours used by the cells, most used first. `toLego` merges shades that share a LEGO colour. */
export function countParts(cells: Cell[], toLego: boolean): Part[] {
  const parts = new Map<string, Part>()
  for (const cell of cells) {
    if (!cell) continue
    const { name, hex } = lego[cell]
    const color = toLego ? hex : cell
    const part = parts.get(color)
    if (part) part.count++
    else parts.set(color, { color, legoName: name, legoHex: hex, count: 1 })
  }
  return [...parts.values()].sort((a, b) => b.count - a.count)
}
