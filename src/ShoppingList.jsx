import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import Icon from './Icon.jsx'
import { growFrom } from './motion.js'
import { batchesFor, addUp } from './shopping.js'

// Check marks and batch changes stay on this device so a reload in the store doesn't lose them.
// They expire after 3 days so next week's list starts clean.
const STORE = 'shopping-list'
const readSaved = () => {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(STORE)) || {}).filter(([, x]) => Date.now() - x.at < 3 * 864e5)) }
  catch { return {} }
}
const entry = value => ({ value, at: Date.now() })

const sectionLabel = { fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', margin: '20px 0 6px' }
const stepBtn = { width: 40, height: 40, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--card)', color: 'var(--ink)', fontFamily: 'inherit', fontSize: 18, cursor: 'pointer', flexShrink: 0 }

// orders: the unfinished orders to shop for, due by `through`
export default function ShoppingList({ orders, through, onClose }) {
  const [data, setData] = useState(null) // { recipes, ingredients, supplies }
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(readSaved)

  const save = (key, value) => {
    const next = { ...saved, [key]: entry(value) }
    setSaved(next)
    try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* private browsing: still works until reload */ }
  }

  useEffect(() => {
    const recipeIds = [...new Set(orders.flatMap(o => o.items.map(it => it.recipe_id)).filter(Boolean))]
    const none = { data: [] }
    Promise.all([
      recipeIds.length ? supabase.from('recipes').select('id, name, yield_amount, yield_unit').in('id', recipeIds) : none,
      recipeIds.length ? supabase.from('recipe_ingredients').select('*').in('recipe_id', recipeIds) : none,
      orders.length ? supabase.from('order_supplies').select('*').in('order_id', orders.map(o => o.id)) : none,
    ]).then(([r, i, s]) => {
      const failed = r.error || i.error || s.error
      if (failed) setError(failed.message)
      else setData({ recipes: r.data, ingredients: i.data, supplies: s.data })
    })
  }, [orders])

  const items = orders.flatMap(o => o.items.map(it => ({ ...it, customer: o.customer })))
  const plan = (data?.recipes || []).map(r => {
    const ordered = items.filter(it => it.recipe_id === r.id).reduce((n, it) => n + it.quantity, 0)
    const key = `batches|${r.id}|${ordered}` // a changed order goes back to the worked-out number
    return { ...r, ordered, key, batches: saved[key]?.value ?? batchesFor(ordered, r.yield_amount), ingredients: data.ingredients.filter(i => i.recipe_id === r.id) }
  })
  const counted = plan.filter(r => r.ingredients.length)
  const notCounted = data ? items.filter(it => !counted.some(r => r.id === it.recipe_id)) : []
  const lines = addUp(counted)

  const checkRow = (key, name, amount) => {
    const on = !!saved[key]?.value
    return (
      <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, borderTop: '1px solid var(--line)', fontSize: 16, cursor: 'pointer', color: on ? 'var(--ink-soft)' : 'var(--ink)' }}>
        <input type="checkbox" checked={on} onChange={() => save(key, !on)} style={{ width: 22, height: 22, accentColor: 'var(--accent)', flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}><span className={on ? 'strike on' : 'strike'}>{name}</span></span>
        <span style={{ color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{amount}</span>
      </label>
    )
  }

  return (
    <div className="scrim" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 330, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div ref={growFrom} role="dialog" aria-modal="true" aria-label="Shopping list" onClick={e => e.stopPropagation()} style={{ background: 'var(--card)', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '88vh', overflowY: 'auto', padding: 20, boxSizing: 'border-box', fontFamily: 'var(--font-ui)', color: 'var(--ink)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: 32, fontWeight: 700, lineHeight: 1 }}>Shopping list</div>
            <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginTop: 4 }}>{orders.length} unfinished {orders.length === 1 ? 'order' : 'orders'} due by {through}</div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ width: 40, height: 40, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--ink-soft)' }}><Icon name="x" size={20} /></button>
        </div>

        {error ? (
          <p style={{ color: 'var(--berry)' }}>Couldn't load the list. Close it and try again. ({error})</p>
        ) : !data ? (
          <p style={{ color: 'var(--ink-soft)' }}>Loading…</p>
        ) : (
          <>
            {counted.length > 0 && (
              <>
                <div style={sectionLabel}>What you're making</div>
                {counted.map(r => (
                  <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderTop: '1px solid var(--line)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>{r.name}</div>
                      <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{r.ordered} ordered{r.yield_amount ? ` · a batch makes ${r.yield_amount}` : ' · no yield set'}</div>
                    </div>
                    <button style={stepBtn} aria-label={`Fewer batches of ${r.name}`} disabled={r.batches <= 0} onClick={() => save(r.key, Math.max(0, r.batches - 0.5))}>−</button>
                    <span style={{ minWidth: 64, textAlign: 'center', fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>{r.batches} {r.batches === 1 ? 'batch' : 'batches'}</span>
                    <button style={stepBtn} aria-label={`More batches of ${r.name}`} onClick={() => save(r.key, r.batches + 0.5)}>+</button>
                  </div>
                ))}
              </>
            )}

            {lines.length > 0 && <div style={sectionLabel}>Ingredients</div>}
            {/* the amount is part of the key, so needing more un-checks the line */}
            {lines.map(l => checkRow(`${l.name.toLowerCase()}|${l.amount}`, l.name, l.amount))}

            {data.supplies.length > 0 && <div style={sectionLabel}>Supplies</div>}
            {data.supplies.map(s => checkRow(`supply|${s.id}`, s.supply_name, s.quantity))}

            {lines.length === 0 && data.supplies.length === 0 && <p style={{ color: 'var(--ink-soft)', margin: '20px 0 0' }}>Nothing to buy yet</p>}

            {notCounted.length > 0 && (
              <>
                <div style={sectionLabel}>Not on this list</div>
                {notCounted.map(it => (
                  <div key={it.id} style={{ padding: '8px 0', borderTop: '1px solid var(--line)', fontSize: 14 }}>
                    {it.quantity}× {it.item_name} for {it.customer || 'a customer'}
                    <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{it.recipe_id ? 'Its recipe has no ingredients yet' : 'No recipe picked on the order'}</div>
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
