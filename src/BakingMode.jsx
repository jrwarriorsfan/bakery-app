import { useState, useEffect, useRef } from 'react'
import Icon from './Icon.jsx'
import { stepMinutes } from './bakingTime.js'

const fmt = n => String(+Number(n).toFixed(2))
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

// Full-screen, one step at a time. Page 0 is "get ready": oven and ingredient checklist.
export default function BakingMode({ recipe, ingredients, scale, onClose }) {
  const steps = (recipe.steps || '').split('\n').map(t => t.trim()).filter(Boolean)
  const [page, setPage] = useState(0)
  const [checked, setChecked] = useState({})
  const [timer, setTimer] = useState(null) // { label, endAt } running, { label, left } paused, { label, done: true }
  const [now, setNow] = useState(() => Date.now())
  const audio = useRef(null)

  // keep the phone screen on while baking
  useEffect(() => {
    let lock = null
    const grab = () => navigator.wakeLock?.request('screen').then(l => { lock = l }).catch(() => {})
    const onVisible = () => document.visibilityState === 'visible' && grab()
    grab()
    document.addEventListener('visibilitychange', onVisible)
    return () => { document.removeEventListener('visibilitychange', onVisible); lock?.release() }
  }, [])

  const ring = () => {
    navigator.vibrate?.([400, 200, 400, 200, 400])
    const ctx = audio.current
    if (!ctx) return
    ;[0, 0.5, 1].forEach(at => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = 880; g.gain.value = 0.2
      o.connect(g); g.connect(ctx.destination)
      o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.3)
    })
  }

  // count down; ring when it reaches zero
  useEffect(() => {
    if (!timer?.endAt) return
    const id = setInterval(() => {
      if (Date.now() >= timer.endAt) { setTimer({ label: timer.label, done: true }); ring() }
      else setNow(Date.now())
    }, 500)
    return () => clearInterval(id)
  }, [timer])

  const startTimer = (minutes, label) => {
    // phones only allow sound that was set up during a tap, so make it here
    audio.current ||= new (window.AudioContext || window.webkitAudioContext)()
    audio.current.resume()
    const t = Date.now()
    setNow(t)
    setTimer({ label, endAt: t + minutes * 60000 })
  }
  const pauseResume = () => {
    const t = Date.now()
    setNow(t)
    setTimer(x => x.endAt ? { label: x.label, left: x.endAt - t } : { label: x.label, endAt: t + x.left })
  }

  const close = () => {
    if ((timer?.endAt || timer?.left) && !confirm('A timer is still running. Leave Baking Mode?')) return
    onClose()
  }

  const last = steps.length
  const text = page > 0 ? steps[page - 1] : null
  const minutes = text ? stepMinutes(text, recipe.bake_minutes) : null
  const bigBtn = { flex: 1, minHeight: 56, borderRadius: 14, fontFamily: 'var(--font-ui)', fontSize: 17, fontWeight: 600, cursor: 'pointer' }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Baking ${recipe.name}`} style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'var(--paper)', display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-ui)', color: 'var(--ink)', padding: 'max(16px, env(safe-area-inset-top)) 20px max(16px, env(safe-area-inset-bottom))' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 32, lineHeight: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{recipe.name}</div>
          <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {page === 0 ? 'Get ready' : `Step ${page} of ${last}`}{scale !== 1 && ` · ${scale === 0.5 ? '½' : `×${scale}`} batch`}
          </div>
        </div>
        <button onClick={close} aria-label="Leave Baking Mode" style={{ width: 44, height: 44, border: '1px solid var(--line)', borderRadius: 12, background: 'var(--card)', color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="x" size={20} /></button>
      </div>

      <div style={{ height: 4, background: 'var(--line)', borderRadius: 2, margin: '14px 0 0', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${(page / last) * 100}%`, background: 'var(--accent)', transition: 'width 300ms var(--ease)' }} />
      </div>

      {timer && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, padding: '10px 14px', borderRadius: 14, background: timer.done ? 'var(--accent)' : 'var(--card)', color: timer.done ? '#fff' : 'var(--ink)', border: '1px solid var(--line)' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{timer.label}</div>
            <div style={{ fontSize: 28, fontWeight: 600, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
              {timer.done ? 'Time’s up' : clock(timer.endAt ? timer.endAt - now : timer.left)}
            </div>
          </div>
          {!timer.done && <button onClick={pauseResume} style={{ minHeight: 44, padding: '0 14px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--paper)', color: 'var(--ink)', fontFamily: 'inherit', fontSize: 15, fontWeight: 500, cursor: 'pointer' }}>{timer.endAt ? 'Pause' : 'Resume'}</button>}
          <button onClick={() => setTimer(null)} aria-label={timer.done ? 'Dismiss timer' : 'Cancel timer'} style={{ width: 44, height: 44, borderRadius: 10, border: 'none', background: 'transparent', color: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name={timer.done ? 'check' : 'x'} size={20} /></button>
        </div>
      )}

      <div key={page} className="tab-content" style={{ flex: 1, overflowY: 'auto', padding: '24px 0', display: 'flex', flexDirection: 'column', justifyContent: page === 0 ? 'flex-start' : 'center' }}>
        {page === 0 ? (
          <>
            {recipe.oven_temp && <div style={{ fontSize: 22, marginBottom: 18 }}>Preheat the oven to <b style={{ fontWeight: 600 }}>{recipe.oven_temp}°F</b></div>}
            {ingredients.length > 0 ? (
              <>
                <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginBottom: 8 }}>Gather your ingredients</div>
                {ingredients.map(ing => (
                  <label key={ing.id} style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 52, borderTop: '1px solid var(--line)', fontSize: 19, cursor: 'pointer', color: checked[ing.id] ? 'var(--ink-soft)' : 'var(--ink)' }}>
                    <input type="checkbox" checked={!!checked[ing.id]} onChange={() => setChecked(c => ({ ...c, [ing.id]: !c[ing.id] }))} style={{ width: 24, height: 24, accentColor: 'var(--accent)', flexShrink: 0 }} />
                    <span style={{ flex: 1 }}><span className={checked[ing.id] ? 'strike on' : 'strike'}>{ing.ingredient_name}</span></span>
                    {ing.quantity != null && <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--ink-soft)' }}>{fmt(ing.quantity * scale)} {ing.unit}</span>}
                  </label>
                ))}
              </>
            ) : !recipe.oven_temp && <div style={{ fontSize: 20, color: 'var(--ink-soft)' }}>Ready when you are</div>}
          </>
        ) : (
          <>
            <div style={{ fontSize: 'clamp(26px, 7vw, 38px)', lineHeight: 1.35 }}>{text}</div>
            {minutes && !timer?.endAt && !timer?.left && (
              <button onClick={() => startTimer(minutes, `Step ${page}: ${text}`)} style={{ alignSelf: 'flex-start', marginTop: 24, minHeight: 52, padding: '0 20px', borderRadius: 14, border: '1px solid var(--accent)', background: 'var(--card)', color: 'var(--accent)', fontFamily: 'inherit', fontSize: 17, fontWeight: 600, cursor: 'pointer' }}>
                Start {minutes} min timer
              </button>
            )}
          </>
        )}
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button onClick={() => setPage(p => p - 1)} disabled={page === 0} style={{ ...bigBtn, border: '1px solid var(--line)', background: 'var(--card)', color: 'var(--ink)', opacity: page === 0 ? 0.4 : 1 }}>Back</button>
        <button onClick={() => (page === last ? close() : setPage(p => p + 1))} style={{ ...bigBtn, border: 'none', background: 'var(--accent)', color: '#fff' }}>
          {page === 0 ? 'Start' : page === last ? 'Done' : 'Next'}
        </button>
      </div>
    </div>
  )
}
