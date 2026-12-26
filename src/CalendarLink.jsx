import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import Icon from './Icon.jsx'

const soft = { fontSize: 14, color: 'var(--ink-soft)', lineHeight: 1.5 }
const plain = { background: 'transparent', border: '1px solid var(--line)', borderRadius: 11, padding: '11px 18px', fontFamily: 'inherit', fontWeight: 600, fontSize: 14, color: 'var(--ink)', cursor: 'pointer' }

// Connects the phone's calendar to the private order feed (supabase/functions/calendar)
export default function CalendarLink({ onClose }) {
  const [key, setKey] = useState(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    (async () => {
      let { data, error } = await supabase.from('calendar_links').select('key').maybeSingle()
      if (!data && !error) { // first time: make the link; if another tab just did, use that one
        const { data: { session } } = await supabase.auth.getSession()
        ;({ error } = await supabase.from('calendar_links').upsert({ user_id: session.user.id }, { onConflict: 'user_id', ignoreDuplicates: true }))
        if (!error) ({ data, error } = await supabase.from('calendar_links').select('key').single())
      }
      if (error) setError(error.message)
      else setKey(data.key)
    })()
  }, [])

  const link = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calendar?key=${key}`

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setNote('Link copied. Anyone who has it can see upcoming orders.') }
    catch { setNote("Couldn't copy the link.") }
  }
  const replace = async () => {
    if (!confirm('Make a new link? The old one stops working, so any phone using it has to connect again.')) return
    const { data, error } = await supabase.from('calendar_links').update({ key: crypto.randomUUID() }).eq('key', key).select('key').single()
    if (error) { setNote("Couldn't make a new link, so the old one still works. " + error.message); return }
    setKey(data.key)
    setNote('New link ready. Connect the calendar again, then delete the old Bake Book calendar on the phone.')
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 330, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div role="dialog" aria-modal="true" aria-labelledby="calendar-title" onClick={e => e.stopPropagation()} onKeyDown={e => e.key === 'Escape' && onClose()}
        style={{ background: 'var(--card)', borderRadius: 20, padding: 24, width: '100%', maxWidth: 420, boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <h2 id="calendar-title" style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 30, margin: 0 }}>Orders on your calendar</h2>
          <button autoFocus type="button" onClick={onClose} aria-label="Close" style={{ background: 'transparent', border: 'none', color: 'var(--ink-soft)', cursor: 'pointer', padding: 6 }}><Icon name="x" size={20} /></button>
        </div>
        {error ? <p role="alert" style={soft}>The calendar isn't available right now. {error}</p> : !key ? <p style={soft}>Loading…</p> : (
          <>
            <p style={{ ...soft, margin: '0 0 18px' }}>Adds a Bake Book calendar to this iPhone with each order's day, customer and items. New and changed orders show up by themselves, though it can take a while.</p>
            <a href={link.replace(/^https?:/, 'webcal:')} className="btn-primary" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', borderRadius: 11, padding: '13px 18px', marginBottom: 10 }}>Connect my calendar</a>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={copy} style={{ ...plain, flex: 1 }}>Copy link</button>
              <button type="button" onClick={replace} style={{ ...plain, flex: 1 }}>Replace link</button>
            </div>
            <p role="status" style={{ ...soft, fontSize: 13, margin: note ? '12px 0 0' : 0 }}>{note}</p>
          </>
        )}
      </div>
    </div>
  )
}
