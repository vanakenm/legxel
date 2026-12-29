import { useEffect, useState } from 'react'
import { countParts, lego, models, sources } from './models'
import { Board, Thumb, type Shape } from './PixelArt'

const fromHash = () => models.find((m) => m.id === location.hash.slice(1)) ?? models[0]

export default function App() {
  const [model, setModel] = useState(fromHash)
  const [query, setQuery] = useState('')
  const [useLego, setUseLego] = useState(false)
  const [shape, setShape] = useState<Shape>('square')
  const [studs, setStuds] = useState(true)
  const [fill, setFill] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)

  const q = query.trim().toLowerCase()
  const visible = models.filter((m) => m.name.toLowerCase().includes(q))

  useEffect(() => {
    const onHash = () => setModel(fromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    document.getElementById(`thumb-${model.id}`)?.scrollIntoView({ block: 'nearest' })
  }, [model])

  const step = (delta: number) => {
    if (!visible.length) return
    const at = visible.indexOf(model)
    const next = at < 0 ? 0 : (at + delta + visible.length) % visible.length
    location.hash = visible[next].id
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && ['search', 'radio'].includes(e.target.type)) return
      if (e.key === 'ArrowLeft') step(-1)
      if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const source = sources.find((s) => s.id === model.source)!
  const cells = model.cells.map((c) => c ?? (fill ? source.background : null))
  const parts = countParts(cells, useLego)
  const total = parts.reduce((sum, p) => sum + p.count, 0)
  const shown = useLego ? cells.map((c) => c && lego[c].hex) : cells
  // The picked colour may not exist in the current model or colour mode
  const highlight = parts.some((p) => p.color === picked) ? picked : null

  return (
    <div className="app">
      <nav className="gallery" aria-label="Models">
        <h1>Legxel</h1>
        <input
          type="search"
          placeholder={`Search ${models.length} models`}
          aria-label="Search models"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="groups">
          {sources.map((s) => {
            const group = visible.filter((m) => m.source === s.id)
            return (
              group.length > 0 && (
                <section key={s.id}>
                  <h2>
                    {s.title} <span>{group.length}</span>
                  </h2>
                  <div className="thumbs">
                    {group.map((m) => (
                      <a
                        key={m.id}
                        id={`thumb-${m.id}`}
                        href={`#${m.id}`}
                        title={m.name}
                        aria-label={m.name}
                        aria-current={m === model || undefined}
                      >
                        <Thumb {...m} />
                      </a>
                    ))}
                  </div>
                </section>
              )
            )
          })}
          {visible.length === 0 && <p className="none">No model matches “{query}”.</p>}
        </div>
      </nav>

      <main>
        <header>
          <button onClick={() => step(-1)} aria-label="Previous model">
            ←
          </button>
          <div>
            <h2>{model.name}</h2>
            <p>
              {model.id} · {model.width} × {model.height}
              {source.credit && ` · Art by ${source.credit}`}
            </p>
          </div>
          <button onClick={() => step(1)} aria-label="Next model">
            →
          </button>
        </header>
        <Board
          cells={shown}
          width={model.width}
          height={model.height}
          shape={shape}
          studs={studs}
          highlight={highlight}
          label={`${model.name} pixel art`}
        />
      </main>

      <aside>
        <div className="options">
          <fieldset>
            <legend>Pieces</legend>
            {(['square', 'round'] as const).map((s) => (
              <label key={s}>
                <input type="radio" name="shape" checked={shape === s} onChange={() => setShape(s)} />{' '}
                {s === 'square' ? 'Square' : 'Round'}
              </label>
            ))}
          </fieldset>
          <label>
            <input type="checkbox" checked={useLego} onChange={(e) => setUseLego(e.target.checked)} /> LEGO colours
          </label>
          <label>
            <input type="checkbox" checked={fill} onChange={(e) => setFill(e.target.checked)} /> Fill background
          </label>
          <label>
            <input type="checkbox" checked={studs} onChange={(e) => setStuds(e.target.checked)} /> Studs
          </label>
        </div>
        <h2>
          {total} bricks, {parts.length} {parts.length === 1 ? 'colour' : 'colours'}
        </h2>
        <ul>
          {parts.map((p) => (
            <li key={p.color}>
              <button aria-pressed={highlight === p.color} onClick={() => setPicked(highlight === p.color ? null : p.color)}>
                <span className="swatch" style={{ background: p.color }} />
                <span className="part">
                  <strong>{p.legoName}</strong>
                  <small>
                    {useLego ? (
                      p.legoHex
                    ) : (
                      <>
                        <i style={{ background: p.legoHex }} /> closest to {p.color}
                      </>
                    )}
                  </small>
                </span>
                <span className="count">{p.count}×</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="hint">Click a colour to see where it goes.</p>
      </aside>
    </div>
  )
}
