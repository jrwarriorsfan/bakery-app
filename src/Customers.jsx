import { useState, useEffect } from 'react'
import { copyItemPhotos } from './orderPhotos.js'
import { supabase } from './supabase'
import { kept, useKeep } from './kept.js'
import { readPages, notDeleted } from './orders.js'
import IconCustomers from './assets/icons/IconCustomers.jsx'
import Icon from './Icon.jsx'
import Allergy from './Allergy.jsx'
import Connections from './Connections.jsx'
import { profileUrl } from './social.js'
import { payLabel, received } from './payment.js'

const BLANK = { name: '', phone: '', notes: '', favorite_items: '', allergies: '', instagram: '', facebook: '' }

const COLORS = [
  '#C8643C', '#B5394F', '#6F8C57', '#4A7FA5', '#8B5E9E',
  '#D9982E', '#3D8C7A', '#C45B8A', '#5B7EC4', '#A06040'
]

// still saved on new customers; the avatar now uses tintFor(name) below
const getColor = () => COLORS[Math.floor(Math.random() * COLORS.length)]

// Soft garden tints: a light fill with darker initials, picked from the name so a person always gets the same one
const TINTS = [
  { bg: '#E3EBDA', ink: '#3F5A2E' }, // sage
  { bg: '#F4E0D6', ink: '#8A3F22' }, // terracotta
  { bg: '#F6EBCB', ink: '#735410' }, // butter
  { bg: '#F3DDE2', ink: '#8A2A3D' }, // berry
  { bg: '#E8E1F0', ink: '#55427A' }, // lavender
  { bg: '#DDE7F0', ink: '#2F5375' }, // bluebell
  { bg: '#D9EBE6', ink: '#2B6155' }, // mint
  { bg: '#EDE3D8', ink: '#6B4A2E' }, // cocoa
]
const tintFor = (name = '') => {
  let h = 2166136261 // FNV-1a: spreads similar names across the palette
  for (const ch of name.trim().toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return TINTS[h % TINTS.length]
}

const initials = (name) => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

const fmtDate = (s) => {
  if (!s) return ''
  return new Date(s + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const statusColors = { New: '#FBE6E6', Confirmed: '#E7EEF6', Baking: '#FCF0D9', Done: '#EEF4E7' }
const statusText = { New: '#8E2433', Confirmed: '#2D4F77', Baking: '#8A5B12', Done: '#46612F' }

export default function Customers({ onNavigate, onViewProject }) {
  const [customers, setCustomers] = useState(kept.customers ?? [])
  const [selected, setSelected] = useState(null)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(customers.length === 0)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(BLANK)

  useEffect(() => { loadCustomers() }, [])

  const loadCustomers = async () => {
    const { data, error } = await supabase.from('customers').select('*').order('name')
    if (!error) setCustomers(data)
    setLoading(false)
  }

const loadOrders = async (customerId) => {
  const { data: ordersData, error } = await supabase
    .from('orders').select('*').eq('customer_id', customerId).order('due_date', { ascending: false })
  if (error) return

  const orderIds = ordersData.map(o => o.id)
  const [{ data: itemsData }, { data: projectsData }] = orderIds.length > 0
    ? await Promise.all([
        supabase.from('order_items').select('*').in('order_id', orderIds),
        supabase.from('projects').select('id, order_id').in('order_id', orderIds),
      ])
    : [{ data: [] }, { data: [] }]

  const merged = ordersData.filter(notDeleted).map(o => ({
    ...o,
    items: itemsData.filter(it => it.order_id === o.id),
    linkedProjectId: projectsData?.find(p => p.order_id === o.id)?.id || null,
  }))
  setOrders(merged)
}

const duplicateOrder = async (order) => {
  const { data: newOrder, error } = await supabase
    .from('orders')
    .insert({
      customer_name: order.customer_name,
      contact: order.contact,
      customer_id: order.customer_id || null,
      due_date: todayStr(),
      notes: order.notes,
      status: 'New',
      paid: false,
      amount_paid: null,
      price: order.price,
      inspiration_photo_url: order.inspiration_photo_url,
    })
    .select()
    .single()
  if (error) { alert("Couldn't duplicate the order: " + error.message); return }

  if (order.items && order.items.length > 0) {
    const { data: newItems } = await supabase.from('order_items').insert(
      order.items.map(it => ({
        order_id: newOrder.id,
        item_name: it.item_name,
        quantity: it.quantity,
        recipe_id: it.recipe_id,
        subcategory_id: it.subcategory_id,
        option_id: it.option_id,
        cake_build_id: it.cake_build_id,
        flavor: it.flavor,
        notes: it.notes,
      }))
    ).select('id')
    if (newItems) await copyItemPhotos(order.items, newItems)
  }

  const { data: supplies } = await supabase.from('order_supplies').select('*').eq('order_id', order.id)
  if (supplies && supplies.length > 0) {
    await supabase.from('order_supplies').insert(
      supplies.map(s => ({ order_id: newOrder.id, supply_name: s.supply_name, quantity: s.quantity }))
    )
  }

  loadOrders(selected.id)
  if (onNavigate) onNavigate('orders')
}

  const [allOrders, setAllOrders] = useState(kept.customersOrders ?? [])
  useKeep({ customers, customersOrders: allOrders })

  useEffect(() => {
    readPages(() => supabase.from('orders').select('id, customer_id, paid, price, amount_paid').order('id')).then(({ data }) => {
      if (data) setAllOrders(data)
    })
  }, [])

  const lifetimeSpend = (customerId) => {
    return allOrders
      .filter(o => o.customer_id === customerId && notDeleted(o))
      .reduce((sum, o) => sum + received(o), 0)
  }

  const selectCustomer = (customer) => {
    if (selected?.id === customer.id) {
      setSelected(null)
      setOrders([])
      setEditing(false)
    } else {
      setSelected(customer)
      setEditing(false)
      loadOrders(customer.id)
    }
  }

  const linksOk = () => {
    const bad = ['instagram', 'facebook'].find(site => form[site].trim() && !profileUrl(site, form[site]))
    if (bad) alert(`That ${bad === 'instagram' ? 'Instagram' : 'Facebook'} doesn't look right. Enter their username or paste the link to their profile.`)
    return !bad
  }

  const addCustomer = async () => {
    if (!form.name.trim() || !linksOk()) return
    const color = getColor()
    const { data, error } = await supabase
      .from('customers')
      .insert({ name: form.name, phone: form.phone, notes: form.notes, favorite_items: form.favorite_items, allergies: form.allergies.trim() || null, instagram: form.instagram.trim() || null, facebook: form.facebook.trim() || null, color })
      .select().single()
    if (error) alert("Couldn't save the customer: " + error.message)
    else {
      setCustomers(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)))
      setForm(BLANK)
      setAdding(false)
    }
  }

  const saveEdit = async () => {
    if (!form.name.trim() || !linksOk()) return
    const { error } = await supabase
      .from('customers')
      .update({ name: form.name, phone: form.phone, notes: form.notes, favorite_items: form.favorite_items, allergies: form.allergies.trim() || null, instagram: form.instagram.trim() || null, facebook: form.facebook.trim() || null })
      .eq('id', selected.id)
    if (error) alert("Couldn't save the changes: " + error.message)
    else {
      const updated = { ...selected, ...form }
      setCustomers(prev => prev.map(c => c.id === selected.id ? updated : c).sort((a, b) => a.name.localeCompare(b.name)))
      setSelected(updated)
      setEditing(false)
    }
  }

  const toggleFavorite = async (customer) => {
    const { error } = await supabase
      .from('customers').update({ favorite: !customer.favorite }).eq('id', customer.id)
    if (!error) {
      const updated = { ...customer, favorite: !customer.favorite }
      setCustomers(prev => prev.map(c => c.id === customer.id ? updated : c))
      if (selected?.id === customer.id) setSelected(updated)
    }
  }

  const deleteCustomer = async (id) => {
    if (!confirm('Delete this customer?')) return
    const { error } = await supabase.from('customers').delete().eq('id', id)
    if (!error) {
      setCustomers(prev => prev.filter(c => c.id !== id))
      if (selected?.id === id) { setSelected(null); setOrders([]) }
    }
  }

  const todayStr = () => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const favorites = customers.filter(c => c.favorite)
  const filtered = customers.filter(c =>
    !search || c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.toLowerCase().includes(search.toLowerCase())
  )

  const avatarStyle = (c, size = 44) => ({
    width: size, height: size, borderRadius: '50%',
    background: tintFor(c.name).bg,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontWeight: 600, fontSize: size * 0.33, color: tintFor(c.name).ink, flexShrink: 0
  })

  const formFields = (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      {[
        { label: 'Name', key: 'name', placeholder: 'Maria', full: true },
        { label: 'Phone', key: 'phone', placeholder: '555-0192' },
        { label: 'Favorite items', key: 'favorite_items', placeholder: 'chocolate chip cookies, tres leches...' },
        { label: 'Allergies', key: 'allergies', placeholder: 'peanuts, dairy...', full: true },
        { label: 'Instagram', key: 'instagram', placeholder: 'username or profile link' },
        { label: 'Facebook', key: 'facebook', placeholder: 'paste profile link' },
        { label: 'Notes', key: 'notes', placeholder: 'preferences, delivery details...', full: true },
      ].map(f => (
        <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0, gridColumn: f.full ? '1 / -1' : 'auto' }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>{f.label}</label>
          <input
            value={form[f.key]}
            onChange={e => setForm({ ...form, [f.key]: e.target.value })}
            placeholder={f.placeholder}
            style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }}
          />
        </div>
      ))}
    </div>
  )

  return (
    <div style={{ fontFamily: 'var(--font-ui)', padding: '22px 16px 60px', maxWidth: 760, margin: '0 auto' }}>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 40, height: 40, position: 'relative', flexShrink: 0 }}>
            <IconCustomers className="draw" style={{ width: 80, height: 80, color: 'var(--ink)', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 42, color: 'var(--ink)', margin: 0, lineHeight: 0.9 }}>Customers</h1>
        </div>
        <button onClick={() => { setAdding(s => !s); setSelected(null) }} className="btn-primary">
          {adding ? 'Cancel' : '+ Add customer'}
        </button>
      </div>
      <p style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink-soft)', margin: '0 0 18px' }}>the people you bake for</p>

      {/* add form */}
      {adding && (
        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, padding: 18, marginBottom: 24 }}>
          <h2 style={{ fontFamily: 'var(--font-title)', fontSize: 26, fontWeight: 700, margin: '0 0 14px' }}>New customer</h2>
          {formFields}
          <button onClick={addCustomer} className="btn-primary" style={{ marginTop: 14 }}>
            Save customer
          </button>
        </div>
      )}

      {/* favorites row */}
      {favorites.length > 0 && (
        <div style={{ marginBottom: 22 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 12 }}>Favorites</div>
          <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 8, paddingTop: 4, paddingLeft: 4, paddingRight: 4 }}>
            {favorites.map(c => (
              <div key={c.id} onClick={() => selectCustomer(c)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: 'pointer', minWidth: 56 }}>
                <div style={{ ...avatarStyle(c, 56), boxShadow: selected?.id === c.id ? `0 0 0 3px ${tintFor(c.name).ink}` : 'none' }}>
                  {initials(c.name)}
                </div>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--ink)', textAlign: 'center', maxWidth: 56, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name.split(' ')[0]}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* search */}
      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search customers..."
        style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 12, padding: '10px 14px', outline: 'none', background: 'var(--card)', color: 'var(--ink)', marginBottom: 14 }}
      />

      {loading ? (
        <p style={{ color: 'var(--ink-soft)' }}>Loading…</p>
      ) : filtered.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, padding: '40px 20px', textAlign: 'center', color: 'var(--ink-soft)' }}>
          <div style={{ fontFamily: 'var(--font-hand)', fontSize: 22, color: 'var(--ink)', marginBottom: 6 }}>No customers yet</div>
          <div>Add the first person you bake for</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map(c => (
            <div key={c.id}>
              {/* customer card */}
              <div onClick={() => selectCustomer(c)} style={{ background: 'var(--card)', border: `1px solid ${selected?.id === c.id ? tintFor(c.name).ink : 'var(--line)'}`, borderRadius: selected?.id === c.id ? '18px 18px 0 0' : 18, padding: '14px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={avatarStyle(c)}>{initials(c.name)}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
                    {c.name}
                    {c.favorite && <span style={{ color: 'var(--gold)', display: 'inline-flex' }} aria-label="Favorite"><Icon name="star" size={14} fill /></span>}
                  </div>
                  {c.phone && <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{c.phone}</div>}
                  {c.favorite_items && <div style={{ fontSize: 13, color: 'var(--ink-soft)', fontStyle: 'italic' }}>Loves: {c.favorite_items}</div>}
                  <Allergy text={c.allergies} />
                </div>
                <button onClick={e => { e.stopPropagation(); deleteCustomer(c.id) }} style={{ background: 'transparent', border: 'none', color: 'var(--ink-soft)', cursor: 'pointer', fontSize: 16, padding: '4px 8px', borderRadius: 8 }} aria-label="Delete customer"><Icon name="trash" /></button>
              </div>

              {/* expanded detail */}
              {selected?.id === c.id && (
                <div style={{ background: 'var(--paper)', border: `1px solid ${tintFor(c.name).ink}`, borderTop: 'none', borderRadius: '0 0 18px 18px', padding: '16px 16px 18px' }}>

                  {editing ? (
                    <>
                      {formFields}
                      <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                        <button onClick={saveEdit} style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 11, padding: '10px 16px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Save</button>
                        <button onClick={() => setEditing(false)} style={{ background: 'transparent', border: '1px solid var(--line)', borderRadius: 11, padding: '10px 16px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer', color: 'var(--ink-soft)' }}>Cancel</button>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* action buttons */}
                      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                        <button
                          onClick={() => { setEditing(true); setForm({ name: c.name, phone: c.phone || '', notes: c.notes || '', favorite_items: c.favorite_items || '', allergies: c.allergies || '', instagram: c.instagram || '', facebook: c.facebook || '' }) }}
                          style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 9, padding: '7px 14px', fontFamily: 'inherit', fontWeight: 700, fontSize: 12, cursor: 'pointer', color: 'var(--ink)' }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => toggleFavorite(c)}
                          style={{ background: c.favorite ? '#FEF3C7' : 'var(--card)', border: `1px solid ${c.favorite ? 'var(--gold)' : 'var(--line)'}`, borderRadius: 9, padding: '7px 14px', fontFamily: 'inherit', fontWeight: 700, fontSize: 12, cursor: 'pointer', color: c.favorite ? 'var(--gold)' : 'var(--ink-soft)' }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="star" size={14} fill={!!c.favorite} />{c.favorite ? 'Favorited' : 'Add to favorites'}</span>
                        </button>
                      </div>

                      <Connections customer={c} />

                      {c.notes && (
                        <div style={{ fontSize: 13, color: 'var(--ink-soft)', fontStyle: 'italic', marginBottom: 12, padding: '10px 12px', background: 'var(--card)', borderRadius: 10 }}>{c.notes}</div>
                      )}

                      {lifetimeSpend(c.id) > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, padding: '12px 14px', background: '#EAF3DE', borderRadius: 12 }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: '#27500A' }}>Lifetime spend</span>
                          <span style={{ fontSize: 18, fontFamily: 'var(--font-ui)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: '#27500A' }}>${lifetimeSpend(c.id).toFixed(2)}</span>
                        </div>
                      )}

                      {/* order history */}
                      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Order history</div>
                      {orders.length === 0 ? (
                        <div style={{ fontSize: 14, color: 'var(--ink-soft)' }}>No orders linked yet</div>
                      ) : (
                        orders.map(o => (
                          <div key={o.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 0', borderTop: '1px solid var(--line)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: 14 }}>
                                  {o.items && o.items.length > 0
                                    ? o.items.map(it => `${it.quantity}× ${it.item_name}${it.flavor ? ` (${it.flavor})` : ''}`).join(', ')
                                    : '—'}
                                </div>
                                <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{fmtDate(o.due_date)}</div>
                                {o.notes && <div style={{ fontSize: 13, color: 'var(--ink-soft)', fontStyle: 'italic' }}>{o.notes}</div>}
                              </div>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 50, background: o.paid ? '#EEF4E7' : '#F4E9D8', color: o.paid ? '#46612F' : 'var(--ink-soft)' }}>{payLabel(o)}</span>
                                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 50, background: statusColors[o.status], color: statusText[o.status] }}>{o.status}</span>
                                <button onClick={() => duplicateOrder(o)} title="Duplicate this order" style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 14, color: 'var(--ink-soft)', padding: '2px 4px' }} aria-label="Duplicate order"><Icon name="copy" size={14} /></button>
                              </div>
                            </div>
                            {o.linkedProjectId && (
                              <button
                                onClick={() => onViewProject && onViewProject(o.linkedProjectId)}
                                style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 8, padding: '6px 12px', fontFamily: 'inherit', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                              >
                                <Icon name="camera" size={14} /> See the project photo
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}