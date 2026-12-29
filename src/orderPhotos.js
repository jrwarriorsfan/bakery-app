import { supabase } from './supabase'

// inspiration photos for these order items, grouped by item id
export const fetchItemPhotos = async (items) => {
  const ids = items.map(it => it.id).filter(Boolean)
  const byItem = {}
  if (ids.length === 0) return byItem
  const { data } = await supabase.from('order_item_photos').select('*').in('order_item_id', ids)
  ;(data || []).forEach(p => { (byItem[p.order_item_id] ||= []).push(p) })
  return byItem
}

// for a copied order: newItems are the saved copies, in the same order as oldItems
export const copyItemPhotos = async (oldItems, newItems) => {
  const byItem = await fetchItemPhotos(oldItems)
  const rows = oldItems.flatMap((it, i) => (byItem[it.id] || []).map(p => ({ order_item_id: newItems[i].id, photo_url: p.photo_url })))
  if (rows.length === 0) return
  const { error } = await supabase.from('order_item_photos').insert(rows)
  if (error) alert("The order was copied, but its photos weren't. Please add them again.\n\n" + error.message)
}
