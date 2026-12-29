import { useState } from 'react'
import { supabase } from './supabase'
import { BLANK_CUSTOMER, customerRow } from './customer.js'

const COLORS = [
  '#C8643C', '#B5394F', '#6F8C57', '#4A7FA5', '#8B5E9E',
  '#D9982E', '#3D8C7A', '#C45B8A', '#5B7EC4', '#A06040'
]

// still saved on new customers; the avatar uses tintFor(name) in Customers.jsx
const getColor = () => COLORS[Math.floor(Math.random() * COLORS.length)]

// every box on a customer's profile
export function CustomerFields({ form, setForm }) {
  return (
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
}

// the whole new customer form, used on the Customers page and inside a new order
export function NewCustomer({ onSaved, onCancel }) {
  const [form, setForm] = useState(BLANK_CUSTOMER)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const row = customerRow(form)
    if (!row) return
    setSaving(true)
    const { data, error } = await supabase.from('customers').insert({ ...row, color: getColor() }).select().single()
    setSaving(false)
    if (error) alert("Couldn't save the customer: " + error.message)
    else onSaved(data)
  }

  return (
    <>
      <CustomerFields form={form} setForm={setForm} />
      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button type="button" onClick={save} disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save customer'}</button>
        {onCancel && <button type="button" onClick={onCancel} className="ss-btn ss-btn-ghost">Cancel</button>}
      </div>
    </>
  )
}
