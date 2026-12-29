import { useEffect, useState } from 'react'
import { countParts, lego, models, sources, type Model } from './models'
import { Board, Thumb, type Shape } from './PixelArt'

/** The URL holds what is shown: #kirby-001, or #kirby-001+mini-004 in duo mode. */
const toHash = (shown: Model[]) => '#' + shown.map((m) => m.id).join('+')

const fromHash = (): Model[] => {
  const found = location.hash
    .slice(1)
    .split('+')
    .slice(0, 2)
    .flatMap((id) => models.find((m) => m.id === id) ?? [])
  return found.length ? found : [models[0]]
}

const sourceOf = (m: Model) => sources.find((s) => s.id === m.source)!

export default function App() {
  const [shown, setShown] = useState(fromHash)
  // In duo mode, the side that the gallery and the arrow keys change
  const [side, setSide] = useState(0)
  const [query, setQuery] = useState('')
  const [useLego, setUseLego] = useState(false)
  const [shape, setShape] = useState<Shape>('square')
  const [studs, setStuds] = useState(true)
  const [fill, setFill] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [galleryOpen, setGalleryOpen] = useState(true)
  const [piecesOpen, setPiecesOpen] = useState(true)

  const duo = shown.length === 2
  const active = duo ? side : 0
  const q = query.trim().toLowerCase()
  const visible = models.filter((m) => m.name.toLowerCase().includes(q))

  useEffect(() => {
    const onHash = () => setShown(fromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const activeId = shown[active].id
  useEffect(() => {
    document.getElementById(`thumb-${activeId}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeId, galleryOpen])

  const withModel = (at: number, m: Model) => toHash(shown.map((old, i) => (i === at ? m : old)))

  const neighbour = (m: Model, delta: number) => {
    const at = visible.indexOf(m)
    return visible[at < 0 ? 0 : (at + delta + visible.length) % visible.length]
  }

  const step = (at: number, delta: number) => {
    setSide(at)
    if (visible.length) location.hash = withModel(at, neighbour(shown[at], delta))
  }

  const toggleDuo = () => {
    if (duo) {
      location.hash = toHash([shown[active]])
      setPiecesOpen(true)
      return
    }
    const all = models.indexOf(shown[0])
    location.hash = toHash([shown[0], models[(all + 1) % models.length]])
    setSide(1) // the next click in the gallery chooses the second model
    setGalleryOpen(true)
    // Two boards need the room, unless the screen is wide (or stacked, on phones)
    if (window.innerWidth > 960 && window.innerWidth < 1700) setPiecesOpen(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && ['search', 'radio'].includes(e.target.type)) return
      if (e.key === 'ArrowLeft') step(active, -1)
      if (e.key === 'ArrowRight') step(active, 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const cells = shown.map((m) => m.cells.map((c) => c ?? (fill ? sourceOf(m).background : null)))
  const parts = countParts(cells.flat(), useLego)
  const partsBySide = cells.map((c) => countParts(c, useLego))
  const total = parts.reduce((sum, p) => sum + p.count, 0)
  // The picked colour may not exist in the current models or colour mode
  const highlight = parts.some((p) => p.color === picked) ? picked : null

  return (
    <div className={`app ${galleryOpen ? '' : 'no-gallery'} ${piecesOpen ? '' : 'no-pieces'}`}>
      <nav className="gallery" aria-label="Models">
        <div className="bar">
          {galleryOpen && <h1>Legxel</h1>}
          <button
            className="fold"
            aria-expanded={galleryOpen}
            aria-label={galleryOpen ? 'Hide models' : 'Show models'}
            title={galleryOpen ? 'Hide models' : 'Show models'}
            onClick={() => setGalleryOpen(!galleryOpen)}
          >
            {galleryOpen ? '«' : '»'}
          </button>
          {!galleryOpen && <span className="folded">Models</span>}
        </div>
        {galleryOpen && (
          <>
            <input
              type="search"
              placeholder={`Search ${models.length} models`}
              aria-label="Search models"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {duo && (
              <p className="choosing">
                Choosing the <strong>{active === 0 ? 'left' : 'right'}</strong> model
              </p>
            )}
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
                            href={withModel(active, m)}
                            title={m.name}
                            aria-label={m.name}
                            aria-current={m === shown[active] || undefined}
                            className={shown.includes(m) ? 'shown' : undefined}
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
          </>
        )}
      </nav>

      <main>
        <button className="duo" aria-pressed={duo} onClick={toggleDuo}>
          Duo
        </button>
        <div className="boards">
          {shown.map((m, i) => (
            <section
              key={i}
              className={duo && i === active ? 'slot active' : 'slot'}
              aria-label={duo ? `${i === 0 ? 'Left' : 'Right'} model` : undefined}
              onClick={() => setSide(i)}
            >
              <header>
                <button onClick={() => step(i, -1)} aria-label="Previous model">
                  ←
                </button>
                <div>
                  <h2>{m.name}</h2>
                  <p>
                    {m.id} · {m.width} × {m.height}
                    {sourceOf(m).credit && ` · Art by ${sourceOf(m).credit}`}
                  </p>
                </div>
                <button onClick={() => step(i, 1)} aria-label="Next model">
                  →
                </button>
              </header>
              <Board
                cells={useLego ? cells[i].map((c) => c && lego[c].hex) : cells[i]}
                width={m.width}
                height={m.height}
                shape={shape}
                studs={studs}
                highlight={highlight}
                label={`${m.name} pixel art`}
              />
            </section>
          ))}
        </div>
      </main>

      <aside aria-label="Pieces">
        <div className="bar">
          <button
            className="fold"
            aria-expanded={piecesOpen}
            aria-label={piecesOpen ? 'Hide pieces' : 'Show pieces'}
            title={piecesOpen ? 'Hide pieces' : 'Show pieces'}
            onClick={() => setPiecesOpen(!piecesOpen)}
          >
            {piecesOpen ? '»' : '«'}
          </button>
          {!piecesOpen && <span className="folded">Pieces</span>}
        </div>
        {piecesOpen && (
          <>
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
            {duo && <p className="hint both">For both models (left + right).</p>}
            <ul>
              {parts.map((p) => (
                <li key={p.color}>
                  <button
                    aria-pressed={highlight === p.color}
                    onClick={() => setPicked(highlight === p.color ? null : p.color)}
                  >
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
                    <span className="count">
                      {p.count}×
                      {duo && (
                        <small>
                          {partsBySide.map((side) => side.find((x) => x.color === p.color)?.count ?? 0).join(' + ')}
                        </small>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint">Click a colour to see where it goes.</p>
          </>
        )}
      </aside>
    </div>
  )
}
