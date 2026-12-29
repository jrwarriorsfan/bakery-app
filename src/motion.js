import { flushSync } from 'react-dom'

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)' // same curve as --ease
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// the last thing tapped, so a pop-up knows where it came from
let tapped = null
document.addEventListener('click', e => {
  const el = e.target.closest?.('[data-grow], button')
  if (el) tapped = { el, box: el.getBoundingClientRect(), at: performance.now() }
}, true)

const toward = (from, to) =>
  `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px) scale(${to.width / from.width}, ${to.height / from.height})`

// ref for a pop-up: it grows out of the thing that was tapped and shrinks back into it
export const growFrom = (panel) => {
  if (!panel || still()) return
  const opened = performance.now()
  const from = tapped && opened - tapped.at < 600 ? tapped : null
  const box = panel.getBoundingClientRect()
  panel.animate([{ transform: from ? toward(box, from.box) : 'translateY(12px)', opacity: 0.4 }, { opacity: 1, offset: 0.3 }, { transform: 'none' }], { duration: 340, easing: EASE })
  // the words fade in once the card is near full size, so they never look stretched
  for (const child of panel.children) child.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: 340, easing: EASE })

  return () => {
    if (performance.now() - opened < 50) return // React's double mount while developing
    // the real pop-up closes at once; an empty copy does the shrinking, so nothing waits for it
    const last = panel.getBoundingClientRect()
    const home = from?.el.isConnected && from.el.getBoundingClientRect()
    const ghost = document.createElement('div')
    ghost.className = 'pop-ghost'
    Object.assign(ghost.style, { left: `${last.left}px`, top: `${last.top}px`, width: `${last.width}px`, height: `${last.height}px` })
    document.body.append(ghost)
    ghost.animate([{ opacity: 1 }, { opacity: 0.7, offset: 0.6 }, { opacity: 0, transform: home?.width ? toward(last, home) : 'scale(0.96)' }], { duration: 240, easing: EASE, fill: 'forwards' })
    setTimeout(() => ghost.remove(), 240)
  }
}

// runs a state change, then slides everything marked data-glide from its old place to its new one
export const glide = (change) => {
  if (still()) return change()
  const find = () => [...document.querySelectorAll('[data-glide]')].map(el => [el, el.getBoundingClientRect().top])
  const before = new Map(find().map(([el, top]) => [el.dataset.glide, top]))
  flushSync(change)
  const after = find()
  const moved = new Map(after.map(([el, top]) => [el, before.has(el.dataset.glide) ? before.get(el.dataset.glide) - top : null]))
  for (const [el, top] of after) {
    const y = moved.get(el)
    const parent = moved.get(el.parentElement.closest('[data-glide]'))
    if (Math.min(top, top + (y ?? 0)) > window.innerHeight || Math.max(top, top + (y ?? 0)) < -300) continue // off the screen
    if (y === null) { if (parent !== null) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: EASE }) }
    else if (Math.abs(y - (parent ?? 0)) > 0.5) el.animate([{ transform: `translateY(${y - (parent ?? 0)}px)` }, { transform: 'none' }], { duration: 320, easing: EASE })
  }
}
