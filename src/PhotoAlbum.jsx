import { useState, useRef, useEffect } from 'react'

const STEP = 220 // pixels of dragging that move one photo
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi)

// Where a photo sits, by how far it is from the front (0 = front, 1 = next, -1 = previous).
// Halfway between two photos both swing out wide, so they can trade places without cutting through each other.
const place = (o) => {
  const far = Math.abs(o), side = Math.sign(o)
  const x = side * (Math.min(far, 2) * 15 + (far < 1 ? Math.sin(far * Math.PI) * 48 : 0))
  return {
    transform: `translateX(${x}%) rotate(${clamp(o, -2, 2) * 5}deg) scale(${1 - Math.min(far, 2) * 0.07})`,
    zIndex: 10 - Math.round(far * 2),
    opacity: clamp(3 - far, 0, 1),
  }
}

// A fanned stack of photos to swipe through. photos: [{ id, item_name, photo_url }]
export default function PhotoAlbum({ photos, onOpen }) {
  const [at, setAt] = useState(0) // which photo is in front; a fraction while moving
  const drag = useRef(null) // { x, from, moved }
  const swiped = useRef(false) // a swipe that ends on a photo must not also open it
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const last = photos.length - 1
  const front = clamp(Math.round(at), 0, last)

  const glide = (target) => {
    cancelAnimationFrame(frame.current)
    const to = clamp(target, 0, last)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setAt(to); return }
    const from = at
    let start
    const step = (now) => {
      start ??= now
      const p = clamp((now - start) / 380, 0, 1)
      setAt(p < 1 ? from + (to - from) * (1 - Math.pow(1 - p, 3)) : to)
      if (p < 1) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }

  const down = (e) => {
    if (!e.isPrimary || e.button) return
    cancelAnimationFrame(frame.current)
    swiped.current = false
    drag.current = { x: e.clientX, from: at, moved: 0 }
  }
  const move = (e) => {
    const d = drag.current
    if (!d || !e.isPrimary) return
    d.moved = e.clientX - d.x
    if (!swiped.current && Math.abs(d.moved) < 8) return
    if (!swiped.current) { swiped.current = true; e.currentTarget.setPointerCapture(e.pointerId) }
    setAt(clamp(d.from - d.moved / STEP, -0.2, last + 0.2)) // a little give at each end
  }
  const up = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const start = Math.round(d.from), reached = Math.round(at)
    const flick = Math.abs(d.moved) > 40 ? start - Math.sign(d.moved) : start
    glide(reached !== start ? reached : flick)
  }

  return (
    <div role="group" aria-label="Photo album"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={e => {
        const to = clamp(front + ({ ArrowRight: 1, ArrowLeft: -1 }[e.key] || 0), 0, last)
        if (to === front) return
        glide(to)
        e.currentTarget.querySelectorAll('button')[to].focus({ preventScroll: true })
      }}
      style={{ touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none', overflow: 'clip', padding: '18px 0 4px' }}>
      <div style={{ position: 'relative', width: 'min(220px, 58vw)', aspectRatio: '4 / 5', margin: '0 auto' }}>
        {photos.map((p, i) => (
          <button key={p.id} type="button" tabIndex={Math.abs(i - front) <= 1 ? 0 : -1}
            aria-label={i === front ? `Open ${p.item_name}` : `Show ${p.item_name}`}
            onClick={() => { if (swiped.current) return; if (i === front) onOpen(p.id); else glide(i) }}
            style={{ position: 'absolute', inset: 0, padding: 0, border: '4px solid var(--card)', borderRadius: 20, overflow: 'hidden', background: 'var(--line)', boxShadow: '0 8px 24px -8px rgba(47,51,41,0.35)', cursor: 'pointer', transition: 'none', pointerEvents: Math.abs(i - at) < 3 ? 'auto' : 'none', ...place(i - at) }}>
            {/* only nearby photos are downloaded */}
            {Math.abs(i - at) < 3 && <img src={p.photo_url} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
          </button>
        ))}
      </div>
      <div aria-live="polite" style={{ textAlign: 'center', marginTop: 20 }}>
        <div style={{ fontFamily: 'var(--font-hand)', fontSize: 20, color: 'var(--ink)' }}>{photos[front].item_name}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>{front + 1} of {photos.length}</div>
      </div>
    </div>
  )
}
