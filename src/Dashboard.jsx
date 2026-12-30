import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { kept, useKeep } from './kept.js'
import { fetchOrders, notDeleted } from './orders.js'
import SectionDivider from './SectionDivider.jsx'
import IconRecipes from './assets/icons/IconRecipes.jsx'
import IconCakeBuilder from './assets/icons/IconCakeBuilder.jsx'
import IconCustomers from './assets/icons/IconCustomers.jsx'
import IconProjects from './assets/icons/IconProjects.jsx'
import IconNotes from './assets/icons/IconNotes.jsx'
import Icon from './Icon.jsx'
import Allergy from './Allergy.jsx'
import Connections from './Connections.jsx'
import ItemPhotos from './ItemPhotos.jsx'
import { growFrom } from './motion.js'
import { fetchItemPhotos } from './orderPhotos.js'
import CustomerMessage from './CustomerMessage.jsx'
import { withTime } from './pickup.js'
import CakeSketch from './CakeSketch.jsx'
import PhotoAlbum from './PhotoAlbum.jsx'
import { payLabel, received, madeOn } from './payment.js'

const pad = (n) => String(n).padStart(2, "0")
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const todayStr = () => toKey(new Date())
const tomorrow = () => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return toKey(d)
}
const weekEnd = () => {
  const d = new Date()
  d.setDate(d.getDate() + 7)
  return toKey(d)
}
const fmtDate = (s) => new Date(s + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const fmtLong = (s) => new Date(s + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

const SHORTCUTS = [
  { key: 'recipes', label: 'Recipes', icon: IconRecipes },
  { key: 'cakebuilder', label: 'Cake Builder', icon: IconCakeBuilder },
  { key: 'customers', label: 'Customers', icon: IconCustomers },
  { key: 'projects', label: 'Projects', icon: IconProjects },
  { key: 'notes', label: 'Notes', icon: IconNotes },
]

// Counts up from 0 to value over 600ms when the dashboard opens; instant with reduced motion
function CountUp({ value, format = n => Math.round(n) }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600
    let raf, start
    const step = (t) => {
      start ??= t
      const p = dur ? Math.min((t - start) / dur, 1) : 1
      setShown(value * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return format(shown)
}

export default function Dashboard({ onNavigate, onViewProject }) {
  const [orders, setOrders] = useState(() => (kept.homeOrders ?? []).filter(notDeleted))
  const [orderRows, setOrderRows] = useState(kept.orderRows) // kept so the Orders page can open with them
  const [settings, setSettings] = useState(kept.homeSettings ?? { bakerName: '', dailyCapacity: 3 })
  const [loading, setLoading] = useState(orders.length === 0)

  const [subcategories, setSubcategories] = useState(kept.subcategories ?? [])
  const [subcategoryOptions, setSubcategoryOptions] = useState(kept.subcategoryOptions ?? [])

  const [pinnedNotes, setPinnedNotes] = useState(kept.homePinnedNotes ?? [])
  const [albumPhotos, setAlbumPhotos] = useState(kept.homeAlbumPhotos ?? [])

  const [viewOrder, setViewOrder] = useState(null)
  const [viewPhoto, setViewPhoto] = useState(null)
  const [orderSupplies, setOrderSupplies] = useState([])
  const [cakeBuilds, setCakeBuilds] = useState({})
  const [itemPhotos, setItemPhotos] = useState({})
  const [nextUpCake, setNextUpCake] = useState(kept.homeNextUpCake ?? null)

  useKeep({ orderRows, homeOrders: orders, homeSettings: settings, subcategories, subcategoryOptions, homePinnedNotes: pinnedNotes, homeAlbumPhotos: albumPhotos, homeNextUpCake: nextUpCake })

  useEffect(() => {
    (async () => {
      const { data: { session: { user } } } = await supabase.auth.getSession() // saved on the device, no request

      const [ordersRes, settingsRes, subRes, optRes, notesRes, projectsRes, customersRes] = await Promise.all([
        fetchOrders(),
        supabase.from('settings').select('*').eq('user_id', user.id).single(),
        supabase.from('subcategories').select('*'),
        supabase.from('subcategory_options').select('*'),
        supabase.from('notes').select('*').eq('pinned', true).order('created_at', { ascending: false }),
        supabase.from('projects').select('id, item_name, photo_url').not('photo_url', 'is', null).order('created_at', { ascending: false }).limit(12),
        supabase.from('customers').select('*'),
      ])
      if (customersRes.error) alert("Couldn't load allergy info, so warnings won't show. Please refresh.\n\n" + customersRes.error.message)

      if (ordersRes.data) {
        const mapped = ordersRes.data.map(o => ({
          id: o.id,
          customer: o.customer_name,
          contact: o.contact,
          customer_id: o.customer_id,
          allergies: customersRes.data?.find(c => c.id === o.customer_id)?.allergies,
          connections: customersRes.data?.find(c => c.id === o.customer_id),
          due_date: o.due_date,
          pickup_time: o.pickup_time,
          customer_message: o.customer_message,
          notes: o.notes,
          status: o.status,
          paid: o.paid,
          paidOn: o.paid_on,
          price: o.price,
          amountPaid: o.amount_paid,
          inspiration_photo_url: o.inspiration_photo_url,
          items: o.items,
        }))
        setOrders(mapped)
        setOrderRows(ordersRes.data)
      }
      if (settingsRes.data) setSettings({ bakerName: settingsRes.data.baker_name || '', dailyCapacity: settingsRes.data.daily_capacity || 3 })
      if (subRes.data) setSubcategories(subRes.data)
      if (optRes.data) setSubcategoryOptions(optRes.data)
      if (notesRes.data) setPinnedNotes(notesRes.data)
      if (projectsRes.data) setAlbumPhotos(projectsRes.data)

      setLoading(false)
    })()
  }, [])

  const loadOrderSupplies = async (orderId) => {
    const { data } = await supabase.from('order_supplies').select('*').eq('order_id', orderId)
    if (data) setOrderSupplies(data)
  }

  const loadCakeBuilds = async (order) => {
    const buildIds = order.items.map(it => it.cake_build_id).filter(Boolean)
    if (buildIds.length === 0) { setCakeBuilds({}); return }
    const [{ data: builds }, { data: tiers }] = await Promise.all([
      supabase.from('cake_builds').select('*').in('id', buildIds),
      supabase.from('cake_tiers').select('*').in('build_id', buildIds).order('tier_order'),
    ])
    const map = {}
    buildIds.forEach(id => {
      const build = builds?.find(b => b.id === id)
      const buildTiers = tiers?.filter(t => t.build_id === id) || []
      if (build) map[id] = { ...build, tiers: buildTiers }
    })
    setCakeBuilds(map)
  }

  const openOrder = (o) => {
    setViewOrder(o)
    setItemPhotos({})
    fetchItemPhotos(o.items).then(setItemPhotos)
    loadOrderSupplies(o.id)
    loadCakeBuilds(o)
  }

  const today = todayStr()
  const tom = tomorrow()
  const week = weekEnd()
  const thisMonth = today.slice(0, 7)

  const active = orders.filter(o => o.status !== 'Done')
  const todayOrders = active.filter(o => o.due_date === today)
  const tomorrowOrders = active.filter(o => o.due_date === tom)
  const weekOrders = active.filter(o => o.due_date > today && o.due_date <= week)
  const unpaid = active.filter(o => !o.paid)
  const overdue = active.filter(o => o.due_date < today)

  const monthlyRevenue = orders
    .filter(o => madeOn(o)?.startsWith(thisMonth))
    .reduce((sum, o) => sum + received(o), 0)

  // unique customers with unpaid orders
  const unpaidCustomers = Array.from(
    new Map(
      unpaid
        .filter(o => o.customer)
        .map(o => [o.customer_id || o.customer, { name: o.customer, count: unpaid.filter(u => (u.customer_id || u.customer) === (o.customer_id || o.customer)).length }])
    ).values()
  )

  const itemSummary = (order) =>
    order.items.map(it => `${it.quantity}× ${it.item_name}${it.flavor ? ` (${it.flavor})` : ''}`).join(', ')

  const statCard = (label, value, color) => (
    <button type="button" onClick={() => onNavigate('orders')} style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '12px 16px', cursor: 'pointer', flex: 1, textAlign: 'left', fontFamily: 'inherit' }}>
      <div style={{ fontSize: 24, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: color || 'var(--ink)' }}><CountUp value={value} /></div>
      <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{label}</div>
    </button>
  )

  // the soonest unfinished order (past due first, since orders come sorted by due date)
  const nextUp = active[0]
  const nextUpBuildId = nextUp?.items.find(it => it.cake_build_id)?.cake_build_id

  // fetch the cake design for the next-up order so its sketch can sit on the card
  useEffect(() => {
    if (!nextUpBuildId) return
    Promise.all([
      supabase.from('cake_builds').select('message, toppers').eq('id', nextUpBuildId).single(),
      supabase.from('cake_tiers').select('*').eq('build_id', nextUpBuildId).order('tier_order'),
    ]).then(([b, t]) => setNextUpCake(t.data?.length ? { id: nextUpBuildId, ...b.data, tiers: t.data } : null))
  }, [nextUpBuildId])
  const cake = nextUpCake?.id === nextUpBuildId ? nextUpCake : null
  const relDay = (d) => d < today ? 'Past due' : d === today ? 'Today' : d === tom ? 'Tomorrow' : fmtDate(d)

  const orderRow = (o) => (
    <div key={o.id} data-grow onClick={() => openOrder(o)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 0', borderTop: '1px solid var(--line)', cursor: 'pointer' }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{itemSummary(o) || '—'}</div>
        <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{o.customer} · {withTime(fmtDate(o.due_date), o.pickup_time)}</div>
        <Allergy text={o.allergies} />
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 50, background: o.paid ? '#EEF4E7' : '#F4E9D8', color: o.paid ? '#46612F' : 'var(--ink-soft)' }}>{payLabel(o)}</span>
        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 50, background: { New: '#FBE6E6', Confirmed: '#E7EEF6', Baking: '#FCF0D9', Done: '#EEF4E7' }[o.status], color: { New: '#8E2433', Confirmed: '#2D4F77', Baking: '#8A5B12', Done: '#46612F' }[o.status] }}>{o.status}</span>
      </div>
    </div>
  )

  const sectionCard = (label, color, list) => list.length > 0 && (
    <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '14px 16px', marginBottom: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 500, color, marginBottom: 4 }}>{label}</div>
      {list.map(orderRow)}
    </div>
  )

  if (loading) return <div style={{ padding: 40, fontFamily: 'var(--font-ui)', color: 'var(--ink-soft)' }}>Loading…</div>

  return (
    <div style={{ fontFamily: 'var(--font-ui)', padding: '22px 16px 60px', maxWidth: 760, margin: '0 auto' }}>
      <div style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 44, color: 'var(--ink)', lineHeight: 0.9, marginBottom: 4 }}>
        {settings.bakerName || 'The Bake Book'}
      </div>
      <div style={{ fontFamily: 'var(--font-hand)', fontSize: 16, color: 'var(--ink-soft)', marginBottom: 22 }}>
        {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      </div>

      {/* stat cards */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {statCard('Due today', todayOrders.length, todayOrders.length > 0 ? 'var(--accent)' : null)}
        {statCard('This week', active.filter(o => o.due_date <= week).length)}
        {statCard('Unpaid', unpaid.length, unpaid.length > 0 ? 'var(--gold)' : null)}
      </div>

      {/* next up: the one order to think about first */}
      {nextUp && (
        <button type="button" onClick={() => openOrder(nextUp)} style={{ width: '100%', textAlign: 'left', fontFamily: 'inherit', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '16px 20px', marginBottom: 16, cursor: 'pointer', color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: nextUp.due_date < today ? 'var(--berry)' : 'var(--ink-soft)' }}>Next up · {withTime(relDay(nextUp.due_date), nextUp.pickup_time)}</div>
            <div style={{ fontSize: 20, lineHeight: 1.3, margin: '4px 0' }}>{itemSummary(nextUp) || 'Order'}</div>
            <div style={{ fontSize: 14, color: 'var(--ink-soft)' }}>
              for {nextUp.customer || 'a customer'} · {nextUp.status}{nextUp.price ? ` · $${Number(nextUp.price).toFixed(2)}` : ''}
            </div>
            <Allergy text={nextUp.allergies} />
          </div>
          {cake && <CakeSketch tiers={cake.tiers} message={cake.message} toppers={cake.toppers} style={{ width: 96, flexShrink: 0 }} />}
        </button>
      )}

      {/* order sections (next up is already shown above) */}
      {sectionCard('Past due', 'var(--berry)', overdue.filter(o => o !== nextUp))}
      {sectionCard('Due today', 'var(--accent)', todayOrders.filter(o => o !== nextUp))}
      {sectionCard('Due tomorrow', 'var(--ink-soft)', tomorrowOrders.filter(o => o !== nextUp))}
      {sectionCard('Later this week', 'var(--ink-soft)', weekOrders.filter(o => o !== nextUp && o.due_date !== tom))}

      {active.length === 0 && (
        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '32px 20px', textAlign: 'center', color: 'var(--ink-soft)', marginBottom: 16 }}>
          <div style={{ fontFamily: 'var(--font-hand)', fontSize: 22, color: 'var(--ink)', marginBottom: 4 }}>Nothing on the calendar</div>
          <div style={{ marginBottom: 16 }}>A quiet oven. Add the next order when it comes in</div>
          <button type="button" className="btn-primary" onClick={() => onNavigate('orders')}>+ New order</button>
        </div>
      )}

      <SectionDivider />

      {/* shortcuts row */}
      <div style={{ marginTop: 28, marginBottom: 22 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 10 }}>Jump to</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          {SHORTCUTS.map(s => (
            <button key={s.key} type="button" onClick={() => onNavigate(s.key)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
              <span style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, width: '100%', aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
                <s.icon className="draw" style={{ width: '100%', height: '100%', color: 'var(--ink)' }} />
              </span>
              <span style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink)', textAlign: 'center' }}>{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* widgets */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* revenue */}
        <button type="button" onClick={() => onNavigate('finances')} style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '12px 20px', cursor: 'pointer', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', fontFamily: 'inherit', color: 'var(--ink)' }}>
          <span style={{ fontSize: 14, color: 'var(--ink-soft)' }}>Paid this month</span>
          <span style={{ fontSize: 20, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>$<CountUp value={monthlyRevenue} format={n => n.toFixed(2)} /></span>
        </button>

        {/* pinned notes */}
        {pinnedNotes.length > 0 && (
          <div onClick={() => onNavigate('notes')} style={{ background: '#FEF3C7', border: '1px solid var(--gold)', borderRadius: 16, padding: '16px 18px', cursor: 'pointer' }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--gold)', marginBottom: 8 }}>Pinned notes</div>
            {pinnedNotes.slice(0, 3).map(n => (
              <div key={n.id} style={{ fontSize: 14, color: 'var(--ink)', padding: '6px 0', borderTop: '1px solid rgba(217,152,46,0.25)' }}>{n.content}</div>
            ))}
          </div>
        )}

        {/* customers with unpaid orders */}
        {unpaidCustomers.length > 0 && (
          <div onClick={() => onNavigate('customers')} style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '16px 18px', cursor: 'pointer' }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Customers with unpaid orders</div>
            {unpaidCustomers.slice(0, 5).map((c, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '6px 0', borderTop: '1px solid var(--line)' }}>
                <span>{c.name}</span>
                <span style={{ color: 'var(--ink-soft)' }}>{c.count} order{c.count > 1 ? 's' : ''}</span>
              </div>
            ))}
          </div>
        )}

        {/* photo album */}
        {albumPhotos.length > 0 && (
          <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 16, padding: '14px 0 18px', overflow: 'clip' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '0 18px' }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Photo album</span>
              <button type="button" onClick={() => onNavigate('projects')} style={{ background: 'none', border: 'none', padding: '6px 0', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: 'var(--accent)', cursor: 'pointer' }}>See all</button>
            </div>
            <PhotoAlbum photos={albumPhotos} onOpen={onViewProject} />
          </div>
        )}
      </div>

      {/* full screen photo viewer */}
      {viewPhoto && (
        <div onClick={() => setViewPhoto(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.85)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'pointer' }}>
          <img src={viewPhoto} alt="inspiration full" style={{ maxWidth: '90%', maxHeight: '90%', borderRadius: 12, objectFit: 'contain' }} />
        </div>
      )}

      {/* order detail modal */}
      {viewOrder && (
        <div className="scrim" onClick={() => setViewOrder(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div ref={growFrom} onClick={e => e.stopPropagation()} style={{ background: 'var(--card)', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}>
            {viewOrder.inspiration_photo_url && (
              <img src={viewOrder.inspiration_photo_url} alt="inspiration" style={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: '20px 20px 0 0', cursor: 'pointer' }} onClick={() => setViewPhoto(viewOrder.inspiration_photo_url)} />
            )}
            <div style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div style={{ fontFamily: 'var(--font-title)', fontSize: 30, fontWeight: 700 }}>{viewOrder.customer || 'Order'}</div>
                <button onClick={() => setViewOrder(null)} style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink-soft)' }} aria-label="Close"><Icon name="x" size={20} /></button>
              </div>
              <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginBottom: 4 }}>{viewOrder.contact || ''}</div>
              <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 14 }}>{withTime(fmtLong(viewOrder.due_date), viewOrder.pickup_time)}</div>
              <Allergy text={viewOrder.allergies} style={{ marginTop: 0, marginBottom: 14 }} />
              <Connections customer={viewOrder.connections} phone={viewOrder.contact || viewOrder.connections?.phone} />
              <CustomerMessage text={viewOrder.customer_message} />

              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Items</div>
                {viewOrder.items.map(it => {
                  const sub = subcategories.find(s => s.id === it.subcategory_id)
                  const opt = subcategoryOptions.find(o => o.id === it.option_id)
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

              {viewOrder.notes && (
                <div style={{ fontSize: 14, color: 'var(--ink-soft)', fontStyle: 'italic', padding: 12, background: 'var(--paper)', borderRadius: 10, marginBottom: 14 }}>{viewOrder.notes}</div>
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
                <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 50, background: viewOrder.paid ? '#EEF4E7' : '#F4E9D8', color: viewOrder.paid ? '#46612F' : 'var(--ink-soft)' }}>{payLabel(viewOrder)}</span>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 50, background: { New: '#FBE6E6', Confirmed: '#E7EEF6', Baking: '#FCF0D9', Done: '#EEF4E7' }[viewOrder.status], color: { New: '#8E2433', Confirmed: '#2D4F77', Baking: '#8A5B12', Done: '#46612F' }[viewOrder.status] }}>{viewOrder.status}</span>
                {viewOrder.price && <span style={{ fontSize: 13, color: 'var(--ink-soft)', alignSelf: 'center' }}>${Number(viewOrder.price).toFixed(2)}</span>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}