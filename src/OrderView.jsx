import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import Icon from './Icon.jsx'
import Allergy from './Allergy.jsx'
import Connections from './Connections.jsx'
import ItemPhotos from './ItemPhotos.jsx'
import CustomerMessage from './CustomerMessage.jsx'
import CakeSketch from './CakeSketch.jsx'
import { growFrom } from './motion.js'
import { fetchItemPhotos } from './orderPhotos.js'
import { withTime } from './pickup.js'
import { payLabel } from './payment.js'

const fmtLong = (s) => new Date(s + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

// Read-only pop-up with everything about one order, used by Home and Finances. order: a row from forView (orders.js).
// Give it key={order.id} so a different order starts fresh.
export default function OrderView({ order, subcategories, options, onClose, onOpenInOrders }) {
  const [viewPhoto, setViewPhoto] = useState(null)
  const [orderSupplies, setOrderSupplies] = useState([])
  const [cakeBuilds, setCakeBuilds] = useState({})
  const [itemPhotos, setItemPhotos] = useState({})

  useEffect(() => {
    fetchItemPhotos(order.items).then(setItemPhotos)
    supabase.from('order_supplies').select('*').eq('order_id', order.id).then(({ data }) => { if (data) setOrderSupplies(data) })

    const buildIds = order.items.map(it => it.cake_build_id).filter(Boolean)
    if (buildIds.length === 0) return
    Promise.all([
      supabase.from('cake_builds').select('*').in('id', buildIds),
      supabase.from('cake_tiers').select('*').in('build_id', buildIds).order('tier_order'),
    ]).then(([{ data: builds }, { data: tiers }]) => {
      setCakeBuilds(Object.fromEntries((builds ?? []).map(b => [b.id, { ...b, tiers: (tiers ?? []).filter(t => t.build_id === b.id) }])))
    })
  }, [order])

  return (
    <>
      {viewPhoto && (
        <div onClick={() => setViewPhoto(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.85)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'pointer' }}>
          <img src={viewPhoto} alt="inspiration full" style={{ maxWidth: '90%', maxHeight: '90%', borderRadius: 12, objectFit: 'contain' }} />
        </div>
      )}

      <div className="scrim" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div ref={growFrom} onClick={e => e.stopPropagation()} style={{ background: 'var(--card)', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}>
          {order.inspiration_photo_url && (
            <img src={order.inspiration_photo_url} alt="inspiration" style={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: '20px 20px 0 0', cursor: 'pointer' }} onClick={() => setViewPhoto(order.inspiration_photo_url)} />
          )}
          <div style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
              <div style={{ fontFamily: 'var(--font-title)', fontSize: 30, fontWeight: 700 }}>{order.customer || 'Order'}</div>
              <button onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink-soft)' }} aria-label="Close"><Icon name="x" size={20} /></button>
            </div>
            <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginBottom: 4 }}>{order.contact || ''}</div>
            <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 14 }}>{order.due_date && withTime(fmtLong(order.due_date), order.pickup_time)}</div>
            <Allergy text={order.allergies} style={{ marginTop: 0, marginBottom: 14 }} />
            <Connections customer={order.connections} phone={order.contact || order.connections?.phone} />
            <CustomerMessage text={order.customer_message} />

            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Items</div>
              {order.items.map(it => {
                const sub = subcategories.find(s => s.id === it.subcategory_id)
                const opt = options.find(o => o.id === it.option_id)
                const build = it.cake_build_id ? cakeBuilds[it.cake_build_id] : null
                return (
                  <div key={it.id} style={{ display: 'flex', flexDirection: 'column', padding: '8px 0', borderTop: '1px solid var(--line)', fontSize: 14 }}>
                    <span style={{ fontWeight: 600 }}>{it.quantity}× {it.item_name}</span>
                    {(it.flavor || sub || opt) && <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{[it.flavor, sub?.name, opt?.label].filter(Boolean).join(' · ')}</span>}
                    {it.notes && <span style={{ fontSize: 12, color: 'var(--ink-soft)', fontStyle: 'italic', marginTop: 2 }}>{it.notes}</span>}
                    <ItemPhotos photos={itemPhotos[it.id]} onOpen={setViewPhoto} />

                    {build && (
                      <div style={{ marginTop: 8, background: 'var(--paper)', borderRadius: 10, padding: 10 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}><Icon name="cake" size={14} /> Custom cake design</div>
                        <CakeSketch tiers={build.tiers} message={build.message} toppers={build.toppers} style={{ maxWidth: 180, margin: '4px auto 10px' }} />
                        {build.tiers.map(t => (
                          <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                            <div style={{ width: 16, height: 16, borderRadius: 4, background: t.color, flexShrink: 0 }} />
                            <span style={{ fontSize: 13 }}>Tier {t.tier_order}: {t.size || '—'}{t.flavor ? `, ${t.flavor}` : ''}</span>
                          </div>
                        ))}
                        {build.toppers && <div style={{ fontSize: 13, marginTop: 6 }}><strong>Toppers:</strong> {build.toppers}</div>}
                        {build.message && <div style={{ fontSize: 13, marginTop: 2 }}><strong>Message:</strong> "{build.message}"</div>}
                        {build.notes && <div style={{ fontSize: 13, marginTop: 2, fontStyle: 'italic', color: 'var(--ink-soft)' }}>{build.notes}</div>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {order.notes && (
              <div style={{ fontSize: 14, color: 'var(--ink-soft)', fontStyle: 'italic', padding: 12, background: 'var(--paper)', borderRadius: 10, marginBottom: 14 }}>{order.notes}</div>
            )}

            {orderSupplies.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Supplies needed</div>
                {orderSupplies.map(s => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--line)', fontSize: 14 }}>
                    <span>{s.supply_name}</span>
                    {s.quantity && <span style={{ color: 'var(--ink-soft)' }}>{s.quantity}</span>}
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 50, background: order.paid ? '#EEF4E7' : '#F4E9D8', color: order.paid ? '#46612F' : 'var(--ink-soft)' }}>{payLabel(order)}</span>
              <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 50, background: { New: '#FBE6E6', Confirmed: '#E7EEF6', Baking: '#FCF0D9', Done: '#EEF4E7' }[order.status], color: { New: '#8E2433', Confirmed: '#2D4F77', Baking: '#8A5B12', Done: '#46612F' }[order.status] }}>{order.status}</span>
              {order.price && <span style={{ fontSize: 13, color: 'var(--ink-soft)', alignSelf: 'center' }}>${Number(order.price).toFixed(2)}</span>}
            </div>
            {onOpenInOrders && <button type="button" className="fin-save" style={{ marginTop: 16 }} onClick={onOpenInOrders}>Open in Orders</button>}
          </div>
        </div>
      </div>
    </>
  )
}
