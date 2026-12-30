import { supabase } from './supabase'
import { recentStart } from './recent.js'

// Supabase returns at most 1000 rows per request, so read in pages.
// `query` builds a fresh query each time and must sort by something unique, or pages could overlap.
export async function readPages(query) {
  const data = []
  for (let from = 0; ; from += 1000) {
    const page = await query().range(from, from + 999)
    if (page.error) return { data: null, error: page.error }
    data.push(...page.data)
    if (page.data.length < 1000) return { data, count: page.count, error: null } // count: only if the query asks for it
  }
}

// Orders deleted on screen. The real delete waits for Undo, so until then every page must skip them.
export const deletedIds = new Set()
export const notDeleted = (o) => !deletedIds.has(o.id)

// Orders by due date, each with its .items: every unfinished order plus finished ones recently due or paid, or all of them
export async function fetchOrders(all = false) {
  const orders = await readPages(() => {
    const q = supabase.from('orders').select('*').order('due_date').order('id')
    return all ? q : q.or(`status.neq.Done,status.is.null,due_date.gte.${recentStart()},paid_on.gte.${recentStart()}`)
  })
  if (orders.error) return orders

  // ask for items 100 orders at a time to keep the request address short
  const ids = orders.data.map(o => o.id), batches = []
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100))
  const results = await Promise.all(batches.map(b => readPages(() => supabase.from('order_items').select('*').in('order_id', b).order('id'))))
  const failed = results.find(r => r.error)
  if (failed) return failed

  const byOrder = {}
  results.flatMap(r => r.data).forEach(it => (byOrder[it.order_id] ||= []).push(it))
  return { data: orders.data.filter(notDeleted).map(o => ({ ...o, items: byOrder[o.id] || [] })), error: null }
}

// database row -> the shape Home and the order pop-up (OrderView.jsx) use
export const forView = (o, customer) => ({
  id: o.id,
  customer: o.customer_name,
  contact: o.contact,
  customer_id: o.customer_id,
  allergies: customer?.allergies,
  connections: customer,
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
})
