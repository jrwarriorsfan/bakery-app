import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { kept, useKeep } from './kept.js'
import IconNotes from './assets/icons/IconNotes.jsx'
import Icon from './Icon.jsx'

export default function Notes() {
  const [notes, setNotes] = useState(kept.notes ?? [])
  const [loading, setLoading] = useState(notes.length === 0)
  const [input, setInput] = useState('')

  useKeep({ notes })

  useEffect(() => {
    loadNotes()
  }, [])

  const loadNotes = async () => {
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })
    if (!error) setNotes(data)
    setLoading(false)
  }

  const addNote = async () => {
  if (!input.trim()) return
  const { data, error } = await supabase
    .from('notes')
    .insert({ content: input })
    .select()
    .single()
  if (!error) {
    setNotes(prev =>
      [data, ...prev].sort((a, b) => b.pinned - a.pinned || new Date(b.created_at) - new Date(a.created_at))
    )
    setInput('')
  }
}

  const togglePin = async (note) => {
    const { error } = await supabase
      .from('notes')
      .update({ pinned: !note.pinned })
      .eq('id', note.id)
    if (!error) {
      setNotes(prev =>
        [...prev.map(n => n.id === note.id ? { ...n, pinned: !n.pinned } : n)]
          .sort((a, b) => b.pinned - a.pinned || new Date(b.created_at) - new Date(a.created_at))
      )
    }
  }

  const deleteNote = async (id) => {
    const { error } = await supabase.from('notes').delete().eq('id', id)
    if (!error) setNotes(prev => prev.filter(n => n.id !== id))
  }

  const fmtDate = (s) => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

  return (
    <div style={{ fontFamily: 'var(--font-ui)', padding: '22px 16px 60px', maxWidth: 760, margin: '0 auto' }}>
      <div style={{ position: 'relative', minHeight: 60, marginBottom: 4 }}>
        <h1 style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 52, color: 'var(--ink)', margin: 0, lineHeight: 0.9 }}>Notes</h1>
        <IconNotes className="draw" style={{ width: 250, height: 250, color: 'var(--ink)', position: 'absolute', top: -80, right: -70, zIndex: 0, pointerEvents: 'none' }} />
      </div>
      <p style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink-soft)', margin: '0 0 22px' }}>jot it down before you forget</p>

      {/* input */}
      <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, padding: 18, marginBottom: 24 }}>
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addNote() } }}
          placeholder="Need more vanilla extract, call Maria about her order, don't forget the birthday cake for Saturday..."
          style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-ui)', fontSize: 15, fontWeight: 400, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none', resize: 'vertical', minHeight: 80, color: 'var(--ink)', background: '#fff' }}
        />
        <button
          onClick={addNote}
          className="btn-primary" style={{ marginTop: 10 }}
        >
          + Add note
        </button>
      </div>

      {loading ? (
        <p style={{ color: 'var(--ink-soft)' }}>Loading…</p>
      ) : notes.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, padding: '40px 20px', textAlign: 'center', color: 'var(--ink-soft)' }}>
          <div style={{ fontFamily: 'var(--font-hand)', fontSize: 22, color: 'var(--ink)', marginBottom: 6 }}>Nothing jotted down yet</div>
          <div>Write the first one above</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notes.map(n => (
            <div key={n.id} style={{ background: n.pinned ? '#FEF3C7' : 'var(--card)', border: `1px solid ${n.pinned ? 'var(--gold)' : 'var(--line)'}`, borderRadius: 14, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, color: 'var(--ink)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{n.content}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 6 }}>{fmtDate(n.created_at)}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  onClick={() => togglePin(n)}
                  title={n.pinned ? 'Unpin' : 'Pin'}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 16, padding: '4px 6px', borderRadius: 8, color: n.pinned ? 'var(--gold)' : 'var(--ink-soft)' }}
                 aria-label={n.pinned ? 'Unpin note' : 'Pin note'}>
                  <Icon name="pin" fill={!!n.pinned} />
                </button>
                <button
                  onClick={() => deleteNote(n.id)}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 15, padding: '4px 6px', borderRadius: 8, color: 'var(--ink-soft)' }}
                 aria-label="Delete note">
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}