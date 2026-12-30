import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { kept, useKeep } from './kept.js'
import { readPages, forView, notDeleted } from './orders.js'
import OrderView from './OrderView.jsx'
import { amountPaid, received, madeOn, owed, incomeByMonth, incomeCsv } from './payment.js'
import { saveFile } from './backup.js'
import Icon from './Icon.jsx'
import IconFinances from './assets/icons/IconFinances.jsx'

const money = n => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.00$/, '')}`
const day = s => new Date(s + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const count = n => `${n} ${n === 1 ? 'order' : 'orders'}`

export default function Finances({ onViewOrder }) {
  const [all, setAll] = useState(kept.financeOrders ?? null) // every order, or null until loaded
  const [failed, setFailed] = useState(false)
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [viewing, setViewing] = useState(null) // the open pop-up: { order, subcategories, options }
  useKeep({ financeOrders: all })

  useEffect(() => {
    readPages(() => supabase.from('orders').select('id, customer_name, due_date, status, paid, paid_on, price, amount_paid').order('id'))
      .then(({ data, error }) => { if (error) setFailed(true); else setAll(data) })
  }, [])

  // the list holds only money details, so read the rest of the order when it's tapped
  const openOrder = async (id) => {
    const [order, items, subs, opts] = await Promise.all([
      supabase.from('orders').select('*').eq('id', id).single(),
      supabase.from('order_items').select('*').eq('order_id', id).order('id'),
      supabase.from('subcategories').select('*'),
      supabase.from('subcategory_options').select('*'),
    ])
    const customer = order.data?.customer_id ? await supabase.from('customers').select('*').eq('id', order.data.customer_id).maybeSingle() : {}
    const error = order.error || items.error || customer.error // the customer holds allergies, so never open without them
    if (error) { alert("Couldn't open the order: " + error.message); return }
    setViewing({ order: forView({ ...order.data, items: items.data }, customer.data), subcategories: subs.data ?? [], options: opts.data ?? [] })
  }

  const orders = (all ?? []).filter(notDeleted)
  const byDue = (a, b) => (a.due_date || '').localeCompare(b.due_date || '')
  const owing = orders.filter(o => owed(o) > 0).sort(byDue)
  const noPrice = orders.filter(o => !o.paid && o.price == null).sort(byDue)
  const years = orders.map(o => Number(madeOn(o)?.slice(0, 4))).filter(Boolean)
  const months = incomeByMonth(orders, year)
  const paidCount = months.reduce((n, m) => n + m.orders.length, 0)

  const row = (o, under, amount) => (
    <button type="button" className="fin-row" key={o.id} onClick={() => openOrder(o.id)}>
      <span>{o.customer_name || 'No name'}<small>{under}</small></span>
      <b>{amount}</b>
    </button>
  )
  const due = o => (o.due_date ? `${o.status === 'Done' ? 'Finished, due' : 'Due'} ${day(o.due_date)}` : 'No due date')

  return (
    <div style={{ fontFamily: 'var(--font-ui)', padding: '22px 16px 60px', maxWidth: 760, margin: '0 auto', color: 'var(--ink)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <IconFinances className="draw" style={{ width: 60, height: 60, margin: -12, flexShrink: 0 }} />
        <h1 style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 38, margin: 0, lineHeight: 0.9 }}>Finances</h1>
      </div>

      {viewing && <OrderView key={viewing.order.id} {...viewing} onClose={() => setViewing(null)} onOpenInOrders={() => onViewOrder(viewing.order.id)} />}

      {failed && <p role="alert" className="fin-quiet" style={{ color: 'var(--berry)' }}>Couldn’t load your orders{all ? ', so these numbers may be out of date' : ''}. Check your connection and reopen the app.</p>}
      {!all ? !failed && <p className="fin-quiet">Loading…</p> : (
        <>
          <div className="fin-head">
            <h2>Still owed to you</h2>
            {owing.length > 0 && <span>{money(owing.reduce((sum, o) => sum + owed(o), 0))}</span>}
          </div>
          {owing.length > 0
            ? <div className="fin-card">{owing.map(o => row(o, `${due(o)} · ${amountPaid(o) > 0 ? `paid ${money(amountPaid(o))} of ${money(Number(o.price))}` : 'nothing paid yet'}`, money(owed(o))))}</div>
            : <p className="fin-quiet">Nobody owes you right now</p>}
          {noPrice.length > 0 && (
            <details className="fin-card">
              <summary className="fin-row"><span>{count(noPrice.length)} without a price<small>Not counted above</small></span><Icon name="chevron" /></summary>
              {noPrice.map(o => row(o, due(o), 'No price'))}
            </details>
          )}

          <div className="fin-head" style={{ marginTop: 28 }}><h2>What you made</h2></div>
          <div className="fin-year">
            <button type="button" aria-label="Previous year" disabled={year <= Math.min(thisYear, ...years)} onClick={() => setYear(year - 1)}><Icon name="chevron" size={18} /></button>
            <span aria-live="polite">{year}</span>
            <button type="button" aria-label="Next year" disabled={year >= Math.max(thisYear, ...years)} onClick={() => setYear(year + 1)}><Icon name="chevron" size={18} /></button>
          </div>
          {months.length === 0 ? <p className="fin-quiet">No paid orders in {year}</p> : (
            <>
              <div className="fin-card">
                <div className="fin-row fin-total">
                  <span>{year === thisYear ? `${year} so far` : `${year} total`}<small>{count(paidCount)} paid</small></span>
                  <b>{money(months.reduce((sum, m) => sum + m.total, 0))}</b>
                </div>
                {months.map(m => (
                  <details key={m.month}>
                    <summary className="fin-row">
                      <span>{new Date(m.month + '-01T00:00:00').toLocaleDateString('en-US', { month: 'long' })}<small>{count(m.orders.length)}</small></span>
                      <b>{money(m.total)}</b><Icon name="chevron" />
                    </summary>
                    <div className="fin-orders">{m.orders.map(o => row(o, o.paid_on ? `Paid ${day(o.paid_on)}` : due(o), received(o) ? money(received(o)) : 'No price'))}</div>
                  </details>
                ))}
              </div>
              <button type="button" className="fin-save" onClick={() => saveFile(`baking-income-${year}.csv`, '\ufeff' + incomeCsv(orders, year), 'text/csv')}>Download {year} for taxes</button>
              <p className="fin-quiet">Orders count on the day you mark them paid. This is money in, before ingredients and other costs.</p>
            </>
          )}
        </>
      )}
    </div>
  )
}
