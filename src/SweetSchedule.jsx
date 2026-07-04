import React, { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from './supabase'
import jsPDF from 'jspdf'
import CakeBuilder from './CakeBuilder.jsx'
import IconOrders from './assets/icons/IconOrders.jsx'

// ---- helpers -------------------------------------------------------------
const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (s) => {
  const [y, m, dd] = s.split("-").map(Number);
  return new Date(y, m - 1, dd);
};
const todayStr = () => toKey(new Date());
const fmtLong = (s) =>
  parseKey(s).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
const fmtShort = (s) =>
  parseKey(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

const STATUSES = ["New", "Confirmed", "Baking", "Done"];
const DEFAULT_SETTINGS = { dailyCapacity: 3, bakerName: "" };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const blankItemRow = () => ({ 
  uid: uid(), 
  recipe_id: null, 
  item_name: "", 
  quantity: 1, 
  subcategory_id: null, 
  option_id: null, 
  cake_build_id: null, 
  cake_build_summary: null, 
  notes: "",
  photos: [] // staged photos: { preview, file } for new, { preview, id } for existing
})

// ---- component -----------------------------------------------------------
export default function SweetSchedule({ pendingOrderView, onOrderViewed }) {
  const [orders, setOrders] = useState([]); // each order has .items: []
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [viewOrder, setViewOrder] = useState(null);
  const [viewPhoto, setViewPhoto] = useState(null);
  const [orderSupplies, setOrderSupplies] = useState([]);
  const [subcategories, setSubcategories] = useState([])
  const [subcategoryOptions, setSubcategoryOptions] = useState([])
  const [cakeBuilderFor, setCakeBuilderFor] = useState(null)
  const [cakeBuilds, setCakeBuilds] = useState({})
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [viewOrderItemPhotos, setViewOrderItemPhotos] = useState({})
  const [showPortfolioPrompt, setShowPortfolioPrompt] = useState(false)
  const [portfolioOrder, setPortfolioOrder] = useState(null)
  const [portfolioPhoto, setPortfolioPhoto] = useState(null)
  const [portfolioPhotoPreview, setPortfolioPhotoPreview] = useState(null)
  const [portfolioProjectName, setPortfolioProjectName] = useState('')
  const [viewOrderProject, setViewOrderProject] = useState(null)
  const [showProjectPicker, setShowProjectPicker] = useState(false)
  const [allProjects, setAllProjects] = useState([])
  const [projectSearchTerm, setProjectSearchTerm] = useState('')
  const [showCalendar, setShowCalendar] = useState(false)
  const [calendarMonth, setCalendarMonth] = useState(new Date())
  const [calendarSelectedDay, setCalendarSelectedDay] = useState(null)

  const [inspoFile, setInspoFile] = useState(null);
  const [inspoPreview, setInspoPreview] = useState(null);
  const inspoRef = useRef();

  const [supplyRows, setSupplyRows] = useState([{ supply_name: '', quantity: '' }]);

  const blankForm = () => ({
    customer: "",
    contact: "",
    customer_id: null,
    dueDate: todayStr(),
    notes: "",
    status: "New",
    paid: false,
    price: "",
    inspiration_photo_url: null,
  });
  const [form, setForm] = useState(blankForm());
  const [itemRows, setItemRows] = useState([blankItemRow()]);

  // ---- load orders + their items ----
  const loadOrders = async () => {
    try {
      const { data: ordersData, error } = await supabase
        .from('orders')
        .select('*')
        .order('due_date', { ascending: true })
      if (error) throw error

      const { data: itemsData, error: itemsErr } = await supabase
        .from('order_items')
        .select('*')
      if (itemsErr) throw itemsErr

      const mapped = ordersData.map(o => ({
        id: o.id,
        customer: o.customer_name,
        contact: o.contact,
        customer_id: o.customer_id,
        dueDate: o.due_date,
        notes: o.notes,
        status: o.status,
        paid: o.paid,
        price: o.price,
        inspiration_photo_url: o.inspiration_photo_url,
        createdAt: new Date(o.created_at).getTime(),
        items: itemsData.filter(it => it.order_id === o.id),
      }))
      setOrders(mapped)
    } catch (e) {
      console.error('load error', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadOrders() }, [])

  useEffect(() => {
    supabase.from('customers').select('*').order('name').then(({ data }) => {
      if (data) setCustomers(data)
    })
  }, [])

  useEffect(() => {
    supabase.from('recipes').select('*').order('name').then(({ data }) => {
      if (data) setRecipes(data)
    })
  }, [])

  useEffect(() => {
  supabase.from('subcategories').select('*').then(({ data }) => {
    if (data) setSubcategories(data)
  })
  supabase.from('subcategory_options').select('*').then(({ data }) => {
    if (data) setSubcategoryOptions(data)
  })
}, [])

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase.from('settings').select('*').eq('user_id', user.id).single()
      if (data) setSettings({ bakerName: data.baker_name || '', dailyCapacity: data.daily_capacity || 3 })
    })()
  }, [])

  useEffect(() => {
    if (pendingOrderView && orders.length > 0) {
      const order = orders.find(o => o.id === pendingOrderView)
      if (order) {
        setViewOrder(order)
        loadOrderSupplies(order.id)
        loadCakeBuilds(order)
        onOrderViewed()
      }
    }
  }, [pendingOrderView, orders])

  // ---- capacity helpers (count orders, not items) ----
  const activeCountForDate = (date, excludeId = null) =>
    orders.filter((o) => o.dueDate === date && o.status !== "Done" && o.id !== excludeId).length;

  const capInfo = (count) => {
    const cap = Math.max(1, settings.dailyCapacity);
    if (count >= cap) return { level: "full", label: `${count}/${cap} — full` };
    if (count >= cap - 1) return { level: "filling", label: `${count}/${cap} — almost full` };
    return { level: "open", label: `${count}/${cap} — open` };
  };

  const formCount = activeCountForDate(form.dueDate, editingId);
  const formCap = capInfo(formCount);

  // ---- item row helpers ----
  const addItemRow = () => setItemRows(prev => [...prev, blankItemRow()])
  const removeItemRow = (uidToRemove) => setItemRows(prev => prev.filter(r => r.uid !== uidToRemove))
  const updateItemRow = (uidToUpdate, patch) =>
    setItemRows(prev => prev.map(r => r.uid === uidToUpdate ? { ...r, ...patch } : r))

  // ---- supply row helpers ----
  const addSupplyRow = () => setSupplyRows(prev => [...prev, { supply_name: '', quantity: '' }])
  const updateSupplyRow = (index, field, value) =>
    setSupplyRows(prev => prev.map((row, i) => i === index ? { ...row, [field]: value } : row))
  const removeSupplyRow = (index) => setSupplyRows(prev => prev.filter((_, i) => i !== index))

  const loadOrderSupplies = async (orderId) => {
    const { data } = await supabase.from('order_supplies').select('*').eq('order_id', orderId)
    if (data) setOrderSupplies(data)
  }

  const loadAllProjects = async () => {
    const { data } = await supabase.from('projects').select('*').order('project_date', { ascending: false })
    setAllProjects(data || [])
  }

  const linkProjectToOrder = async (projectId) => {
    await supabase.from('projects').update({ order_id: viewOrder.id }).eq('id', projectId)
    const linked = allProjects.find(p => p.id === projectId)
    setViewOrderProject(linked)
    setShowProjectPicker(false)
    setToast('Project linked!')
    setTimeout(() => setToast(''), 2000)
  }

  const unlinkProject = async () => {
    await supabase.from('projects').update({ order_id: null }).eq('id', viewOrderProject.id)
    setViewOrderProject(null)
    setToast('Project unlinked')
    setTimeout(() => setToast(''), 2000)
  }

  const loadCakeBuilds = async (order) => {
    const buildIds = order.items.map(it => it.cake_build_id).filter(Boolean)
    if (buildIds.length === 0) { setCakeBuilds({}); return }

    const { data: builds } = await supabase.from('cake_builds').select('*').in('id', buildIds)
    const { data: tiers } = await supabase.from('cake_tiers').select('*').in('build_id', buildIds).order('tier_order')

    const map = {}
    buildIds.forEach(id => {
      const build = builds?.find(b => b.id === id)
      const buildTiers = tiers?.filter(t => t.build_id === id) || []
      if (build) map[id] = { ...build, tiers: buildTiers }
    })
    setCakeBuilds(map)
  }

  const handleInspoChange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setInspoFile(file)
    setInspoPreview(URL.createObjectURL(file))
  }

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const markSelectedDone = async () => {
    if (selectedIds.length === 0) return
    const { error } = await supabase.from('orders').update({ status: 'Done' }).in('id', selectedIds)
    if (!error) {
      setOrders(prev => prev.map(o => selectedIds.includes(o.id) ? { ...o, status: 'Done' } : o))
      // prompt for the first completed order
      const firstOrder = orders.find(o => selectedIds.includes(o.id))
      if (firstOrder) {
        setPortfolioOrder(firstOrder)
        setPortfolioProjectName(firstOrder.customer || '')
        setShowPortfolioPrompt(true)
      }
      setSelectedIds([])
      setSelectMode(false)
      setToast(`${selectedIds.length} order${selectedIds.length > 1 ? 's' : ''} marked done!`)
      setTimeout(() => setToast(''), 2500)
    }
  }

  const savePortfolioProject = async () => {
    if (!portfolioOrder) return
    let photo_url = null

    if (portfolioPhoto) {
      const ext = portfolioPhoto.name.split('.').pop()
      const fileName = `project-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
      const { error: uploadError } = await supabase.storage
        .from('project-photos')
        .upload(fileName, portfolioPhoto)
      if (!uploadError) {
        const { data } = supabase.storage.from('project-photos').getPublicUrl(fileName)
        photo_url = data.publicUrl
      }
    }

    const loadAllProjects = async () => {
      const { data } = await supabase.from('projects').select('*').order('project_date', { ascending: false })
      setAllProjects(data || [])
    }

    const linkProjectToOrder = async (projectId) => {
      await supabase.from('projects').update({ order_id: viewOrder.id }).eq('id', projectId)
      const linked = allProjects.find(p => p.id === projectId)
      setViewOrderProject(linked)
      setShowProjectPicker(false)
      setToast('Project linked!')
      setTimeout(() => setToast(''), 2000)
    }

    const unlinkProject = async () => {
      await supabase.from('projects').update({ order_id: null }).eq('id', viewOrderProject.id)
      setViewOrderProject(null)
      setToast('Project unlinked')
      setTimeout(() => setToast(''), 2000)
    }
    await supabase.from('projects').insert({
      item_name: portfolioProjectName,
      customer_name: portfolioOrder.customer || '',
      project_date: portfolioOrder.due_date || new Date().toISOString().split('T')[0],
      photo_url,
      order_id: portfolioOrder.id,
    })

    setShowPortfolioPrompt(false)
    setPortfolioOrder(null)
    setPortfolioPhoto(null)
    setPortfolioPhotoPreview(null)
    setPortfolioProjectName('')
    setToast('Added to portfolio!')
    setTimeout(() => setToast(''), 2500)
  }

  // ---- calendar building ----
  const getCalendarDays = (monthDate) => {
    const year = monthDate.getFullYear()
    const month = monthDate.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const startWeekday = firstDay.getDay()
    const daysInMonth = lastDay.getDate()

    const days = []
    // leading blanks
    for (let i = 0; i < startWeekday; i++) days.push(null)
    // actual days
    for (let d = 1; d <= daysInMonth; d++) {
      days.push(new Date(year, month, d))
    }
    return days
  }

  const ordersByDate = (date) => {
    const dateStr = date.toISOString().split('T')[0]
    return orders.filter(o => o.dueDate === dateStr)
  }

  // ---- submit (create or update order + items + supplies) ----
  const submit = async () => {
    const validItems = itemRows.filter(r => r.item_name.trim())
    if (validItems.length === 0) return

    let inspiration_photo_url = form.inspiration_photo_url || null
    if (inspoFile) {
      const ext = inspoFile.name.split('.').pop()
      const fileName = `item-${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
      const { error: uploadError } = await supabase.storage.from('order-photos').upload(fileName, inspoFile)
      if (!uploadError) {
        const { data } = supabase.storage.from('order-photos').getPublicUrl(fileName)
        inspiration_photo_url = data.publicUrl
      }
    }

    const orderPayload = {
      customer_name: form.customer,
      contact: form.contact,
      customer_id: form.customer_id || null,
      due_date: form.dueDate,
      notes: form.notes,
      status: form.status || 'New',
      paid: form.paid || false,
      price: form.price ? Number(form.price) : null,
      inspiration_photo_url,
    }

    let orderId = editingId

    if (editingId) {
      const { error } = await supabase.from('orders').update(orderPayload).eq('id', editingId)
      if (error) { console.log('order update error:', JSON.stringify(error)); return }

      // save existing photos before cascade delete wipes them
      const existingItemIds = validItems.map(r => r.id).filter(Boolean)
      const { data: existingPhotos } = existingItemIds.length > 0
        ? await supabase.from('order_item_photos').select('*').in('order_item_id', existingItemIds)
        : { data: [] }

      // build a map of which photos the user kept (didn't remove) per original item id
      const keptPhotoIds = {}
      validItems.forEach(r => {
        if (r.id) {
          keptPhotoIds[r.id] = (r.photos || [])
            .filter(p => p.id)
            .map(p => p.id)
        }
      })

      await supabase.from('order_items').delete().eq('order_id', editingId)
      await supabase.from('order_supplies').delete().eq('order_id', editingId)

      // store existing photos temporarily so we can re-insert after new items are created
      // filter to only ones the user kept
      const photosToReattach = (existingPhotos || []).filter(p => {
        const kept = Object.values(keptPhotoIds).flat()
        return kept.includes(p.id)
      })

      // now insert new items
      const { data: reinsertedItems, error: reinsertError } = await supabase
        .from('order_items')
        .insert(
          validItems.map(r => ({
            order_id: orderId,
            item_name: r.item_name,
            quantity: r.quantity || 1,
            recipe_id: r.recipe_id || null,
            subcategory_id: r.subcategory_id || null,
            option_id: r.option_id || null,
            cake_build_id: r.cake_build_id || null,
            notes: r.notes || null,
          }))
        )
        .select()

      if (reinsertError) { console.log('reinsert error:', JSON.stringify(reinsertError)); return }

      // re-attach kept photos to their new item IDs
      for (let i = 0; i < reinsertedItems.length; i++) {
        const newItem = reinsertedItems[i]
        const originalRow = validItems[i]
        const oldItemId = originalRow.id

        // re-insert kept existing photos
        const keptPhotos = photosToReattach.filter(p => p.order_item_id === oldItemId)
        for (const p of keptPhotos) {
          await supabase.from('order_item_photos').insert({
            order_item_id: newItem.id,
            photo_url: p.photo_url
          })
        }

        // upload new staged photos
        const newPhotos = (originalRow.photos || []).filter(p => p.file)
        for (const photo of newPhotos) {
          const ext = photo.file.name.split('.').pop()
          const fileName = `item-${newItem.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
          const { error: uploadError } = await supabase.storage
            .from('order-photos')
            .upload(fileName, photo.file)
          if (!uploadError) {
            const { data } = supabase.storage.from('order-photos').getPublicUrl(fileName)
            await supabase.from('order_item_photos').insert({
              order_item_id: newItem.id,
              photo_url: data.publicUrl
            })
          }
        }
      }

      // handle supplies separately since we already deleted them
      // skip the duplicate insert below for edit case
      orderId = editingId
    } else {
      const { data, error } = await supabase.from('orders').insert(orderPayload).select().single()
      if (error) { console.log('order insert error:', JSON.stringify(error)); return }
      orderId = data.id
    }

    if (!editingId) {
      console.log('saving items count:', validItems.length, validItems.map(r => r.item_name))
      const { data: insertedItems, error: itemsError } = await supabase
        .from('order_items')
        .insert(
          validItems.map(r => ({
            order_id: orderId,
            item_name: r.item_name,
            quantity: r.quantity || 1,
            recipe_id: r.recipe_id || null,
            subcategory_id: r.subcategory_id || null,
            option_id: r.option_id || null,
            cake_build_id: r.cake_build_id || null,
            notes: r.notes || null,
          }))
        )
        .select()

      if (itemsError) { console.log('items insert error:', JSON.stringify(itemsError)); return }

      for (let i = 0; i < insertedItems.length; i++) {
        const item = insertedItems[i]
        const originalRow = validItems[i]
        const newPhotos = (originalRow.photos || []).filter(p => p.file)
        
        for (const photo of newPhotos) {
          const ext = photo.file.name.split('.').pop()
          const fileName = `item-${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
          const { error: uploadError } = await supabase.storage
            .from('order-photos')
            .upload(fileName, photo.file)
          
          if (!uploadError) {
            const { data } = supabase.storage.from('order-photos').getPublicUrl(fileName)
            await supabase.from('order_item_photos').insert({
              order_item_id: item.id,
              photo_url: data.publicUrl
            })
          }
        }
      }
    }

    const validSupplies = supplyRows.filter(s => s.supply_name.trim())
    if (validSupplies.length > 0) {
      await supabase.from('order_supplies').insert(
        validSupplies.map(s => ({ order_id: orderId, supply_name: s.supply_name, quantity: s.quantity }))
      )
    }

    await loadOrders()
    setToast(editingId ? 'Order updated!' : 'Order added!')
    setTimeout(() => setToast(''), 2500)

    setEditingId(null)
    setForm(blankForm())
    setItemRows([blankItemRow()])
    setSupplyRows([{ supply_name: '', quantity: '' }])
    setInspoFile(null)
    setInspoPreview(null)
  }

  const startEdit = async (o) => {
    setEditingId(o.id)
    setForm({
      customer: o.customer,
      contact: o.contact,
      customer_id: o.customer_id || null,
      dueDate: o.dueDate,
      notes: o.notes,
      status: o.status,
      paid: o.paid,
      price: o.price || "",
      inspiration_photo_url: o.inspiration_photo_url,
    })
    const itemIds = o.items.map(it => it.id).filter(Boolean)
    const { data: photoData } = itemIds.length > 0
      ? await supabase.from('order_item_photos').select('*').in('order_item_id', itemIds)
      : { data: [] }

    setItemRows(
      o.items.length > 0
        ? o.items.map(it => ({
            uid: uid(),
            id: it.id,
            recipe_id: it.recipe_id,
            item_name: it.item_name,
            quantity: it.quantity,
            subcategory_id: it.subcategory_id,
            option_id: it.option_id,
            cake_build_id: it.cake_build_id,
            cake_build_summary: it.cake_build_id ? '🎂 Custom cake design' : null,
            notes: it.notes || "",
            photos: (photoData || [])
              .filter(p => p.order_item_id === it.id)
              .map(p => ({ preview: p.photo_url, id: p.id }))
          }))
        : [blankItemRow()]
    )
    const { data } = await supabase.from('order_supplies').select('*').eq('order_id', o.id)
    setSupplyRows(data && data.length > 0 ? data.map(s => ({ supply_name: s.supply_name, quantity: s.quantity || '' })) : [{ supply_name: '', quantity: '' }])
    setInspoFile(null)
    setInspoPreview(null)
    document.getElementById("ss-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

  const cancelEdit = () => {
    setEditingId(null)
    setForm(blankForm())
    setItemRows([blankItemRow()])
    setSupplyRows([{ supply_name: '', quantity: '' }])
    setInspoFile(null)
    setInspoPreview(null)
  };

  const remove = async (id) => {
    await supabase.from('order_items').delete().eq('order_id', id)
    await supabase.from('order_supplies').delete().eq('order_id', id)
    const { error } = await supabase.from('orders').delete().eq('id', id)
    if (!error) setOrders(prev => prev.filter(o => o.id !== id))
  }

  const cycleStatus = async (id) => {
    const order = orders.find(o => o.id === id)
    const cycle = ['New', 'Confirmed', 'Baking', 'Done']
    const next = cycle[(cycle.indexOf(order.status) + 1) % cycle.length]
    await supabase.from('orders').update({ status: next }).eq('id', id)
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status: next } : o))
    if (next === 'Done') {
      setPortfolioOrder(order)
      setPortfolioProjectName(order.customer || '')
      setShowPortfolioPrompt(true)
    }
  }

  const duplicateOrder = async (order) => {
    // copy the order itself
    const { data: newOrder, error } = await supabase
      .from('orders')
      .insert({
        customer_name: order.customer,
        contact: order.contact,
        customer_id: order.customer_id || null,
        due_date: todayStr(),
        notes: order.notes,
        status: 'New',
        paid: false,
        price: order.price,
        inspiration_photo_url: order.inspiration_photo_url,
      })
      .select()
      .single()
    if (error) { console.log('duplicate order error:', JSON.stringify(error)); return }

    // copy items
    if (order.items.length > 0) {
      await supabase.from('order_items').insert(
        order.items.map(it => ({
          order_id: newOrder.id,
          item_name: it.item_name,
          quantity: it.quantity,
          recipe_id: it.recipe_id,
          subcategory_id: it.subcategory_id,
          option_id: it.option_id,
          cake_build_id: it.cake_build_id, // reuse the same cake build, doesn't need duplicating since it's read-only history
          notes: it.notes,
        }))
      )
    }

    // copy supplies
    const { data: supplies } = await supabase.from('order_supplies').select('*').eq('order_id', order.id)
    if (supplies && supplies.length > 0) {
      await supabase.from('order_supplies').insert(
        supplies.map(s => ({ order_id: newOrder.id, supply_name: s.supply_name, quantity: s.quantity }))
      )
    }

    await loadOrders()
    setToast('Order duplicated!')
    setTimeout(() => setToast(''), 2500)
  }

  const togglePaid = async (id) => {
    const order = orders.find(o => o.id === id)
    const { error } = await supabase.from('orders').update({ paid: !order.paid }).eq('id', id)
    if (!error) setOrders(prev => prev.map(o => o.id === id ? { ...o, paid: !o.paid } : o))
  }

  const clearAll = async () => {
    if (!confirm("Delete all orders? This can't be undone.")) return
    await supabase.from('order_items').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    await supabase.from('order_supplies').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    const { error } = await supabase.from('orders').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    if (!error) setOrders([])
  }

  // ---- grouping + search (search matches customer or any item name) ----
  const grouped = useMemo(() => {
    const map = {};
    orders
      .filter(o => {
        if (!search) return true
        const q = search.toLowerCase()
        const customerMatch = o.customer?.toLowerCase().includes(q)
        const itemMatch = o.items.some(it => it.item_name?.toLowerCase().includes(q))
        return customerMatch || itemMatch
      })
      .forEach((o) => {
        (map[o.dueDate] = map[o.dueDate] || []).push(o);
      });
    return Object.keys(map)
      .sort()
      .map((date) => ({
        date,
        items: map[date].sort((a, b) => a.createdAt - b.createdAt),
      }));
  }, [orders, search]);

  const today = todayStr();
  const tomorrow = toKey(new Date(new Date().setDate(new Date().getDate() + 1)));

  const itemSummary = (order) =>
    order.items.map(it => {
      const sub = subcategories.find(s => s.id === it.subcategory_id)
      const opt = subcategoryOptions.find(o => o.id === it.option_id)
      const tag = [sub?.name, opt?.label].filter(Boolean).join(' · ')
      return `${it.quantity}× ${it.item_name}${tag ? ` (${tag})` : ''}`
    }).join(', ')

  // ---- PDF export ----
  const exportPDF = async () => {
    const allBuildIds = orders.flatMap(o => o.items.map(it => it.cake_build_id)).filter(Boolean)
    let exportCakeBuilds = {}
    if (allBuildIds.length > 0) {
      const { data: builds } = await supabase.from('cake_builds').select('*').in('id', allBuildIds)
      const { data: tiers } = await supabase.from('cake_tiers').select('*').in('build_id', allBuildIds).order('tier_order')
      allBuildIds.forEach(id => {
        const build = builds?.find(b => b.id === id)
        const buildTiers = tiers?.filter(t => t.build_id === id) || []
        if (build) exportCakeBuilds[id] = { ...build, tiers: buildTiers }
      })
    }
    
      const doc = new jsPDF()
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(20)
      doc.text('Order List', 14, 20)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(11)
      doc.text(`Generated ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`, 14, 28)

      let y = 40
      const checkPage = (lines = 1) => {
        if (y > 280 - lines * 5) { doc.addPage(); y = 20 }
      }

      grouped.forEach(({ date, items }) => {
        checkPage(2)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(13)
        doc.text(fmtLong(date), 14, y)
        y += 6

        items.forEach(o => {
          checkPage(2)
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(11)
          doc.text(`${o.customer || 'Unknown'}`, 18, y)
          y += 5

          o.items.forEach(it => {
            checkPage(1)
            const sub = subcategories.find(s => s.id === it.subcategory_id)
            const opt = subcategoryOptions.find(opt => opt.id === it.option_id)
            const tag = [sub?.name, opt?.label].filter(Boolean).join(' · ')

            doc.setFont('helvetica', 'normal')
            doc.setFontSize(10)
            doc.text(`  ${it.quantity}x ${it.item_name}${tag ? ` (${tag})` : ''}`, 20, y)
            y += 5

            if (it.notes) {
              checkPage(1)
              doc.setFontSize(9)
              doc.setTextColor(120, 100, 82)
              doc.text(`    note: ${it.notes}`, 22, y)
              doc.setTextColor(0, 0, 0)
              y += 5
            }

            const build = it.cake_build_id ? exportCakeBuilds[it.cake_build_id] : null
            if (build) {
              checkPage(build.tiers.length + 2)
              doc.setFontSize(9)
              doc.setTextColor(120, 100, 82)
              doc.text(`    cake design:`, 22, y)
              y += 4
              build.tiers.forEach(t => {
                doc.text(`      tier ${t.tier_order}: ${t.size || '—'}${t.flavor ? `, ${t.flavor}` : ''}`, 22, y)
                y += 4
              })
              if (build.toppers) { doc.text(`      toppers: ${build.toppers}`, 22, y); y += 4 }
              if (build.message) { doc.text(`      message: "${build.message}"`, 22, y); y += 4 }
              doc.setTextColor(0, 0, 0)
            }
          })

          checkPage(2)
          if (o.notes) {
            doc.setFontSize(9)
            doc.setTextColor(120, 100, 82)
            doc.text(`  ${o.notes}`, 20, y)
            doc.setTextColor(0, 0, 0)
            y += 5
          }
          doc.setFontSize(10)
          doc.text(`  ${o.status}${o.paid ? ' · Paid' : ' · Unpaid'}${o.price ? ` · $${Number(o.price).toFixed(2)}` : ''}`, 20, y)
          y += 7
        })
        y += 4
      })

      doc.save(`orders-${today}.pdf`)
    }
  return (
    <div className="ss-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Hanken+Grotesk:wght@400;500;600;700&display=swap');

        .ss-root{
          --paper:#FBF4E9; --card:#FFFDF8; --ink:#33241A; --ink-soft:#7A6452;
          --line:#E7D9C5; --berry:#B5394F; --terra:#C8643C; --amber:#D9982E;
          --sage:#6F8C57; --shadow:rgba(110,80,50,.16);
          font-family:'Hanken Grotesk',sans-serif; color:var(--ink);
          background:
            radial-gradient(140% 90% at 12% -10%, #FCEFDC 0%, transparent 55%),
            radial-gradient(120% 80% at 100% 0%, #F7E7E9 0%, transparent 45%),
            var(--paper);
          min-height:100%; width:100%; padding:22px 16px 60px; box-sizing:border-box;
        }
        .ss-wrap{max-width:760px;width:100%;margin:0 auto;box-sizing:border-box;}
        .ss-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:4px;}
        .ss-title{font-family:'Fraunces',serif;font-weight:600;font-size:34px;line-height:1;letter-spacing:-.01em;margin:0;}
        .ss-title .em{font-style:italic;color:var(--terra);}
        .ss-sub{color:var(--ink-soft);font-size:14px;margin:6px 0 18px;}
        .ss-gear{border:1px solid var(--line);background:var(--card);border-radius:50px;
          padding:8px 14px;font-size:13px;font-weight:600;color:var(--ink-soft);cursor:pointer;
          font-family:inherit;white-space:nowrap;}
        .ss-gear:hover{color:var(--ink);border-color:var(--terra);}
        .ss-search{width:100%;box-sizing:border-box;font-family:inherit;font-size:15px;border:1px solid var(--line);
          border-radius:12px;padding:10px 14px;outline:none;background:var(--card);color:var(--ink);margin-bottom:18px;}
        .ss-card{background:var(--card);border:1px solid var(--line);border-radius:18px;
          box-shadow:0 8px 24px -16px var(--shadow);}
        .ss-form{padding:18px;margin-bottom:26px;}
        .ss-form h2{font-family:'Fraunces',serif;font-weight:600;font-size:18px;margin:0 0 14px;}
        .ss-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
        .ss-field{display:flex;flex-direction:column;gap:5px;min-width:0;}
        .ss-field.full{grid-column:1 / -1;}
        .ss-field label{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-soft);}
        .ss-field input,.ss-field textarea,.ss-field select{
          font-family:inherit;font-size:15px;color:var(--ink);background:#fff;
          border:1px solid var(--line);border-radius:11px;padding:10px 12px;outline:none;
          width:100%;box-sizing:border-box;max-width:100%;}
        .ss-field input[type="date"]{width:100%;box-sizing:border-box;max-width:100%;min-width:0;}
        .ss-field input:focus,.ss-field textarea:focus,.ss-field select:focus{border-color:var(--terra);box-shadow:0 0 0 3px rgba(200,100,60,.12);}
        .ss-field textarea{resize:vertical;min-height:46px;}
        .ss-item-row{display:flex;gap:8px;margin-bottom:8px;align-items:center;width:100%;box-sizing:border-box;}
        .ss-item-row select{flex:2;font-family:inherit;font-size:14px;border:1px solid var(--line);border-radius:9px;padding:8px 10px;outline:none;box-sizing:border-box;min-width:0;}
        .ss-item-row input.item-name{flex:2;font-family:inherit;font-size:14px;border:1px solid var(--line);border-radius:9px;padding:8px 10px;outline:none;box-sizing:border-box;min-width:0;}
        .ss-item-row input.item-qty{flex:0.6;font-family:inherit;font-size:14px;border:1px solid var(--line);border-radius:9px;padding:8px 10px;outline:none;box-sizing:border-box;min-width:0;}
        .ss-add-row{background:transparent;border:1px dashed var(--line);border-radius:9px;padding:8px 14px;
          font-family:inherit;font-size:13px;color:var(--ink-soft);cursor:pointer;margin-top:2px;}
        .ss-warn{margin:12px 0 4px;border-radius:11px;padding:9px 12px;font-size:13px;font-weight:600;
          display:flex;align-items:center;gap:8px;}
        .ss-dot{width:9px;height:9px;border-radius:50%;flex:none;}
        .lv-open{background:#EEF4E7;color:#46612F;} .lv-open .ss-dot{background:var(--sage);}
        .lv-filling{background:#FCF0D9;color:#8A5B12;} .lv-filling .ss-dot{background:var(--amber);}
        .lv-full{background:#FBE6E6;color:#8E2433;} .lv-full .ss-dot{background:var(--berry);}
        .ss-actions{display:flex;gap:10px;margin-top:14px;}
        .ss-btn{font-family:inherit;font-weight:700;font-size:14px;border-radius:11px;padding:11px 18px;cursor:pointer;border:none;}
        .ss-btn-primary{background:var(--terra);color:#fff;box-shadow:0 6px 16px -8px rgba(200,100,60,.8);}
        .ss-btn-primary:hover{background:#b9572f;}
        .ss-btn-ghost{background:transparent;color:var(--ink-soft);border:1px solid var(--line);}
        .ss-btn-ghost:hover{color:var(--ink);}
        .ss-day{margin-bottom:18px;}
        .ss-day-head{display:flex;align-items:center;gap:10px;margin:0 4px 8px;}
        .ss-day-name{font-family:'Fraunces',serif;font-weight:600;font-size:17px;}
        .ss-day-name .tag{font-family:'Hanken Grotesk';font-size:11px;font-weight:700;
          background:var(--terra);color:#fff;padding:2px 8px;border-radius:50px;margin-left:8px;vertical-align:middle;}
        .ss-day-name .tag.past{background:var(--berry);}
        .ss-pill{margin-left:auto;font-size:12px;font-weight:700;padding:4px 11px;border-radius:50px;
          display:inline-flex;align-items:center;gap:6px;}
        .ss-order{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-top:1px solid var(--line);cursor:pointer;}
        .ss-order:first-child{border-top:none;}
        .ss-order .qty{font-family:'Fraunces',serif;font-weight:600;font-size:15px;
          background:#F4E9D8;border-radius:9px;min-width:34px;height:34px;display:flex;align-items:center;justify-content:center;flex:none;}
        .ss-order .body{flex:1;min-width:0;}
        .ss-order .item{font-weight:600;font-size:15px;}
        .ss-order .who{font-size:13px;color:var(--ink-soft);}
        .ss-order .notes{font-size:13px;color:var(--ink-soft);margin-top:3px;font-style:italic;}
        .ss-order .rowend{display:flex;align-items:center;gap:6px;flex:none;flex-wrap:wrap;justify-content:flex-end;max-width:170px;}        .ss-status{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;
          border:none;cursor:pointer;font-family:inherit;border-radius:50px;padding:5px 11px;}
        .st-New{background:#FBE6E6;color:#8E2433;} .st-Confirmed{background:#E7EEF6;color:#2D4F77;}
        .st-Baking{background:#FCF0D9;color:#8A5B12;} .st-Done{background:#EEF4E7;color:#46612F;}
        .ss-icon{border:none;background:transparent;cursor:pointer;color:var(--ink-soft);font-size:15px;padding:4px 6px;border-radius:8px;font-family:inherit;}
        .ss-icon:hover{background:#F1E6D6;color:var(--ink);}
        .done .item,.done .who{text-decoration:line-through;opacity:.55;}
        .ss-empty{text-align:center;color:var(--ink-soft);padding:40px 20px;}
        .ss-empty .big{font-family:'Fraunces',serif;font-style:italic;font-size:20px;color:var(--ink);margin-bottom:6px;}
        .ss-settings{padding:18px;margin-bottom:26px;border-style:dashed;}
        .ss-settings .row{display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap;}
        .ss-settings input{width:64px;}
        .ss-clear{background:transparent;color:var(--berry);border:1px solid #EBC6CB;border-radius:11px;
          padding:9px 14px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit;}
        @keyframes popIn {
          0% { opacity: 0; transform: scale(0.95); }
          60% { transform: scale(1.02); }
          100% { opacity: 1; transform: scale(1); }
        }
        @media(max-width:520px){
          .ss-grid{grid-template-columns:1fr;}
          .ss-title{font-size:28px;}
          .ss-order .rowend{max-width:none;}
          .ss-item-row{flex-wrap:wrap;}
          .ss-item-row select{flex:1 1 100%;}
          .ss-item-row input.item-name{flex:1 1 100%;}
          .ss-item-row input.item-qty{flex:1 1 100%;}
        }
      `}</style>

      <div className="ss-wrap">

        {toast && (
          <div style={{
            position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)',
            background: '#33241A', color: '#fff', borderRadius: 50, padding: '10px 20px',
            fontSize: 13, fontWeight: 700, zIndex: 300, whiteSpace: 'nowrap',
            boxShadow: '0 4px 16px rgba(0,0,0,0.2)'
          }}>
            {toast}
          </div>
        )}

        {viewPhoto && (
          <div onClick={() => setViewPhoto(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(51,36,26,0.85)', zIndex: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'pointer' }}>
            <img src={viewPhoto} alt="inspiration full" style={{ maxWidth: '90%', maxHeight: '90%', borderRadius: 12, objectFit: 'contain' }} />
          </div>
        )}

        {selectMode && selectedIds.length > 0 && (
          <div style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', background: '#33241A', borderRadius: 50, padding: '10px 10px 10px 18px', display: 'flex', alignItems: 'center', gap: 12, zIndex: 300, boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
            <span style={{ color: '#fff', fontSize: 13, fontWeight: 700 }}>{selectedIds.length} selected</span>
            <button onClick={markSelectedDone} style={{ background: '#6F8C57', color: '#fff', border: 'none', borderRadius: 50, padding: '8px 16px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              Mark Done
            </button>
          </div>
        )}

        {showPortfolioPrompt && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(51,36,26,0.6)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div style={{ background: '#FFFDF8', borderRadius: 20, padding: 24, width: '100%', maxWidth: 480 }}>
              <div style={{ fontFamily: 'Amatic SC, sans-serif', fontWeight: 700, fontSize: 28, color: 'var(--ink)', marginBottom: 4 }}>Add to Portfolio?</div>
              <p style={{ fontFamily: 'Pacifico, cursive', fontSize: 13, color: 'var(--ink-soft)', margin: '0 0 18px' }}>save this finished cake to your projects</p>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#7A6452', display: 'block', marginBottom: 6 }}>Project name</label>
                <input
                  value={portfolioProjectName}
                  onChange={e => setPortfolioProjectName(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }}
                />
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#7A6452', display: 'block', marginBottom: 6 }}>Finished photo (optional)</label>
                {portfolioPhotoPreview && (
                  <img src={portfolioPhotoPreview} alt="preview" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 12, marginBottom: 8 }} />
                )}
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px dashed #E7D9C5', borderRadius: 9, padding: '6px 12px', fontSize: 13, color: '#7A6452', cursor: 'pointer' }}>
                  📷 {portfolioPhotoPreview ? 'Change photo' : 'Add photo'}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={e => {
                      const file = e.target.files[0]
                      if (!file) return
                      setPortfolioPhoto(file)
                      setPortfolioPhotoPreview(URL.createObjectURL(file))
                    }}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={savePortfolioProject}
                  style={{ flex: 1, background: 'var(--terracotta)', color: '#fff', border: 'none', borderRadius: 11, padding: '12px 18px', fontFamily: 'Amatic SC, sans-serif', fontWeight: 700, fontSize: 20, cursor: 'pointer' }}
                >
                  Add to Portfolio
                </button>
                <button
                  onClick={() => { setShowPortfolioPrompt(false); setPortfolioOrder(null); setPortfolioPhoto(null); setPortfolioPhotoPreview(null); setPortfolioProjectName('') }}
                  style={{ background: 'transparent', border: '1px solid var(--line)', borderRadius: 11, padding: '12px 18px', fontFamily: 'inherit', fontWeight: 600, fontSize: 14, cursor: 'pointer', color: 'var(--ink-soft)' }}
                >
                  Skip
                </button>
              </div>
            </div>
          </div>
        )}

        {showProjectPicker && (
          <div onClick={() => setShowProjectPicker(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(51,36,26,0.6)', zIndex: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: '#FFFDF8', borderRadius: 20, padding: 20, width: '100%', maxWidth: 420, maxHeight: '70vh', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontFamily: 'Amatic SC, sans-serif', fontWeight: 700, fontSize: 24, color: 'var(--ink)' }}>Link a Project</div>
                <button onClick={() => setShowProjectPicker(false)} style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: '#7A6452' }}>✕</button>
              </div>
              <input
                value={projectSearchTerm}
                onChange={e => setProjectSearchTerm(e.target.value)}
                placeholder="Search projects..."
                style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'Shadows Into Light, cursive', fontSize: 15, border: '1px solid var(--line)', borderRadius: 10, padding: '8px 12px', outline: 'none', marginBottom: 12 }}
              />
              <div style={{ overflowY: 'auto', flex: 1 }}>
                {allProjects
                  .filter(p =>
                    p.item_name?.toLowerCase().includes(projectSearchTerm.toLowerCase()) ||
                    p.customer_name?.toLowerCase().includes(projectSearchTerm.toLowerCase())
                  )
                  .map(p => (
                    <div
                      key={p.id}
                      onClick={() => linkProjectToOrder(p.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 6px', borderBottom: '1px solid var(--line)', cursor: 'pointer' }}
                    >
                      {p.photo_url && (
                        <img src={p.photo_url} alt={p.item_name} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />
                      )}
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{p.item_name}</div>
                        <div style={{ fontSize: 12, color: '#7A6452' }}>{p.customer_name}</div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {showCalendar && (
          <div onClick={() => { setShowCalendar(false); setCalendarSelectedDay(null) }} style={{ position: 'fixed', inset: 0, background: 'rgba(51,36,26,0.6)', zIndex: 330, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: '#FFFDF8', borderRadius: 20, padding: 20, width: '100%', maxWidth: 420, maxHeight: '85vh', overflowY: 'auto' }}>
              
              {/* header with month nav */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <button
                  onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                  style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink)' }}
                >‹</button>
                <div style={{ fontFamily: 'Amatic SC, sans-serif', fontWeight: 700, fontSize: 28, color: 'var(--ink)' }}>
                  {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </div>
                <button
                  onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
                  style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink)' }}
                >›</button>
              </div>

              {/* weekday labels */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 6 }}>
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <div key={i} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--ink-soft)' }}>{d}</div>
                ))}
              </div>

              {/* calendar grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
                {getCalendarDays(calendarMonth).map((day, i) => {
                  if (!day) return <div key={i} />
                  const dayOrders = ordersByDate(day)
                  const count = dayOrders.length
                  const isToday = day.toDateString() === new Date().toDateString()
                  
                  // heatmap intensity based on count
                  let bg = 'transparent'
                  if (count === 1) bg = 'rgba(193, 122, 90, 0.15)'
                  else if (count === 2) bg = 'rgba(193, 122, 90, 0.35)'
                  else if (count >= 3) bg = 'rgba(193, 122, 90, 0.6)'

                  return (
                    <div
                      key={i}
                      onClick={() => count > 0 && setCalendarSelectedDay(day)}
                      style={{
                        aspectRatio: '1',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 10,
                        background: bg,
                        border: isToday ? '2px solid var(--terracotta)' : '1px solid transparent',
                        cursor: count > 0 ? 'pointer' : 'default',
                        position: 'relative',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: isToday ? 700 : 500, color: 'var(--ink)' }}>{day.getDate()}</div>
                      {count > 0 && (
                        <div style={{ fontSize: 10, fontWeight: 700, color: count >= 3 ? '#fff' : 'var(--terracotta)' }}>{count}</div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* selected day popup */}
              {calendarSelectedDay && (
                <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ fontFamily: 'Amatic SC, sans-serif', fontWeight: 700, fontSize: 22, color: 'var(--ink)' }}>
                      {calendarSelectedDay.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                    </div>
                    <button onClick={() => setCalendarSelectedDay(null)} style={{ background: 'transparent', border: 'none', fontSize: 16, cursor: 'pointer', color: '#7A6452' }}>✕</button>
                  </div>
                  {ordersByDate(calendarSelectedDay).map(o => (
                    <div
                      key={o.id}
                      onClick={() => { setViewOrder(o); loadOrderSupplies(o.id); loadCakeBuilds(o); setShowCalendar(false); setCalendarSelectedDay(null) }}
                      style={{ padding: '10px 0', borderTop: '1px solid var(--line)', cursor: 'pointer' }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{o.customer || '—'}</div>
                      <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{itemSummary(o) || '—'}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {viewOrder && (
          <div onClick={() => setViewOrder(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(51,36,26,0.6)', zIndex: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: '#FFFDF8', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}>
              {viewOrder.inspiration_photo_url && (
                <img src={viewOrder.inspiration_photo_url} alt="inspiration" style={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: '20px 20px 0 0', cursor: 'pointer' }} onClick={() => setViewPhoto(viewOrder.inspiration_photo_url)} />
              )}
              <div style={{ padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                  <div style={{ fontFamily: 'Fraunces, serif', fontSize: 22, fontWeight: 600 }}>{viewOrder.customer || 'Order'}</div>
                  <button onClick={() => setViewOrder(null)} style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink-soft)' }}>✕</button>
                </div>
                <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginBottom: 4 }}>
                  {viewOrder.contact || ''}
                </div>
                <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 14 }}>{fmtLong(viewOrder.dueDate)}</div>

                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 8 }}>Items</div>
                  {viewOrder.items.map(it => {
                    const sub = subcategories.find(s => s.id === it.subcategory_id)
                    const opt = subcategoryOptions.find(o => o.id === it.option_id)
                    const build = it.cake_build_id ? cakeBuilds[it.cake_build_id] : null
                    return (
                      <div key={it.id} style={{ display: 'flex', flexDirection: 'column', padding: '8px 0', borderTop: '1px solid var(--line)', fontSize: 14 }}>
                        <span style={{ fontWeight: 600 }}>{it.quantity}× {it.item_name}</span>
                        {(sub || opt) && <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{[sub?.name, opt?.label].filter(Boolean).join(' · ')}</span>}
                        {it.notes && <span style={{ fontSize: 12, color: 'var(--ink-soft)', fontStyle: 'italic', marginTop: 2 }}>{it.notes}</span>}

                        {/* item photo strip */}
                        {viewOrderItemPhotos[it.id] && viewOrderItemPhotos[it.id].length > 0 && (
                          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', marginTop: 8, paddingBottom: 4 }}>
                            {viewOrderItemPhotos[it.id].map(p => (
                              <img
                                key={p.id}
                                src={p.photo_url}
                                alt="inspiration"
                                onClick={() => setViewPhoto(p.photo_url)}
                                style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', border: '1px solid #E7D9C5', flexShrink: 0 }}
                              />
                            ))}
                          </div>
                        )}

                        {build && (
                          <div style={{ marginTop: 8, background: 'var(--paper)', borderRadius: 10, padding: 10 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--terra)', marginBottom: 6 }}>🎂 Custom cake design</div>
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

                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 8 }}>Portfolio Project</div>
                  {viewOrderProject ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--paper)', borderRadius: 10, border: '1px solid var(--line)' }}>
                      {viewOrderProject.photo_url && (
                        <img src={viewOrderProject.photo_url} alt={viewOrderProject.item_name} style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1, fontSize: 13 }}>{viewOrderProject.item_name}</div>
                      <button onClick={unlinkProject} style={{ background: 'transparent', border: 'none', color: '#B5394F', fontSize: 12, cursor: 'pointer' }}>Unlink</button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { loadAllProjects(); setShowProjectPicker(true) }}
                      style={{ background: 'transparent', border: '1px dashed var(--line)', borderRadius: 10, padding: '10px 14px', fontFamily: 'inherit', fontSize: 13, color: 'var(--ink-soft)', cursor: 'pointer', width: '100%' }}
                    >
                      🎂 Link to an existing project
                    </button>
                  )}
                </div>

                {viewOrder.notes && (
                  <div style={{ fontSize: 14, color: 'var(--ink-soft)', fontStyle: 'italic', padding: 12, background: 'var(--paper)', borderRadius: 10, marginBottom: 14 }}>{viewOrder.notes}</div>
                )}

                {orderSupplies.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: 8 }}>Supplies needed</div>
                    {orderSupplies.map(s => (
                      <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--line)', fontSize: 14 }}>
                        <span>{s.supply_name}</span>
                        {s.quantity && <span style={{ color: 'var(--ink-soft)' }}>{s.quantity}</span>}
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 50, background: viewOrder.paid ? '#EEF4E7' : '#F4E9D8', color: viewOrder.paid ? '#46612F' : 'var(--ink-soft)' }}>{viewOrder.paid ? 'Paid' : 'Unpaid'}</span>
                  <span className={`ss-status st-${viewOrder.status}`}>{viewOrder.status}</span>
                  {viewOrder.price && <span style={{ fontSize: 13, color: 'var(--ink-soft)', alignSelf: 'center' }}>${Number(viewOrder.price).toFixed(2)}</span>}
                </div>
              </div>
            </div>
          </div>
        )}

        {cakeBuilderFor && (
          <div onClick={() => setCakeBuilderFor(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(51,36,26,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: '#FFFDF8', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
              <CakeBuilder
                embedded
                onUse={(build) => {
                  const summary = `${build.tiers.length} tier${build.tiers.length > 1 ? 's' : ''}${build.message ? ` · "${build.message}"` : ''}`
                  updateItemRow(cakeBuilderFor, { cake_build_id: build.id, cake_build_summary: summary })
                  setCakeBuilderFor(null)
                }}
                onClose={() => setCakeBuilderFor(null)}
              />
            </div>
          </div>
        )}

        <div className="ss-head" style={{ position: 'sticky', top: 100, zIndex: 120, background: 'var(--paper)', paddingTop: 8, paddingBottom: 10, marginBottom: 0, marginLeft: -16, marginRight: -16, paddingLeft: 16, paddingRight: 16, flexWrap: 'wrap', borderBottom: '1px solid var(--line)', boxShadow: '0 4px 12px -8px rgba(110,80,50,0.3)', position: 'sticky' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, position: 'relative', flexShrink: 0 }}>
              <IconOrders style={{ width: 60, height: 60, color: 'var(--ink)', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
            </div>
            <h1 style={{ fontFamily: 'Amatic SC, sans-serif', fontWeight: 700, fontSize: 38, color: 'var(--ink)', margin: 0, lineHeight: 0.9 }}>
              Orders
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="ss-gear" onClick={() => setShowCalendar(true)}>Calendar</button>
            <button className="ss-gear" onClick={() => { setSelectMode(s => !s); setSelectedIds([]) }}>
              {selectMode ? 'Cancel' : 'Select'}
            </button>
            <button className="ss-gear" onClick={exportPDF}>Export PDF</button>
            <button className="ss-gear" onClick={() => setShowSettings((s) => !s)}>
              {showSettings ? "Close" : "Settings"}
            </button>
          </div>
        </div>
        <p style={{ fontFamily: 'Pacifico, cursive', fontSize: 14, color: 'var(--ink-soft)', margin: '4px 0 18px' }}>
          every order, all in one place
        </p>

        <input
          className="ss-search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by customer or item..."
        />

        {showSettings && (
          <div className="ss-card ss-settings">
            <div className="row">
              <label style={{ fontSize: 13, fontWeight: 600 }}>Baker name</label>
              <input
                style={{ width: 160, fontFamily: "inherit", fontSize: 15, padding: "8px 10px",
                  border: "1px solid var(--line)", borderRadius: 10 }}
                value={settings.bakerName}
                placeholder="optional"
                onChange={async (e) => {
                  const bakerName = e.target.value
                  setSettings({ ...settings, bakerName })
                  const { data: { user } } = await supabase.auth.getUser()
                  await supabase.from('settings').upsert(
                    { user_id: user.id, baker_name: bakerName, daily_capacity: settings.dailyCapacity },
                    { onConflict: 'user_id' }
                  )
                }}
              />
            </div>
            <div className="row">
              <label style={{ fontSize: 13, fontWeight: 600 }}>Orders she can handle per day</label>
              <input
                type="number" min="1"
                style={{ fontFamily: "inherit", fontSize: 15, padding: "8px 10px",
                  border: "1px solid var(--line)", borderRadius: 10 }}
                value={settings.dailyCapacity}
                onChange={async (e) => {
                  const dailyCapacity = Math.max(1, Number(e.target.value) || 1)
                  setSettings({ ...settings, dailyCapacity })
                  const { data: { user } } = await supabase.auth.getUser()
                  await supabase.from('settings').upsert(
                    { user_id: user.id, baker_name: settings.bakerName, daily_capacity: dailyCapacity },
                    { onConflict: 'user_id' }
                  )
                }}
              />
            </div>
            <button className="ss-clear" onClick={clearAll}>Clear all orders</button>
          </div>
        )}

        {/* ADD / EDIT FORM */}
        <div className="ss-card ss-form" id="ss-form">
          <h2>{editingId ? "Edit order" : "New order"}</h2>
          <div className="ss-grid">
            <div className="ss-field">
              <label>Customer</label>
              <select
                value={form.customer_id || ''}
                onChange={(e) => {
                  if (e.target.value === '__new__') { setShowQuickAdd(true); return }
                  const id = e.target.value
                  const found = customers.find(c => c.id === id)
                  setForm(f => ({ ...f, customer_id: id || null, customer: found?.name || '' }))
                }}
              >
                <option value=''>Select a customer...</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
                <option value='__new__'>+ Add new customer</option>
              </select>
            </div>
            <div className="ss-field">
              <label>Phone (optional)</label>
              <input value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                placeholder="for the reply text" />
            </div>

            {showQuickAdd && (
              <div className="ss-field full" style={{ background: '#FBF4E9', border: '1px solid var(--line)', borderRadius: 12, padding: 12 }}>
                <label>New customer name</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={quickName}
                    onChange={e => setQuickName(e.target.value)}
                    placeholder="Maria"
                    style={{ flex: 1 }}
                  />
                  <button
                    onClick={async () => {
                      if (!quickName.trim()) return
                      const { data, error } = await supabase.from('customers').insert({ name: quickName }).select().single()
                      if (!error) {
                        setCustomers(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)))
                        setForm(f => ({ ...f, customer_id: data.id, customer: data.name }))
                        setQuickName('')
                        setShowQuickAdd(false)
                      }
                    }}
                    className="ss-btn ss-btn-primary"
                    type="button"
                  >
                    Save
                  </button>
                  <button onClick={() => { setShowQuickAdd(false); setQuickName('') }} className="ss-btn ss-btn-ghost" type="button">Cancel</button>
                </div>
              </div>
            )}

            <div className="ss-field full">
              <label>Items in this order</label>
              {itemRows.map((row, index) => (
                <div key={row.uid} style={{ border: '1px solid var(--line)', borderRadius: 11, padding: 10, marginBottom: 8 }}>
                  <div className="ss-item-row" style={{ marginBottom: subcategories.some(s => s.category_id === recipes.find(r => r.id === row.recipe_id)?.category_id) ? 8 : 0 }}>
                    <select
                      value={row.recipe_id || ''}
                      onChange={e => {
                        const id = e.target.value || null
                        const found = recipes.find(r => r.id === id)
                        updateItemRow(row.uid, { recipe_id: id, item_name: found?.name || row.item_name, subcategory_id: null, option_id: null })
                      }}
                    >
                      <option value=''>Custom / no recipe</option>
                      {recipes.map(r => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                    
                    <input
                      className="item-name"
                      value={row.item_name}
                      onChange={e => {
                        const val = e.target.value
                        setItemRows(prev => prev.map(r => r.uid === row.uid ? { ...r, item_name: val } : r))
                      }}
                      placeholder="Chocolate chip cookies"
                      style={{
                        fontFamily: 'inherit', fontSize: 14,
                        border: `1px solid ${!row.item_name.trim() && index > 0 ? '#B5394F' : '#E7D9C5'}`,
                        borderRadius: 9, padding: '8px 10px', outline: 'none', width: '100%', minWidth: 0, boxSizing: 'border-box'
                      }}
                    />
                    <input
                      className="item-qty"
                      type="number" min="1"
                      value={row.quantity}
                      onChange={e => updateItemRow(row.uid, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                    />
                    {itemRows.length > 1 && (
                      <button className="ss-icon" type="button" onClick={() => removeItemRow(row.uid)}>✕</button>
                    )}
                  </div>
                  <input
                    value={row.notes}
                    onChange={e => updateItemRow(row.uid, { notes: e.target.value })}
                    placeholder="Notes for this item (flavor, allergy, special request...)"
                    style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 9, padding: '7px 10px', outline: 'none', marginTop: 8 }}
                  />

                  {/* photo strip */}
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#7A6452', marginBottom: 6 }}>Inspiration Photos</div>
                    {row.photos && row.photos.length > 0 && (
                      <div style={{ overflowX: 'auto', overflowY: 'visible', marginBottom: 8, paddingBottom: 4, paddingTop: 8 }}>
                        <div style={{ display: 'flex', gap: 8 }}>
                          {row.photos.map((photo, photoIndex) => (
                            <div key={photoIndex} style={{ position: 'relative', flexShrink: 0, padding: 6 }}>
                              <img
                                src={photo.preview}
                                alt="inspiration"
                                onClick={() => setViewPhoto(photo.preview)}
                                style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', border: '1px solid #E7D9C5' }}
                              />
                              <button
                                onClick={() => {
                                  setItemRows(prev => prev.map(r => r.uid === row.uid
                                    ? { ...r, photos: r.photos.filter((_, idx) => idx !== photoIndex) }
                                    : r
                                  ))
                                }}
                                style={{ position: 'absolute', top: -6, right: -6, background: '#B5394F', color: '#fff', border: 'none', borderRadius: 50, width: 18, height: 18, fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}
                              >✕</button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px dashed #E7D9C5', borderRadius: 9, padding: '6px 12px', fontSize: 13, color: '#7A6452', cursor: 'pointer' }}>
                      📷 Add photo
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={e => {
                          const file = e.target.files[0]
                          if (!file) return
                          const preview = URL.createObjectURL(file)
                          setItemRows(prev => prev.map(r => r.uid === row.uid
                            ? { ...r, photos: [...(r.photos || []), { preview, file }] }
                            : r
                          ))
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>

                  {(() => {
                    const recipe = recipes.find(r => r.id === row.recipe_id)
                    if (!recipe?.category_id) return null
                    const types = subcategories.filter(s => s.category_id === recipe.category_id)
                    if (types.length === 0) return null
                    const sizeOptions = subcategoryOptions.filter(o => o.subcategory_id === row.subcategory_id)
                    return (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <select
                          value={row.subcategory_id || ''}
                          onChange={e => updateItemRow(row.uid, { subcategory_id: e.target.value || null, option_id: null })}
                          style={{ flex: 1, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 9, padding: '7px 9px', outline: 'none' }}
                        >
                          <option value=''>Type...</option>
                          {types.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                        {row.subcategory_id && sizeOptions.length > 0 && (
                          <select
                            value={row.option_id || ''}
                            onChange={e => updateItemRow(row.uid, { option_id: e.target.value || null })}
                            style={{ flex: 1, fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 9, padding: '7px 9px', outline: 'none' }}
                          >
                            <option value=''>Size...</option>
                            {sizeOptions.map(o => (
                              <option key={o.id} value={o.id}>{o.label}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    )
                  })()}
                  <div style={{ marginTop: 8 }}>
                    {row.cake_build_id ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#FBF4E9', borderRadius: 9, padding: '8px 10px', fontSize: 13 }}>
                        <span style={{ flex: 1 }}>🎂 {row.cake_build_summary}</span>
                        <button type="button" onClick={() => setCakeBuilderFor(row.uid)} style={{ background: 'transparent', border: 'none', color: '#C8643C', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Edit</button>
                        <button type="button" onClick={() => updateItemRow(row.uid, { cake_build_id: null, cake_build_summary: null })} style={{ background: 'transparent', border: 'none', color: '#7A6452', fontSize: 12, cursor: 'pointer' }}>✕</button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setCakeBuilderFor(row.uid)} style={{ background: 'transparent', border: '1px dashed var(--terra)', color: 'var(--terra)', borderRadius: 9, padding: '7px 12px', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                        🎂 Build custom cake
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button
                onClick={addItemRow}
                disabled={itemRows.length > 0 && !itemRows[itemRows.length - 1].item_name.trim()}
                style={{ background: 'transparent', border: '1px dashed #E7D9C5', borderRadius: 9, padding: '8px 14px', fontFamily: 'inherit', fontSize: 13, color: itemRows.length > 0 && !itemRows[itemRows.length - 1].item_name.trim() ? '#D9CCB8' : '#7A6452', cursor: itemRows.length > 0 && !itemRows[itemRows.length - 1].item_name.trim() ? 'not-allowed' : 'pointer', marginTop: 4 }}>
                + Add item
              </button>
            </div>

            <div className="ss-field">
              <label>Due date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box', maxWidth: '100%', minWidth: 0, appearance: 'none', WebkitAppearance: 'none' }}
              />
            </div>
            <div className="ss-field">
              <label>Price ($)</label>
              <input
                type="number"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="0.00"
              />
            </div>

            <div className="ss-field full">
              <label>Notes</label>
              <textarea value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="gluten free, pickup 4pm..." />
            </div>

            <div className="ss-field full">
              <label>Inspiration photo (optional)</label>
              <div
                onClick={() => inspoRef.current.click()}
                style={{ border: '2px dashed var(--line)', borderRadius: 11, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', background: '#fff' }}
              >
                {inspoPreview || form.inspiration_photo_url
                  ? <img src={inspoPreview || form.inspiration_photo_url} alt="inspiration" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <div style={{ textAlign: 'center', color: 'var(--ink-soft)', fontSize: 13 }}>📷 Tap to add a photo from the customer</div>
                }
              </div>
              <input ref={inspoRef} type="file" accept="image/*" onChange={handleInspoChange} style={{ display: 'none' }} />
            </div>

            <div className="ss-field full">
              <label>Supplies needed (optional)</label>
              {supplyRows.map((row, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    value={row.supply_name}
                    onChange={e => updateSupplyRow(i, 'supply_name', e.target.value)}
                    placeholder="Fondant, edible glitter, cake topper..."
                    style={{ flex: 2 }}
                  />
                  <input
                    value={row.quantity}
                    onChange={e => updateSupplyRow(i, 'quantity', e.target.value)}
                    placeholder="qty / notes"
                    style={{ flex: 1 }}
                  />
                  <button onClick={() => removeSupplyRow(i)} className="ss-icon" type="button">✕</button>
                </div>
              ))}
              <button onClick={addSupplyRow} type="button" className="ss-add-row">+ Add supply</button>
            </div>
          </div>

          <div className={`ss-warn lv-${formCap.level}`}>
            <span className="ss-dot" />
            <span>
              {fmtShort(form.dueDate)}: {formCap.label}.
              {formCap.level === "full" && " Adding this puts her over — check before you commit."}
              {formCap.level === "filling" && " One more and that day is full."}
            </span>
          </div>

          <div className="ss-actions">
            <button className="ss-btn ss-btn-primary" onClick={submit}>
              {editingId ? "Save changes" : "Add order"}
            </button>
            {editingId && (
              <button className="ss-btn ss-btn-ghost" onClick={cancelEdit}>Cancel</button>
            )}
          </div>
        </div>

        {/* LIST */}
        {loading ? (
          <div className="ss-empty">Loading…</div>
        ) : grouped.length === 0 ? (
          <div className="ss-card ss-empty">
            <div className="big">No orders yet</div>
            <div>Add the first one above and it'll show up here, sorted by date.</div>
          </div>
        ) : (
          grouped.map(({ date, items }) => {
            const active = items.filter((o) => o.status !== "Done").length;
            const cap = capInfo(active);
            const isPast = date < today;
            const isToday = date === today;
            const isTomorrow = date === tomorrow;
            return (
              <div className="ss-day" key={date}>
                <div className="ss-day-head">
                  <span className="ss-day-name">
                    {fmtLong(date)}
                    {isToday && <span className="tag">Today</span>}
                    {isTomorrow && <span className="tag" style={{ background: '#D9982E' }}>Tomorrow</span>}
                    {isPast && active > 0 && <span className="tag past">Past due</span>}
                  </span>
                  <span className={`ss-pill lv-${cap.level}`}>
                    <span className="ss-dot" /> {cap.label}
                  </span>
                </div>
                <div className="ss-card">
                  {items.map((o) => (
                    <div
                      className={`ss-order ${o.status === "Done" ? "done" : ""}`}
                      key={o.id}
                      style={{ animation: 'popIn 0.25s ease forwards', cursor: 'pointer' }}
                      onClick={() => {
                        setViewOrder(o)
                        loadOrderSupplies(o.id)
                        loadCakeBuilds(o)
                        // fetch item photos
                        const itemIds = o.items.map(it => it.id).filter(Boolean)
                        if (itemIds.length > 0) {
                          supabase.from('order_item_photos').select('*').in('order_item_id', itemIds).then(({ data }) => {
                            if (data) {
                              const grouped = {}
                              data.forEach(p => {
                                if (!grouped[p.order_item_id]) grouped[p.order_item_id] = []
                                grouped[p.order_item_id].push(p)
                              })
                              setViewOrderItemPhotos(grouped)
                            }
                          })
                        } else {
                          setViewOrderItemPhotos({})
                        }
                        // check for linked project
                        supabase.from('projects').select('*').eq('order_id', o.id).maybeSingle().then(({ data }) => {
                          setViewOrderProject(data || null)
                        })
                      }}
                    >
                      {selectMode && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(o.id)}
                          onChange={() => toggleSelect(o.id)}
                          onClick={e => e.stopPropagation()}
                          style={{ width: 20, height: 20, marginTop: 6, flexShrink: 0 }}
                        />
                      )}
                      <div className="qty">{o.items.reduce((sum, it) => sum + it.quantity, 0)}×</div>
                      <div className="body">
                        <div className="item">{itemSummary(o) || "—"}</div>
                        <div className="who">
                          {o.customer || "—"}{o.contact ? ` · ${o.contact}` : ""}
                        </div>
                        {o.notes && <div className="notes">{o.notes}</div>}
                      </div>
                      <div className="rowend" onClick={e => e.stopPropagation()}>
                        <button className={`ss-status st-${o.status}`}
                          onClick={() => cycleStatus(o.id)} title="Tap to change">
                          {o.status}
                        </button>
                        <button className="ss-status" style={{ background: o.paid ? '#EEF4E7' : '#F4E9D8', color: o.paid ? '#46612F' : 'var(--ink-soft)' }} onClick={() => togglePaid(o.id)} title="Toggle paid">
                          {o.paid ? 'Paid' : 'Unpaid'}
                        </button>
                        <button className="ss-icon" onClick={() => duplicateOrder(o)} title="Duplicate">⧉</button>
                        <button className="ss-icon" onClick={() => startEdit(o)} title="Edit">✎</button>
                        <button className="ss-icon" onClick={() => remove(o.id)} title="Delete">✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}