import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import Allergy from './Allergy.jsx'
import { itemWords } from './notebook.js'

const parse = (day) => new Date(day + 'T00:00:00')
const price = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, '')}`

// Unfinished orders laid out like her paper notebook: the date in the margin, then each name with its items to tick off.
// days: [{ date, items: orders }]
export default function Notebook({ days, today, options, allergiesFor, onOpen, onTick, onDone }) {
  const [messages, setMessages] = useState({}) // words to write on a custom cake, by cake id
  const cakeIds = [...new Set(days.flatMap(d => d.items).flatMap(o => o.items).map(it => it.cake_build_id).filter(Boolean))].join()

  useEffect(() => {
    if (!cakeIds) return
    supabase.from('cake_builds').select('id, message').in('id', cakeIds.split(',')).then(({ data }) => {
      if (data) setMessages(Object.fromEntries(data.map(b => [b.id, b.message])))
    })
  }, [cakeIds])

  return (
    <div className="nb">
      {days.map(({ date, items: orders }) => (
        <section className="nb-day" key={date} data-glide={`page ${date}`} aria-label={parse(date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}>
          <div className="nb-date">
            {parse(date).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })}
            <small style={date < today ? { color: 'var(--berry)' } : undefined}>
              {date < today ? 'Past due' : date === today ? 'Today' : parse(date).toLocaleDateString('en-US', { weekday: 'short' })}
            </small>
          </div>
          <div className="nb-orders">
            {orders.map(o => (
              <div className="nb-order" key={o.id} data-glide={`order ${o.id}`}>
                <button type="button" className="nb-top" onClick={() => onOpen(o)}>
                  <span className="nb-name">{o.customer || 'No name'}</span>
                  {o.price != null && o.price !== '' && <span>{price(o.price)}</span>}
                </button>
                <Allergy text={allergiesFor(o)} />
                {o.items.map(it => {
                  const { text, under } = itemWords({ name: it.item_name, size: options.find(x => x.id === it.option_id)?.label, flavor: it.flavor, notes: it.notes, message: messages[it.cake_build_id] })
                  return (
                    <label className={it.done ? 'nb-item done' : 'nb-item'} key={it.id}>
                      <input type="checkbox" checked={!!it.done} onChange={() => onTick(o.id, it)} />
                      <span className="nb-what">
                        <span className={it.done ? 'strike on' : 'strike'}>{text}</span>
                        {under && <small>{under}</small>}
                      </span>
                      {it.quantity > 1 && <span>{it.quantity}</span>}
                    </label>
                  )
                })}
                {o.notes && <div className="nb-note">{o.notes}</div>}
                {o.items.every(it => it.done) && <button type="button" className="btn-primary nb-finish" onClick={() => onDone(o)}>{o.paid ? 'Mark order done' : 'Paid'}</button>}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
