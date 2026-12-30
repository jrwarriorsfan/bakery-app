import React, { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from './supabase'
import { kept, useKeep } from './kept.js'
import { fetchOrders, readPages, deletedIds } from './orders.js'
import { recentStart } from './recent.js'
import { shrinkPhoto } from './photo.js'
import CakeBuilder from './CakeBuilder.jsx'
import IconOrders from './assets/icons/IconOrders.jsx'
import Icon from './Icon.jsx'
import Allergy from './Allergy.jsx'
import Connections from './Connections.jsx'
import ItemPhotos from './ItemPhotos.jsx'
import Notebook from './Notebook.jsx'
import { growFrom, glide } from './motion.js'
import { NewCustomer } from './CustomerForm.jsx'
import { fetchItemPhotos, copyItemPhotos } from './orderPhotos.js'
import CustomerMessage from './CustomerMessage.jsx'
import { dialable } from './social.js'
import { withTime } from './pickup.js'
import ShoppingList from './ShoppingList.jsx'
import { payLabel, isPaidInFull, paidOnFor } from './payment.js'
import CakeSketch from './CakeSketch.jsx'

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
  flavor: "",
  done: false,
  subcategory_id: null, 
  option_id: null, 
  cake_build_id: null, 
  cake_build_summary: null, 
  notes: "",
  photos: [] // staged photos: { preview, file } for new, { preview, id } for existing
})

// database row -> the shape this page uses
const toOrder = (o) => ({
  id: o.id,
  customer: o.customer_name,
  contact: o.contact,
  customer_id: o.customer_id,
  dueDate: o.due_date,
  pickupTime: o.pickup_time,
  customerMessage: o.customer_message,
  notes: o.notes,
  status: o.status,
  paid: o.paid,
  paidOn: o.paid_on,
  price: o.price,
  amountPaid: o.amount_paid,
  inspiration_photo_url: o.inspiration_photo_url,
  createdAt: new Date(o.created_at).getTime(),
  items: o.items,
})

// days in date order, each with its orders; search matches customer or any item name
const groupByDay = (list, search) => {
  const map = {};
  list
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
}

// ---- component -----------------------------------------------------------
export default function SweetSchedule({ pendingOrderView, onOrderViewed }) {
  const [orders, setOrders] = useState(() => kept.orders ?? kept.orderRows?.map(toOrder) ?? []); // each order has .items: []
  const [settings, setSettings] = useState(kept.ordersSettings ?? DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(orders.length === 0);
  const [editingId, setEditingId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [customers, setCustomers] = useState(kept.customers ?? []);
  const [recipes, setRecipes] = useState(kept.recipes ?? []);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState(null); // { text, action?: { label, run } }
  const toastTimer = useRef(null)
  const showToast = (text, action = null, ms = 2500) => {
    clearTimeout(toastTimer.current)
    setToast({ text, action })
    toastTimer.current = setTimeout(() => setToast(null), ms)
  }
  const pendingDelete = useRef(null) // { order, timer }: gone from the screen, not yet from the database
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [viewOrder, setViewOrder] = useState(null);
  const [viewPhoto, setViewPhoto] = useState(null);
  const [orderSupplies, setOrderSupplies] = useState([]);
  const [subcategories, setSubcategories] = useState(kept.subcategories ?? [])
  const [subcategoryOptions, setSubcategoryOptions] = useState(kept.subcategoryOptions ?? [])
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
  const [shopOrders, setShopOrders] = useState(null) // orders on the open shopping list
  const [calendarMonth, setCalendarMonth] = useState(new Date())
  const [monthTurn, setMonthTurn] = useState('') // which way the new month slides in
  const [calendarSelectedDay, setCalendarSelectedDay] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [extras, setExtras] = useState({}) // which optional fields (phone, notes, photo, supplies) are open
  const [showDone, setShowDone] = useState(false)
  const [view, setView] = useState(() => { try { return localStorage.getItem('orders-view') || 'cards' } catch { return 'cards' } })
  const [headMenu, setHeadMenu] = useState(false)

  const openOrderId = useRef(null)
  const [savingPhoto, setSavingPhoto] = useState(false)

  const [supplyRows, setSupplyRows] = useState([{ supply_name: '', quantity: '' }]);

  const blankForm = () => ({
    customer: "",
    contact: "",
    customer_id: null,
    dueDate: todayStr(),
    pickupTime: "",
    customerMessage: "",
    notes: "",
    status: "New",
    paid: false,
    price: "",
    amountPaid: "",
    inspiration_photo_url: null,
  });
  const [form, setForm] = useState(blankForm());
  const [itemRows, setItemRows] = useState([blankItemRow()]);

  // ---- load orders + their items ----
  // Starts with unfinished and recent orders. Search, older calendar months, the PDF and
  // links to an old order call loadAll, and reloads then keep the full list.
  const wantAll = useRef(false)
  const loadRun = useRef(0)
  const [older, setOlder] = useState('no') // 'no' | 'loading' | 'loaded'

  // returns the loaded orders, or null if loading failed
  const loadOrders = async () => {
    const run = ++loadRun.current // if a newer load starts, this one's result is not shown
    try {
      let all = wantAll.current
      let { data: ordersData, error } = await fetchOrders(all)
      if (!error && ordersData.length === 0 && !all) { // nothing recent: show whatever there is
        all = wantAll.current = true
        ;({ data: ordersData, error } = await fetchOrders(true))
      }
      if (error) throw error

      const mapped = ordersData.map(toOrder)
      if (run === loadRun.current) {
        setOrders(mapped)
        if (all) setOlder('loaded')
      }
      return mapped
    } catch (e) {
      if (run === loadRun.current && older !== 'loaded') { wantAll.current = false; setOlder('no') } // so it can be tried again
      alert("Couldn't load orders. Check your connection and refresh.\n\n" + (e.message || e))
      return null
    } finally {
      if (run === loadRun.current) setLoading(false)
    }
  }

  const loadAll = () => {
    if (wantAll.current) return
    wantAll.current = true
    setOlder('loading')
    return loadOrders()
  }

  useKeep({ orders, ordersSettings: settings, customers, recipes, subcategories, subcategoryOptions })

  useEffect(() => { loadOrders() }, [])

  useEffect(() => {
    supabase.from('customers').select('*').order('name').then(({ data, error }) => {
      if (error) alert("Couldn't load customers, so allergy warnings won't show. Please refresh.\n\n" + error.message)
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
      const { data: { session } } = await supabase.auth.getSession() // saved on the device, no request
      if (!session) return
      const { user } = session
      const { data } = await supabase.from('settings').select('*').eq('user_id', user.id).single()
      if (data) setSettings({ bakerName: data.baker_name || '', dailyCapacity: data.daily_capacity || 3 })
    })()
  }, [])

  useEffect(() => {
    if (pendingOrderView && orders.length > 0) {
      const order = orders.find(o => o.id === pendingOrderView)
      if (order) {
        openOrderView(order)
        onOrderViewed()
      } else loadAll()
    }
  }, [pendingOrderView, orders])

  // ---- capacity helpers (count orders, not items) ----
  const activeCountForDate = (date, excludeId = null) =>
    orders.filter((o) => o.dueDate === date && o.status !== "Done" && o.id !== excludeId).length;

  const capInfo = (count) => {
    const cap = Math.max(1, settings.dailyCapacity);
    if (count >= cap) return { level: "full", label: `${count} of ${cap} booked · full` };
    if (count >= cap - 1) return { level: "filling", label: `${count} of ${cap} booked` };
    return { level: "open", label: `${count} of ${cap} booked` };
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
    showToast('Project linked')
  }

  const unlinkProject = async () => {
    await supabase.from('projects').update({ order_id: null }).eq('id', viewOrderProject.id)
    setViewOrderProject(null)
    showToast('Project unlinked')
  }

  // open the order details: supplies, cake designs, item photos and any linked project
  const openOrderView = (o) => {
    openOrderId.current = o.id
    setViewOrder(o)
    loadOrderSupplies(o.id)
    loadCakeBuilds(o)
    setViewOrderItemPhotos({})
    fetchItemPhotos(o.items).then(setViewOrderItemPhotos)
    setViewOrderProject(undefined) // not known yet, so no final photo button that could make a second project
    supabase.from('projects').select('*').eq('order_id', o.id).order('created_at').limit(1).then(({ data }) => setViewOrderProject(data?.[0] || null))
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

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  // after marking orders done: offer to add the first one that isn't in her projects yet
  const offerProject = async (done) => {
    const { data } = await supabase.from('projects').select('order_id').in('order_id', done.map(o => o.id))
    const order = done.find(o => !data?.some(p => p.order_id === o.id))
    if (!order) return
    setPortfolioOrder(order)
    setPortfolioProjectName(order.customer || '')
    setShowPortfolioPrompt(true)
  }

  const markSelectedDone = async () => {
    if (selectedIds.length === 0) return
    const { error } = await supabase.from('orders').update({ status: 'Done' }).in('id', selectedIds)
    if (!error) {
      glide(() => setOrders(prev => prev.map(o => selectedIds.includes(o.id) ? { ...o, status: 'Done' } : o)))
      offerProject(orders.filter(o => selectedIds.includes(o.id)))
      setSelectedIds([])
      setSelectMode(false)
      showToast(`${selectedIds.length} order${selectedIds.length > 1 ? 's' : ''} marked done`)
    }
  }

  // returns the photo's public link, or null after showing why it failed
  const uploadProjectPhoto = async (original) => {
    const photo = await shrinkPhoto(original)
    const ext = photo.name.split('.').pop()
    const fileName = `project-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
    const { error } = await supabase.storage.from('project-photos').upload(fileName, photo)
    if (error) { alert("Couldn't upload the photo, so it wasn't added to your projects. Please try again.\n\n" + error.message); return null }
    return supabase.storage.from('project-photos').getPublicUrl(fileName).data.publicUrl
  }

  // a photo of the finished order: fills in its linked project, or makes one
  const addFinalPhoto = async (file) => {
    const order = viewOrder, project = viewOrderProject
    setSavingPhoto(true)
    const photo_url = await uploadProjectPhoto(file)
    if (photo_url) {
      const { data, error } = await (project
        ? supabase.from('projects').update({ photo_url }).eq('id', project.id)
        : supabase.from('projects').insert({
            item_name: order.items.map(it => it.item_name).join(', ') || order.customer || 'Order',
            customer_name: order.customer || '',
            project_date: order.dueDate || todayStr(),
            photo_url,
            order_id: order.id,
          })).select().single()
      if (error) alert("Couldn't add the photo to your projects: " + error.message)
      else {
        if (openOrderId.current === order.id) setViewOrderProject(data) // she may have opened another order meanwhile
        showToast('Final photo added')
      }
    }
    setSavingPhoto(false)
  }

  const savePortfolioProject = async () => {
    if (!portfolioOrder) return
    let photo_url = null

    if (portfolioPhoto) {
      photo_url = await uploadProjectPhoto(portfolioPhoto)
      if (!photo_url) return
    }

    const { error } = await supabase.from('projects').insert({
      item_name: portfolioProjectName,
      customer_name: portfolioOrder.customer || '',
      project_date: portfolioOrder.dueDate || todayStr(),
      photo_url,
      order_id: portfolioOrder.id,
    })
    if (error) { alert("Couldn't add it to your projects: " + error.message); return }

    setShowPortfolioPrompt(false)
    setPortfolioOrder(null)
    setPortfolioPhoto(null)
    setPortfolioPhotoPreview(null)
    setPortfolioProjectName('')
    showToast('Added to portfolio')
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

  const turnMonth = (by) => {
    const month = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + by, 1)
    setMonthTurn(by > 0 ? 'month-next' : 'month-prev')
    setCalendarMonth(month)
    if (toKey(month) < recentStart()) loadAll()
  }

  const ordersByDate = (date) => {
    const dateStr = toKey(date)
    return orders.filter(o => o.dueDate === dateStr)
  }

  // ---- submit (create or update order + items + supplies) ----
  const submit = async () => {
    const validItems = itemRows.filter(r => r.item_name.trim())
    if (validItems.length === 0) return

    const paid = isPaidInFull(form.price, form.amountPaid, form.paid)
    const orderPayload = {
      customer_name: form.customer,
      contact: form.contact,
      customer_id: form.customer_id || null,
      due_date: form.dueDate,
      pickup_time: form.pickupTime || null,
      customer_message: form.customerMessage.trim() || null,
      notes: form.notes,
      status: form.status || 'New',
      paid,
      paid_on: paidOnFor(paid, orders.find(o => o.id === editingId), todayStr()),
      price: form.price ? Number(form.price) : null,
      amount_paid: form.amountPaid === '' || form.amountPaid == null ? null : Number(form.amountPaid),
      inspiration_photo_url: form.inspiration_photo_url || null,
    }

    let orderId = editingId

    if (editingId) {
      const { error } = await supabase.from('orders').update(orderPayload).eq('id', editingId)
      if (error) { alert("Couldn't save the order: " + error.message); return }
    } else {
      const { data, error } = await supabase.from('orders').insert(orderPayload).select().single()
      if (error) { alert("Couldn't save the order: " + error.message); return }
      orderId = data.id
    }

    // Add the new rows before removing the old ones, so a failed save never leaves an order empty.
    // afterInsert runs while the old rows still exist (used to carry item photos over).
    const saveChildRows = async (table, rows, afterInsert) => {
      let keepIds = []
      if (rows.length > 0) {
        const { data, error } = await supabase.from(table).insert(rows).select('id')
        if (error) return error
        keepIds = data.map(r => r.id)
        if (afterInsert) await afterInsert(data)
      }
      if (!editingId) return null
      let oldRows = supabase.from(table).delete().eq('order_id', orderId)
      if (keepIds.length > 0) oldRows = oldRows.not('id', 'in', `(${keepIds.join(',')})`)
      return (await oldRows).error
    }

    // item photos: copy the ones kept from the old item rows, upload the newly staged ones
    let failedPhotos = 0
    const attachItemPhotos = async (newItems) => {
      const oldItemIds = validItems.map(r => r.id).filter(Boolean)
      const { data: oldPhotos } = oldItemIds.length > 0
        ? await supabase.from('order_item_photos').select('*').in('order_item_id', oldItemIds)
        : { data: [] }
      for (let i = 0; i < newItems.length; i++) {
        const row = validItems[i]
        const keptIds = (row.photos || []).filter(p => p.id).map(p => p.id)
        for (const p of (oldPhotos || []).filter(p => keptIds.includes(p.id))) {
          await supabase.from('order_item_photos').insert({ order_item_id: newItems[i].id, photo_url: p.photo_url })
        }
        for (const photo of (row.photos || []).filter(p => p.file)) {
          const file = await shrinkPhoto(photo.file)
          const ext = file.name.split('.').pop()
          const fileName = `item-${newItems[i].id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
          const { error: uploadError } = await supabase.storage.from('order-photos').upload(fileName, file)
          if (uploadError) { failedPhotos++; continue }
          const { data } = supabase.storage.from('order-photos').getPublicUrl(fileName)
          await supabase.from('order_item_photos').insert({ order_item_id: newItems[i].id, photo_url: data.publicUrl })
        }
      }
    }

    const itemsError = await saveChildRows('order_items',
      validItems.map(r => ({
        order_id: orderId,
        item_name: r.item_name,
        quantity: r.quantity || 1,
        recipe_id: r.recipe_id || null,
        subcategory_id: r.subcategory_id || null,
        option_id: r.option_id || null,
        cake_build_id: r.cake_build_id || null,
        flavor: r.flavor.trim() || null,
        done: !!r.done,
        notes: r.notes || null,
      })),
      attachItemPhotos
    )
    if (failedPhotos > 0) alert(`${failedPhotos} photo${failedPhotos > 1 ? 's' : ''} didn't upload. Open the order and add ${failedPhotos > 1 ? 'them' : 'it'} again.`)
    const validSupplies = supplyRows.filter(s => s.supply_name.trim())
    const suppliesError = await saveChildRows('order_supplies',
      validSupplies.map(s => ({ order_id: orderId, supply_name: s.supply_name, quantity: s.quantity }))
    )
    if (itemsError || suppliesError) {
      alert("The order saved, but its items or supplies didn't. Please check it and save again.\n\n" + (itemsError || suppliesError).message)
      setEditingId(orderId) // a retry updates this order instead of creating a duplicate
      await loadOrders()
      return
    }

    await loadOrders()
    showToast(editingId ? 'Order updated' : 'Order added')

    setFormOpen(false)
    setExtras({})
    setEditingId(null)
    setForm(blankForm())
    setItemRows([blankItemRow()])
    setSupplyRows([{ supply_name: '', quantity: '' }])
  }

  const startEdit = async (o) => {
    setEditingId(o.id)
    setForm({
      customer: o.customer,
      contact: o.contact,
      customer_id: o.customer_id || null,
      dueDate: o.dueDate,
      pickupTime: o.pickupTime?.slice(0, 5) || "", // the time box wants 16:30, the database gives 16:30:00
      customerMessage: o.customerMessage || "",
      notes: o.notes,
      status: o.status,
      paid: o.paid,
      price: o.price || "",
      amountPaid: o.amountPaid ?? "",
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
            cake_build_summary: it.cake_build_id ? 'Custom cake design' : null,
            flavor: it.flavor || "",
            done: !!it.done, // saving an edit makes new rows, so the tick has to come along
            notes: it.notes || "",
            photos: (photoData || [])
              .filter(p => p.order_item_id === it.id)
              .map(p => ({ preview: p.photo_url, id: p.id }))
          }))
        : [blankItemRow()]
    )
    const { data } = await supabase.from('order_supplies').select('*').eq('order_id', o.id)
    setSupplyRows(data && data.length > 0 ? data.map(s => ({ supply_name: s.supply_name, quantity: s.quantity || '' })) : [{ supply_name: '', quantity: '' }])
    document.getElementById("ss-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

  const cancelEdit = () => {
    setShowQuickAdd(false)
    setFormOpen(false)
    setExtras({})
    setEditingId(null)
    setForm(blankForm())
    setItemRows([blankItemRow()])
    setSupplyRows([{ supply_name: '', quantity: '' }])
  };

  // the real delete, run once the undo window has passed
  const deleteForGood = async (order) => {
    await supabase.from('order_items').delete().eq('order_id', order.id)
    await supabase.from('order_supplies').delete().eq('order_id', order.id)
    const { error } = await supabase.from('orders').delete().eq('id', order.id)
    if (error) {
      alert("Couldn't delete the order: " + error.message)
      deletedIds.delete(order.id)
      setOrders(prev => [...prev, order])
    }
  }

  // hide the order now, delete it after 5 seconds unless Undo is tapped
  const remove = (id) => {
    const order = orders.find(o => o.id === id)
    if (!order) return
    if (pendingDelete.current) { // a second delete finishes the first one right away
      clearTimeout(pendingDelete.current.timer)
      deleteForGood(pendingDelete.current.order)
    }
    deletedIds.add(id)
    glide(() => setOrders(prev => prev.filter(o => o.id !== id)))
    const timer = setTimeout(() => { pendingDelete.current = null; deleteForGood(order) }, 5000)
    pendingDelete.current = { order, timer }
    showToast('Order deleted', {
      label: 'Undo',
      run: () => {
        clearTimeout(timer)
        pendingDelete.current = null
        deletedIds.delete(id)
        glide(() => setOrders(prev => [...prev, order]))
        showToast('Order restored')
      },
    }, 5000)
  }

  // opens Messages with the customer's number and a pickup note filled in
  const allergiesFor = (o) => customers.find(c => c.id === o.customer_id)?.allergies || ''
  const phoneFor = (o) => o.contact || customers.find(c => c.id === o.customer_id)?.phone || ''
  const pickupText = (o, confirm = false) => {
    const first = (o.customer || '').split(' ')[0]
    const what = o.items.map(it => `${it.quantity > 1 ? it.quantity + ' ' : ''}${it.item_name}`).join(', ')
    const body = `Hi${first ? ' ' + first : ''}, your order${what ? ` (${what})` : ''} is ${confirm ? `set for pickup ${withTime(fmtLong(o.dueDate), o.pickupTime)}` : 'ready for pickup'}. Thank you, ${settings.bakerName || 'Baking Up Joy'}`
    return `sms:${dialable(phoneFor(o))}?&body=${encodeURIComponent(body)}`
  }

  const pickView = (v) => {
    setView(v)
    try { localStorage.setItem('orders-view', v) } catch { /* private browsing: still works until reload */ }
  }

  // ticks an item off (or back on) right away; a failed save puts it back
  const tickItem = async (orderId, item) => {
    const mark = (done) => setOrders(prev => prev.map(o => o.id === orderId ? { ...o, items: o.items.map(it => it.id === item.id ? { ...it, done } : it) } : o))
    mark(!item.done)
    const { error } = await supabase.from('order_items').update({ done: !item.done }).eq('id', item.id)
    if (error) { mark(!!item.done); alert("Couldn't save that tick: " + error.message) }
  }

  // finishes an order from the notebook and marks it paid; Undo puts it back to what it was, deposit included
  const finishOrder = async (order) => {
    const save = async (change) => {
      const { error } = await supabase.from('orders').update(change).eq('id', order.id)
      if (error) { alert("Couldn't update the order: " + error.message); return false }
      glide(() => setOrders(prev => prev.map(o => o.id === order.id ? { ...o, status: change.status, paid: change.paid, paidOn: change.paid_on, amountPaid: change.amount_paid } : o)))
      return true
    }
    const before = { status: order.status, paid: order.paid, paid_on: order.paidOn ?? null, amount_paid: order.amountPaid ?? null }
    const paid = order.paid ? {} : { paid: true, paid_on: todayStr(), amount_paid: order.price ?? order.amountPaid ?? null }
    if (!await save({ ...before, ...paid, status: 'Done' })) return
    showToast(order.paid ? 'Order marked done' : 'Paid and done', { label: 'Undo', run: async () => { if (await save(before)) { setShowPortfolioPrompt(false); showToast('Order is back on the list') } } }, 5000)
    offerProject([order])
  }

  const cycleStatus = async (id) => {
    const order = orders.find(o => o.id === id)
    const cycle = ['New', 'Confirmed', 'Baking', 'Done']
    const next = cycle[(cycle.indexOf(order.status) + 1) % cycle.length]
    await supabase.from('orders').update({ status: next }).eq('id', id)
    glide(() => setOrders(prev => prev.map(o => o.id === id ? { ...o, status: next } : o)))
    if (next === 'Done') offerProject([order])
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
        amount_paid: null,
        price: order.price,
        inspiration_photo_url: order.inspiration_photo_url,
      })
      .select()
      .single()
    if (error) { alert("Couldn't duplicate the order: " + error.message); return }

    // copy items
    if (order.items.length > 0) {
      const { data: newItems } = await supabase.from('order_items').insert(
        order.items.map(it => ({
          order_id: newOrder.id,
          item_name: it.item_name,
          quantity: it.quantity,
          recipe_id: it.recipe_id,
          subcategory_id: it.subcategory_id,
          option_id: it.option_id,
          cake_build_id: it.cake_build_id, // reuse the same cake build, doesn't need duplicating since it's read-only history
          flavor: it.flavor,
          notes: it.notes,
        }))
      ).select('id')
      if (newItems) await copyItemPhotos(order.items, newItems)
    }

    // copy supplies
    const { data: supplies } = await supabase.from('order_supplies').select('*').eq('order_id', order.id)
    if (supplies && supplies.length > 0) {
      await supabase.from('order_supplies').insert(
        supplies.map(s => ({ order_id: newOrder.id, supply_name: s.supply_name, quantity: s.quantity }))
      )
    }

    await loadOrders()
    showToast('Order duplicated')
  }

  // tap the badge: anything owed -> paid in full; paid -> back to unpaid
  const togglePaid = async (id) => {
    const order = orders.find(o => o.id === id)
    const change = order.paid ? { paid: false, paid_on: null, amount_paid: null } : { paid: true, paid_on: todayStr(), amount_paid: order.price ?? null }
    const { error } = await supabase.from('orders').update(change).eq('id', id)
    if (error) { alert("Couldn't update the payment: " + error.message); return }
    setOrders(prev => prev.map(o => o.id === id ? { ...o, paid: change.paid, paidOn: change.paid_on, amountPaid: change.amount_paid } : o))
  }

  // ---- grouping + search ----
  const grouped = useMemo(() => groupByDay(orders, search), [orders, search]);

  const today = todayStr();
  const tomorrow = toKey(new Date(new Date().setDate(new Date().getDate() + 1)));
  const weekEnd = toKey(new Date(new Date().setDate(new Date().getDate() + 6)));

  // Split the date groups into sections: active this week (incl. past due), active later, and done.
  const sections = useMemo(() => {
    const pick = (keep) => grouped
      .map(g => ({ date: g.date, items: g.items.filter(keep) }))
      .filter(g => g.items.length > 0)
    const active = pick(o => o.status !== 'Done')
    return {
      week: active.filter(g => g.date <= weekEnd),
      later: active.filter(g => g.date > weekEnd),
      done: pick(o => o.status === 'Done').reverse(), // most recent first
    }
  }, [grouped, weekEnd]);
  const shownView = selectMode ? 'cards' : view // picking orders happens on the cards
  const countOf = (groups) => groups.reduce((n, g) => n + g.items.length, 0)

  // ---- progressive form: each step opens once the one before it is filled ----
  const showForm = formOpen || !!editingId
  const hasCustomer = !!(form.customer_id || form.customer || editingId)
  const validItemRows = itemRows.filter(r => r.item_name.trim())
  const stage = !hasCustomer ? 1 : (validItemRows.length === 0 && !editingId) ? 2 : 3
  const extraHasData = {
    phone: !!form.contact,
    notes: !!form.notes,
    supplies: supplyRows.some(s => s.supply_name.trim()),
  }
  const extraOn = (key) => extras[key] ?? extraHasData[key]
  const formSummary = [
    form.customer?.split(' ')[0],
    validItemRows.length ? `${validItemRows[0].quantity || 1}× ${validItemRows[0].item_name}${validItemRows.length > 1 ? ` +${validItemRows.length - 1}` : ''}` : '',
    form.dueDate ? parseKey(form.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '',
    form.price ? `$${Number(form.price).toFixed(2)}` : '',
  ].filter(Boolean).join(' · ')

  const itemSummary = (order) =>
    order.items.map(it => {
      const sub = subcategories.find(s => s.id === it.subcategory_id)
      const opt = subcategoryOptions.find(o => o.id === it.option_id)
      const tag = [it.flavor, sub?.name, opt?.label].filter(Boolean).join(' · ')
      return `${it.quantity}× ${it.item_name}${tag ? ` (${tag})` : ''}`
    }).join(', ')

  // ---- PDF export ----
  const exportPDF = async () => {
    const list = older === 'loaded' ? orders : await (wantAll.current ? loadOrders() : loadAll())
    if (!list) return // the load already showed why
    const allBuildIds = list.flatMap(o => o.items.map(it => it.cake_build_id)).filter(Boolean)
    let exportCakeBuilds = {}
    if (allBuildIds.length > 0) {
      // read them all: a long history has too many ids to list in one request
      const [{ data: builds }, { data: tiers }] = await Promise.all([
        readPages(() => supabase.from('cake_builds').select('*').order('id')),
        readPages(() => supabase.from('cake_tiers').select('*').order('build_id').order('tier_order')),
      ])
      allBuildIds.forEach(id => {
        const build = builds?.find(b => b.id === id)
        const buildTiers = tiers?.filter(t => t.build_id === id) || []
        if (build) exportCakeBuilds[id] = { ...build, tiers: buildTiers }
      })
    }
    
      const { default: jsPDF } = await import('jspdf') // loaded only when exporting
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

      groupByDay(list, search).forEach(({ date, items }) => {
        checkPage(2)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(13)
        doc.text(fmtLong(date), 14, y)
        y += 6

        items.forEach(o => {
          checkPage(2)
          doc.setFont('helvetica', 'bold')
          doc.setFontSize(11)
          doc.text(withTime(o.customer || 'Unknown', o.pickupTime, ' - '), 18, y)
          y += 5
          if (allergiesFor(o).trim()) {
            const lines = doc.splitTextToSize(`ALLERGIES: ${allergiesFor(o)}`, 170)
            checkPage(lines.length)
            doc.text(lines, 20, y)
            y += lines.length * 5
          }

          o.items.forEach(it => {
            checkPage(1)
            const sub = subcategories.find(s => s.id === it.subcategory_id)
            const opt = subcategoryOptions.find(opt => opt.id === it.option_id)
            const tag = [it.flavor, sub?.name, opt?.label].filter(Boolean).join(' · ')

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
          doc.text(`  ${o.status} · ${payLabel(o)}${o.price ? ` · $${Number(o.price).toFixed(2)}` : ''}`, 20, y)
          y += 7
        })
        y += 4
      })

      doc.save(`orders-${today}.pdf`)
    }

  // One day of orders; used by the This week, Coming up and Done sections.
  const renderDay = ({ date, items }) => {
    const active = items.filter((o) => o.status !== "Done").length;
    const cap = capInfo(active);
    const isPast = date < today;
    return (
      <div className="ss-day" key={date} data-glide={`day ${date} ${items[0].status === 'Done'}`}>
        <div className="ss-day-head">
          <span className="ss-day-name">
            {fmtLong(date)}
            {date === today && <span className="tag">Today</span>}
            {date === tomorrow && <span className="tag" style={{ background: 'var(--gold)' }}>Tomorrow</span>}
            {isPast && active > 0 && <span className="tag past">Past due</span>}
          </span>
          {active > 0 && !isPast && (
            <span className={`ss-pill lv-${cap.level}`}>
              <span className="ss-dot" /> {cap.label}
            </span>
          )}
        </div>
        <div className="ss-card">
          {items.map((o) => (
            <div
              className={`ss-order ${o.status === "Done" ? "done" : ""}`}
              key={o.id}
              data-glide={`order ${o.id}`}
              data-grow
              onClick={() => selectMode ? toggleSelect(o.id) : openOrderView(o)}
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
                  {withTime(o.customer || "—", o.pickupTime, ' · ')}{o.contact ? ` · ${o.contact}` : ""}
                </div>
                <Allergy text={allergiesFor(o)} />
                {o.notes && <div className="notes">{o.notes}</div>}
              </div>
              <div className="rowend" onClick={e => e.stopPropagation()}>
                <button className={`ss-status st-${o.status}`}
                  onClick={() => cycleStatus(o.id)} title="Tap to change">
                  {o.status === "Done" && <svg className="pencil-check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7" /></svg>}
                  {o.status}
                </button>
                <button className="ss-status" style={{ background: o.paid ? '#EEF4E7' : '#F4E9D8', color: o.paid ? '#46612F' : 'var(--ink-soft)' }} onClick={() => togglePaid(o.id)} title={o.paid ? 'Tap to mark unpaid' : 'Tap to mark paid in full'}>
                  {payLabel(o)}
                </button>
                {phoneFor(o) && <a className="ss-icon" href={pickupText(o)} title="Text ready for pickup" aria-label="Text customer that the order is ready"><Icon name="message" /></a>}
                <button className="ss-icon" onClick={() => duplicateOrder(o)} title="Duplicate" aria-label="Duplicate order"><Icon name="copy" /></button>
                <button className="ss-icon" onClick={() => startEdit(o)} title="Edit" aria-label="Edit order"><Icon name="edit" /></button>
                <button className="ss-icon danger" onClick={() => remove(o.id)} title="Delete" aria-label="Delete order"><Icon name="trash" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="ss-root">
      <style>{`

        .ss-root{
          --terra:var(--accent); --amber:var(--gold);
          font-family:var(--font-ui); color:var(--ink);
          background:var(--paper);
          min-height:100%; width:100%; padding:22px 16px 60px; box-sizing:border-box;
        }
        .ss-wrap{max-width:760px;width:100%;margin:0 auto;box-sizing:border-box;}
        .ss-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:4px;}
        .ss-title{font-family:var(--font-title);font-weight:700;font-size:44px;line-height:1;margin:0;}
        .ss-title .em{font-style:italic;color:var(--accent);}
        .ss-sub{color:var(--ink-soft);font-size:14px;margin:6px 0 18px;}
        .ss-gear{border:1px solid var(--line);background:var(--card);border-radius:50px;
          padding:8px 14px;font-size:13px;font-weight:600;color:var(--ink-soft);cursor:pointer;
          font-family:inherit;white-space:nowrap;}
        .ss-gear:hover{color:var(--ink);border-color:var(--accent);}
        .ss-search{width:100%;box-sizing:border-box;font-family:inherit;font-size:15px;border:1px solid var(--line);
          border-radius:12px;padding:10px 14px;outline:none;background:var(--card);color:var(--ink);margin-bottom:18px;}
        .ss-card{background:var(--card);border:1px solid var(--line);border-radius:18px;
          box-shadow:0 8px 24px -16px var(--shadow);}
        .ss-form{padding:18px;margin-bottom:26px;}
        .ss-form h2{font-family:var(--font-title);font-weight:700;font-size:26px;margin:0 0 14px;}
        .ss-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
        .ss-field{display:flex;flex-direction:column;gap:5px;min-width:0;}
        .ss-field.full{grid-column:1 / -1;}
        .ss-field label{font-size:13px;font-weight:500;color:var(--ink-soft);}
        .ss-new{width:100%;display:flex;align-items:center;gap:12px;padding:16px 20px;margin-bottom:28px;
          font-family:inherit;font-size:15px;font-weight:600;color:var(--ink);cursor:pointer;text-align:left;
          transition:border-color 150ms var(--ease);}
        .ss-new:hover{border-color:var(--accent);}
        .ss-new:active{transform:scale(.99);}
        .ss-new .plus{width:32px;height:32px;border-radius:8px;background:var(--accent);color:#fff;
          display:flex;align-items:center;justify-content:center;flex:none;}
        .ss-form-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;}
        .ss-form-head h2{margin:0;}
        .ss-form{animation:ssIn 300ms var(--ease);}
        .ss-step{display:grid;grid-template-rows:0fr;opacity:0;transform:translateY(-6px);
          transition:grid-template-rows 360ms var(--ease),opacity 240ms var(--ease),transform 360ms var(--ease);}
        .ss-step>div{overflow:hidden;min-height:0;padding:3px;margin:-3px;}
        .ss-step.on{grid-template-rows:1fr;opacity:1;transform:none;}
        .ss-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;}
        .ss-chip{display:inline-flex;align-items:center;gap:6px;font-family:inherit;font-size:13px;color:var(--ink-soft);
          background:transparent;border:1px solid var(--line);border-radius:8px;padding:6px 10px;cursor:pointer;
          transition:background-color 150ms var(--ease),color 150ms var(--ease),border-color 150ms var(--ease);}
        .ss-chip:hover{color:var(--ink);}
        .ss-chip.on{background:var(--paper);color:var(--ink);border-color:var(--accent);}
        .ss-extra{margin-top:12px;animation:ssIn 300ms var(--ease);}
        .ss-submit{display:flex;align-items:center;gap:8px;margin-top:16px;padding-top:16px;border-top:1px solid var(--line);}
        .ss-summary{flex:1;min-width:0;font-size:13px;color:var(--ink-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
        .ss-section{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:8px 4px 12px;
          width:calc(100% - 8px);background:none;border:none;padding:0;color:var(--ink);font-family:inherit;text-align:left;}
        .ss-section h2{font-family:var(--font-title);font-weight:700;font-size:30px;margin:0;line-height:1;}
        .ss-section .count{font-size:13px;color:var(--ink-soft);font-variant-numeric:tabular-nums;display:inline-flex;align-items:center;gap:4px;}
        button.ss-section{cursor:pointer;}
        button.ss-section svg{transition:transform 200ms var(--ease);}
        button.ss-section[aria-expanded="true"] svg{transform:rotate(180deg);}
        .ss-quiet{font-family:var(--font-hand);font-size:20px;color:var(--ink-soft);margin:0 4px 24px;}
        .ss-menu{position:relative;}
        .ss-menu-pop{position:absolute;right:0;top:calc(100% + 6px);background:var(--card);border:1px solid var(--line);
          border-radius:12px;box-shadow:0 8px 24px -12px var(--shadow);padding:4px;min-width:170px;z-index:5;
          animation:ssMenu 180ms var(--ease);}
        .ss-menu-pop button{display:block;width:100%;text-align:left;background:none;border:none;border-radius:8px;
          padding:8px 12px;font-family:inherit;font-size:14px;color:var(--ink);cursor:pointer;}
        .ss-menu-pop button:hover{background:var(--paper);}
        @keyframes ssIn{from{opacity:0;transform:translateY(-6px);}}
        @keyframes ssMenu{from{opacity:0;transform:translateY(-4px);}}
        @keyframes toastIn{from{opacity:0;transform:translate(-50%,12px);}}
        .ss-toast{animation:toastIn 260ms var(--ease);}
        @media (prefers-reduced-motion:reduce){
          .ss-step,.ss-chip,button.ss-section svg{transition:none;}
          .ss-form,.ss-extra,.ss-menu-pop,.ss-toast{animation:none;}
        }
        .ss-field input,.ss-field textarea,.ss-field select{
          font-family:inherit;font-size:15px;color:var(--ink);background:#fff;
          border:1px solid var(--line);border-radius:11px;padding:10px 12px;outline:none;
          width:100%;box-sizing:border-box;max-width:100%;}
        .ss-field input[type="date"]{width:100%;box-sizing:border-box;max-width:100%;min-width:0;}
        .ss-field input:focus,.ss-field textarea:focus,.ss-field select:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(90,116,70,.12);}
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
        .ss-btn-primary{background:var(--accent);color:#fff;box-shadow:0 6px 16px -8px rgba(90,116,70,.8);}
        .ss-btn-primary:hover{background:var(--accent-hover);}
        .ss-btn-ghost{background:transparent;color:var(--ink-soft);border:1px solid var(--line);}
        .ss-btn-ghost:hover{color:var(--ink);}
        .ss-day{margin-bottom:18px;}
        .ss-day-head{display:flex;align-items:center;gap:10px;margin:0 4px 8px;}
        .ss-day-name{font-family:var(--font-title);font-weight:700;font-size:24px;}
        .ss-day-name .tag{font-family:var(--font-ui);font-size:11px;font-weight:700;
          background:var(--accent);color:#fff;padding:2px 8px;border-radius:50px;margin-left:8px;vertical-align:middle;}
        .ss-day-name .tag.past{background:var(--berry);}
        .ss-pill{margin-left:auto;font-size:12px;font-weight:700;padding:4px 11px;border-radius:50px;
          display:inline-flex;align-items:center;gap:6px;}
        .ss-order{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-top:1px solid var(--line);cursor:pointer;}
        .ss-order:first-child{border-top:none;}
        .ss-order .qty{font-family:var(--font-ui);font-weight:600;font-size:15px;font-variant-numeric:tabular-nums;
          background:var(--paper);border:1px solid var(--line);border-radius:8px;min-width:34px;height:34px;display:flex;align-items:center;justify-content:center;flex:none;}
        .ss-order .body{flex:1;min-width:0;}
        .ss-order .item{font-weight:600;font-size:15px;}
        .ss-order .who{font-size:13px;color:var(--ink-soft);}
        .ss-order .notes{font-size:13px;color:var(--ink-soft);margin-top:3px;font-style:italic;}
        .ss-order .rowend{display:flex;align-items:center;gap:6px;flex:none;flex-wrap:wrap;justify-content:flex-end;max-width:170px;}        .ss-status{font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:4px;
          border:none;cursor:pointer;font-family:inherit;border-radius:50px;padding:5px 11px;
          transition:background-color 240ms var(--ease),color 240ms var(--ease),transform 120ms var(--ease);}
        .st-New{background:#FBE6E6;color:#8E2433;} .st-Confirmed{background:#E7EEF6;color:#2D4F77;}
        .st-Baking{background:#FCF0D9;color:#8A5B12;} .st-Done{background:#EEF4E7;color:#46612F;}
        .ss-icon{border:none;background:transparent;cursor:pointer;color:var(--ink-soft);padding:6px;border-radius:8px;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;transition:background-color 150ms var(--ease),color 150ms var(--ease);}
        .ss-icon.danger{margin-left:8px;}
        .ss-icon.danger:hover{color:var(--berry);}
        .ss-icon:hover{background:var(--paper);color:var(--ink);}
        .done .item,.done .who{text-decoration:line-through;opacity:.55;}
        .ss-empty{text-align:center;color:var(--ink-soft);padding:40px 20px;}
        .ss-empty .big{font-family:var(--font-hand);font-size:22px;color:var(--ink);margin-bottom:6px;}
        .ss-settings{padding:18px;margin-bottom:26px;border-style:dashed;}
        .ss-settings .row{display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap;}
        .ss-settings input{width:64px;}
        @media(max-width:520px){
          .ss-grid{grid-template-columns:1fr;}
          .ss-title{font-size:28px;}
          .ss-order{flex-wrap:wrap;}
          .ss-order .rowend{max-width:none;flex:1 0 100%;}
          .ss-item-row{flex-wrap:wrap;}
          .ss-item-row select{flex:1 1 100%;}
          .ss-item-row input.item-name{flex:1 1 100%;}
          .ss-item-row input.item-qty{flex:1 1 100%;}
        }
      `}</style>

      <div className="ss-wrap">

        {toast && (
          <div className="ss-toast" role="status" style={{
            position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)',
            background: 'var(--ink)', color: '#fff', borderRadius: 50, padding: toast.action ? '6px 6px 6px 20px' : '10px 20px',
            fontSize: 13, fontWeight: 700, zIndex: 310, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 12,
            boxShadow: '0 4px 16px rgba(0,0,0,0.2)'
          }}>
            {toast.text}
            {toast.action && (
              <button type="button" onClick={toast.action.run} style={{ background: 'rgba(255,255,255,0.14)', color: '#fff', border: 'none', borderRadius: 50, padding: '6px 14px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                {toast.action.label}
              </button>
            )}
          </div>
        )}

        {viewPhoto && (
          <div onClick={() => setViewPhoto(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.85)', zIndex: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'pointer' }}>
            <img src={viewPhoto} alt="inspiration full" style={{ maxWidth: '90%', maxHeight: '90%', borderRadius: 12, objectFit: 'contain' }} />
          </div>
        )}

        {selectMode && selectedIds.length > 0 && (
          <div style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', background: 'var(--ink)', borderRadius: 50, padding: '10px 10px 10px 18px', display: 'flex', alignItems: 'center', gap: 12, zIndex: 300, boxShadow: '0 8px 24px rgba(0,0,0,0.3)' }}>
            <span style={{ color: '#fff', fontSize: 13, fontWeight: 700 }}>{selectedIds.length} selected</span>
            <button onClick={markSelectedDone} style={{ background: 'var(--sage)', color: '#fff', border: 'none', borderRadius: 50, padding: '8px 16px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              Mark Done
            </button>
          </div>
        )}

        {showPortfolioPrompt && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div style={{ background: 'var(--card)', borderRadius: 20, padding: 24, width: '100%', maxWidth: 480 }}>
              <div style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 28, color: 'var(--ink)', marginBottom: 4 }}>Add to your projects?</div>
              <p style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink-soft)', margin: '0 0 18px' }}>save this finished cake to your projects</p>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', display: 'block', marginBottom: 6 }}>Project name</label>
                <input
                  value={portfolioProjectName}
                  onChange={e => setPortfolioProjectName(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }}
                />
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', display: 'block', marginBottom: 6 }}>Finished photo (optional)</label>
                {portfolioPhotoPreview && (
                  <img src={portfolioPhotoPreview} alt="preview" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 12, marginBottom: 8 }} />
                )}
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px dashed var(--line)', borderRadius: 9, padding: '6px 12px', fontSize: 13, color: 'var(--ink-soft)', cursor: 'pointer' }}>
                  <Icon name="camera" /> {portfolioPhotoPreview ? 'Change photo' : 'Add photo'}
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
                  style={{ flex: 1, background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 11, padding: '12px 18px', fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 20, cursor: 'pointer' }}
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
          <div onClick={() => setShowProjectPicker(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 320, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: 'var(--card)', borderRadius: 20, padding: 20, width: '100%', maxWidth: 420, maxHeight: '70vh', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 24, color: 'var(--ink)' }}>Link a project</div>
                <button onClick={() => setShowProjectPicker(false)} style={{ background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--ink-soft)' }} aria-label="Close"><Icon name="x" size={20} /></button>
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
                        <img loading="lazy" src={p.photo_url} alt={p.item_name} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />
                      )}
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{p.item_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{p.customer_name}</div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {shopOrders && <ShoppingList orders={shopOrders} through={fmtShort(weekEnd)} onClose={() => setShopOrders(null)} />}

        {showCalendar && (
          <div className="scrim" onClick={() => { setShowCalendar(false); setCalendarSelectedDay(null) }} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 330, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div ref={growFrom} onClick={e => e.stopPropagation()} style={{ background: 'var(--card)', borderRadius: 20, padding: 20, width: '100%', maxWidth: 420, maxHeight: '85vh', overflowY: 'auto', overflowX: 'hidden' }}>
              
              {/* header with month nav */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <button
                  onClick={() => turnMonth(-1)}
                  aria-label="Previous month"
                  style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink)' }}
                >‹</button>
                <div key={`${calendarMonth}`} className={monthTurn} style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 28, color: 'var(--ink)' }}>
                  {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </div>
                <button
                  onClick={() => turnMonth(1)}
                  aria-label="Next month"
                  style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink)' }}
                >›</button>
              </div>

              {older === 'loading' && <div role="status" style={{ fontSize: 13, color: 'var(--ink-soft)', textAlign: 'center', marginBottom: 8 }}>Loading older orders…</div>}

              {/* weekday labels */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 6 }}>
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <div key={i} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--ink-soft)' }}>{d}</div>
                ))}
              </div>

              {/* calendar grid */}
              <div key={`days ${calendarMonth}`} className={monthTurn} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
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
                        border: isToday ? '2px solid var(--accent)' : '1px solid transparent',
                        cursor: count > 0 ? 'pointer' : 'default',
                        position: 'relative',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: isToday ? 700 : 500, color: 'var(--ink)' }}>{day.getDate()}</div>
                      {count > 0 && (
                        <div style={{ fontSize: 10, fontWeight: 700, color: count >= 3 ? '#fff' : 'var(--accent)' }}>{count}</div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* selected day popup */}
              {calendarSelectedDay && (
                <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 22, color: 'var(--ink)' }}>
                      {calendarSelectedDay.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                    </div>
                    <button onClick={() => setCalendarSelectedDay(null)} style={{ background: 'transparent', border: 'none', fontSize: 16, cursor: 'pointer', color: 'var(--ink-soft)' }} aria-label="Close day"><Icon name="x" /></button>
                  </div>
                  {ordersByDate(calendarSelectedDay).map(o => (
                    <div
                      key={o.id}
                      onClick={() => { openOrderView(o); setShowCalendar(false); setCalendarSelectedDay(null) }}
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
                <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginBottom: 4 }}>
                  {viewOrder.contact || ''}
                </div>
                <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 14 }}>{withTime(fmtLong(viewOrder.dueDate), viewOrder.pickupTime)}</div>
                <Allergy text={allergiesFor(viewOrder)} style={{ marginTop: 0, marginBottom: 14 }} />
                <Connections customer={customers.find(c => c.id === viewOrder.customer_id)} phone={phoneFor(viewOrder)} />
                {phoneFor(viewOrder) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                    {viewOrder.status !== 'Done' && (
                      <a href={pickupText(viewOrder, true)} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
                        <Icon name="message" /> Text: confirm pickup
                      </a>
                    )}
                    <a href={pickupText(viewOrder)} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
                      <Icon name="message" /> Text: ready for pickup
                    </a>
                  </div>
                )}

                <CustomerMessage text={viewOrder.customerMessage} />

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

                        <ItemPhotos photos={viewOrderItemPhotos[it.id]} onOpen={setViewPhoto} />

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

                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Portfolio Project</div>
                  {viewOrderProject !== undefined && !viewOrderProject?.photo_url && (
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, border: '1px dashed var(--accent)', borderRadius: 10, padding: '10px 14px', marginBottom: 8, fontSize: 13, fontWeight: 600, color: 'var(--accent)', cursor: 'pointer' }}>
                      <Icon name="camera" /> {savingPhoto ? 'Saving photo…' : 'Add final photo'}
                      <input type="file" accept="image/*" disabled={savingPhoto} style={{ display: 'none' }}
                        onChange={e => { if (e.target.files[0]) addFinalPhoto(e.target.files[0]); e.target.value = '' }} />
                    </label>
                  )}
                  {viewOrderProject ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--paper)', borderRadius: 10, border: '1px solid var(--line)' }}>
                      {viewOrderProject.photo_url && (
                        <img src={viewOrderProject.photo_url} alt={viewOrderProject.item_name} onClick={() => setViewPhoto(viewOrderProject.photo_url)} style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, flexShrink: 0, cursor: 'pointer' }} />
                      )}
                      <div style={{ flex: 1, fontSize: 13 }}>{viewOrderProject.item_name}</div>
                      <button onClick={unlinkProject} style={{ background: 'transparent', border: 'none', color: 'var(--berry)', fontSize: 12, cursor: 'pointer' }}>Unlink</button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { loadAllProjects(); setShowProjectPicker(true) }}
                      style={{ background: 'transparent', border: '1px dashed var(--line)', borderRadius: 10, padding: '10px 14px', fontFamily: 'inherit', fontSize: 13, color: 'var(--ink-soft)', cursor: 'pointer', width: '100%' }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="cake" /> Link to an existing project</span>
                    </button>
                  )}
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
                  <span className={`ss-status st-${viewOrder.status}`}>{viewOrder.status}</span>
                  {viewOrder.price && <span style={{ fontSize: 13, color: 'var(--ink-soft)', alignSelf: 'center' }}>${Number(viewOrder.price).toFixed(2)}</span>}
                </div>
              </div>
            </div>
          </div>
        )}

        {cakeBuilderFor && (
          <div onClick={() => setCakeBuilderFor(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: 'var(--card)', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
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

        <div className="ss-head" style={{ position: 'sticky', top: 100, zIndex: 120, background: 'var(--paper)', paddingTop: 8, paddingBottom: 10, marginBottom: 0, marginLeft: -16, marginRight: -16, paddingLeft: 16, paddingRight: 16, flexWrap: 'wrap', borderBottom: '1px solid var(--line)', boxShadow: '0 4px 12px -8px rgba(47,51,41,0.3)', position: 'sticky' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, position: 'relative', flexShrink: 0 }}>
              <IconOrders className="draw" style={{ width: 60, height: 60, color: 'var(--ink)', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
            </div>
            <h1 style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 38, color: 'var(--ink)', margin: 0, lineHeight: 0.9 }}>
              Orders
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="ss-gear" onClick={() => { setMonthTurn(''); setShowCalendar(true) }}>Calendar</button>
            <button className="ss-gear" onClick={() => setShopOrders(orders.filter(o => o.status !== 'Done' && o.dueDate <= weekEnd))}>Shopping</button>
            {selectMode && (
              <button className="ss-gear" onClick={() => { setSelectMode(false); setSelectedIds([]) }}>Done selecting</button>
            )}
            <button className="ss-gear" onClick={exportPDF}>Export PDF</button>
            <div className="ss-menu">
              <button className="ss-gear" aria-label="More options" aria-expanded={headMenu} onClick={() => setHeadMenu(m => !m)}>
                <Icon name="more" />
              </button>
              {headMenu && <div onClick={() => setHeadMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 4 }} aria-hidden="true" />}
              {headMenu && (
                <div className="ss-menu-pop" role="menu">
                  <button role="menuitem" onClick={() => { setSelectMode(s => !s); setSelectedIds([]); setHeadMenu(false) }}>
                    {selectMode ? 'Stop selecting' : 'Select orders'}
                  </button>
                  <button role="menuitem" onClick={() => { setShowSettings(s => !s); setHeadMenu(false) }}>
                    {showSettings ? 'Hide settings' : 'Settings'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        <p style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink-soft)', margin: '4px 0 18px' }}>
          every order, all in one place
        </p>

        <input
          className="ss-search"
          value={search}
          onChange={e => { setSearch(e.target.value); if (e.target.value) loadAll() }}
          placeholder="Search customers or items"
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
          </div>
        )}

        {/* ADD / EDIT FORM */}
        {!showForm ? (
          <button className="ss-card ss-new" onClick={() => setFormOpen(true)}>
            <span className="plus"><Icon name="plus" size={18} /></span>
            New order
          </button>
        ) : (
        <div className="ss-card ss-form" id="ss-form">
          <div className="ss-form-head">
            <h2>{editingId ? "Edit order" : "New order"}</h2>
            <button className="ss-icon" type="button" aria-label="Close form" onClick={cancelEdit}><Icon name="x" size={18} /></button>
          </div>
          <div>
            <div className="ss-field">
              <label htmlFor="ss-customer">Who's it for?</label>
              <select
                id="ss-customer"
                autoFocus={!editingId}
                value={form.customer_id || ''}
                onChange={(e) => {
                  if (e.target.value === '__new__') { setShowQuickAdd(true); return }
                  const id = e.target.value
                  const found = customers.find(c => c.id === id)
                  setForm(f => ({ ...f, customer_id: id || null, customer: found?.name || '' }))
                }}
              >
                <option value=''>Pick a customer</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
                <option value='__new__'>+ Add new customer</option>
              </select>
              <Allergy text={allergiesFor(form)} />
            </div>

            {showQuickAdd && (
              <div className="ss-field full ss-extra" style={{ background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 12, padding: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>New customer</div>
                <NewCustomer
                  onSaved={data => {
                    setCustomers(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)))
                    setForm(f => ({ ...f, customer_id: data.id, customer: data.name }))
                    setShowQuickAdd(false)
                  }}
                  onCancel={() => setShowQuickAdd(false)}
                />
              </div>
            )}

            <div className={`ss-step ${stage >= 2 ? 'on' : ''}`} inert={stage < 2}><div>
            <div className="ss-field full" style={{ marginTop: 16 }}>
              <label htmlFor="ss-message">Their text (optional)</label>
              <textarea id="ss-message" value={form.customerMessage}
                onChange={(e) => setForm({ ...form, customerMessage: e.target.value })}
                placeholder="Paste what they sent you" />
            </div>
            <div className="ss-field full" style={{ marginTop: 16 }}>
              <label>What are we baking?</label>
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
                        border: `1px solid ${!row.item_name.trim() && index > 0 ? 'var(--berry)' : 'var(--line)'}`,
                        borderRadius: 9, padding: '8px 10px', outline: 'none', width: '100%', minWidth: 0, boxSizing: 'border-box'
                      }}
                    />
                    <input
                      className="item-qty"
                      type="number" min="1"
                      placeholder="1" aria-label="Amount"
                      value={row.quantity}
                      onChange={e => updateItemRow(row.uid, { quantity: e.target.value && Math.max(1, Number(e.target.value)) })}
                    />
                    {itemRows.length > 1 && (
                      <button className="ss-icon" type="button" aria-label="Remove item" onClick={() => removeItemRow(row.uid)}><Icon name="x" /></button>
                    )}
                  </div>
                  <input
                    value={row.flavor}
                    onChange={e => updateItemRow(row.uid, { flavor: e.target.value })}
                    placeholder="Flavor" aria-label="Flavor"
                    style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none', marginTop: 8 }}
                  />
                  <input
                    value={row.notes}
                    onChange={e => updateItemRow(row.uid, { notes: e.target.value })}
                    placeholder="Notes for this item (allergy, special request...)"
                    style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 9, padding: '7px 10px', outline: 'none', marginTop: 8 }}
                  />

                  {/* photo strip */}
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6 }}>Inspiration photos</div>
                    {row.photos && row.photos.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                        {row.photos.map((photo, photoIndex) => (
                          <div key={photoIndex} style={{ position: 'relative', flexShrink: 0, padding: '8px 10px 0 0' }}>
                            <img
                              src={photo.preview}
                              alt="inspiration"
                              onClick={() => setViewPhoto(photo.preview)}
                              style={{ display: 'block', width: 80, height: 80, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', border: '1px solid var(--line)' }}
                            />
                            <button
                              onClick={() => {
                                setItemRows(prev => prev.map(r => r.uid === row.uid
                                  ? { ...r, photos: r.photos.filter((_, idx) => idx !== photoIndex) }
                                  : r
                                ))
                              }}
                              style={{ position: 'absolute', top: 0, right: 0, background: 'var(--berry)', color: '#fff', border: '2px solid var(--card)', borderRadius: 50, width: 32, height: 32, padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}
                              aria-label="Remove photo"
                            ><Icon name="x" size={16} /></button>
                          </div>
                        ))}
                      </div>
                    )}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px dashed var(--line)', borderRadius: 9, padding: '6px 12px', fontSize: 13, color: 'var(--ink-soft)', cursor: 'pointer' }}>
                      <Icon name="camera" /> Add photos
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        style={{ display: 'none' }}
                        onChange={e => {
                          const added = [...e.target.files].map(file => ({ preview: URL.createObjectURL(file), file }))
                          setItemRows(prev => prev.map(r => r.uid === row.uid
                            ? { ...r, photos: [...(r.photos || []), ...added] }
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--paper)', borderRadius: 9, padding: '8px 10px', fontSize: 13 }}>
                        <span style={{ flex: 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="cake" /> {row.cake_build_summary}</span>
                        <button type="button" onClick={() => setCakeBuilderFor(row.uid)} style={{ background: 'transparent', border: 'none', color: 'var(--accent)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Edit</button>
                        <button type="button" onClick={() => updateItemRow(row.uid, { cake_build_id: null, cake_build_summary: null })} style={{ background: 'transparent', border: 'none', color: 'var(--ink-soft)', cursor: 'pointer', display: 'inline-flex' }} aria-label="Remove cake design"><Icon name="x" /></button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setCakeBuilderFor(row.uid)} style={{ background: 'transparent', border: '1px dashed var(--accent)', color: 'var(--accent)', borderRadius: 8, padding: '6px 12px', fontFamily: 'inherit', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Icon name="cake" /> Build a custom cake
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button
                onClick={addItemRow}
                disabled={itemRows.length > 0 && !itemRows[itemRows.length - 1].item_name.trim()}
                style={{ background: 'transparent', border: '1px dashed var(--line)', borderRadius: 9, padding: '8px 14px', fontFamily: 'inherit', fontSize: 13, color: itemRows.length > 0 && !itemRows[itemRows.length - 1].item_name.trim() ? 'var(--line)' : 'var(--ink-soft)', cursor: itemRows.length > 0 && !itemRows[itemRows.length - 1].item_name.trim() ? 'not-allowed' : 'pointer', marginTop: 4 }}>
                + Add item
              </button>
            </div>
            </div></div>

            <div className={`ss-step ${stage >= 3 ? 'on' : ''}`} inert={stage < 3}><div>
            <div className="ss-grid" style={{ marginTop: 16 }}>
              <div className="ss-field">
                <label htmlFor="ss-due">When is it due?</label>
                <input
                  id="ss-due"
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box', maxWidth: '100%', minWidth: 0, appearance: 'none', WebkitAppearance: 'none' }}
                />
              </div>
              <div className="ss-field">
                <label htmlFor="ss-time">Pickup time</label>
                <input
                  id="ss-time"
                  type="time"
                  value={form.pickupTime}
                  onChange={(e) => setForm({ ...form, pickupTime: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box', maxWidth: '100%', minWidth: 0, appearance: 'none', WebkitAppearance: 'none' }}
                />
              </div>
              <div className="ss-field">
                <label htmlFor="ss-price">Price ($)</label>
                <input
                  id="ss-price"
                  type="number"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  placeholder="45.00"
                />
              </div>
              <div className="ss-field">
                <label htmlFor="ss-paid">Paid so far ($)</label>
                <input
                  id="ss-paid"
                  type="number"
                  inputMode="decimal"
                  value={form.amountPaid ?? ''}
                  onChange={(e) => setForm({ ...form, amountPaid: e.target.value })}
                  placeholder="Deposit, if any"
                />
              </div>
              {Number(form.price) > 0 && (
                <div className="ss-field" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className={`ss-chip ${Number(form.amountPaid) >= Number(form.price) ? 'on' : ''}`} style={{ alignSelf: 'flex-start' }}
                    onClick={() => setForm({ ...form, amountPaid: form.price })}>
                    <Icon name="check" /> Paid in full
                  </button>
                </div>
              )}
            </div>

            {form.dueDate && (
              <div className={`ss-warn lv-${formCap.level}`}>
                <span className="ss-dot" />
                <span>
                  {fmtShort(form.dueDate)} · {formCap.label}
                  {formCap.level === "full" && ". Adding this puts her over, so check first"}
                  {formCap.level === "filling" && ". One more and that day is full"}
                </span>
              </div>
            )}

            <div className="ss-chips">
              {[
                ['phone', 'phone', 'Phone'],
                ['notes', 'notes', 'Notes'],
                ['supplies', 'basket', 'Supplies'],
              ].map(([key, icon, label]) => (
                <button key={key} type="button" className={`ss-chip ${extraOn(key) ? 'on' : ''}`} aria-pressed={extraOn(key)}
                  onClick={() => setExtras(e => ({ ...e, [key]: !extraOn(key) }))}>
                  <Icon name={icon} /> {label}
                </button>
              ))}
            </div>

            {extraOn('phone') && (
              <div className="ss-field ss-extra">
                <label htmlFor="ss-phone">Phone, for the reply text</label>
                <input id="ss-phone" type="tel" value={form.contact}
                  onChange={(e) => setForm({ ...form, contact: e.target.value })}
                  placeholder="555-201-7788" />
              </div>
            )}

            {extraOn('notes') && (
              <div className="ss-field ss-extra">
                <label htmlFor="ss-notes">Notes</label>
                <textarea id="ss-notes" value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Gluten free, gift box" />
              </div>
            )}

            {/* older orders have one photo on the order itself; new photos go on the items */}
            {form.inspiration_photo_url && (
              <div className="ss-field ss-extra">
                <label>Order photo</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <img src={form.inspiration_photo_url} alt="inspiration" onClick={() => setViewPhoto(form.inspiration_photo_url)} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', border: '1px solid var(--line)' }} />
                  <button type="button" className="ss-chip" onClick={() => setForm({ ...form, inspiration_photo_url: null })}><Icon name="x" /> Remove photo</button>
                </div>
              </div>
            )}

            {extraOn('supplies') && (
              <div className="ss-field ss-extra">
                <label>Supplies needed</label>
                {supplyRows.map((row, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <input
                      value={row.supply_name}
                      onChange={e => updateSupplyRow(i, 'supply_name', e.target.value)}
                      placeholder="Fondant, cake topper"
                      style={{ flex: 2 }}
                    />
                    <input
                      value={row.quantity}
                      onChange={e => updateSupplyRow(i, 'quantity', e.target.value)}
                      placeholder="Amount"
                      style={{ flex: 1 }}
                    />
                    <button onClick={() => removeSupplyRow(i)} className="ss-icon" type="button" aria-label="Remove supply"><Icon name="x" /></button>
                  </div>
                ))}
                <button onClick={addSupplyRow} type="button" className="ss-add-row">+ Add supply</button>
              </div>
            )}

            <div className="ss-submit">
              <span className="ss-summary">{formSummary}</span>
              <button className="ss-btn ss-btn-ghost" type="button" onClick={cancelEdit}>Cancel</button>
              <button className="ss-btn ss-btn-primary" type="button" onClick={submit}>
                {editingId ? "Save changes" : "Add order"}
              </button>
            </div>
            </div></div>
          </div>
        </div>
        )}

        {/* LIST */}
        {loading ? (
          <div className="ss-empty">Loading…</div>
        ) : grouped.length === 0 && older === 'loading' ? (
          <div className="ss-empty" role="status">Checking older orders…</div>
        ) : grouped.length === 0 ? (
          <div className="ss-card ss-empty">
            <div className="big">{search ? 'No orders match that search' : 'Your first order goes here'}</div>
            <div>{search ? 'Try a customer name or an item.' : showForm ? 'It shows up here once you add it.' : 'Tap New order above to start one.'}</div>
          </div>
        ) : (
          <>
            <div className="view-switch" role="group" aria-label="Show orders as">
              {[['cards', 'Cards'], ['notebook', 'Notebook']].map(([key, label]) => (
                <button key={key} type="button" aria-pressed={shownView === key} onClick={() => { pickView(key); setSelectMode(false); setSelectedIds([]) }}>{label}</button>
              ))}
            </div>
            {shownView === 'notebook' ? (
              sections.week.length + sections.later.length > 0
                ? <Notebook days={[...sections.week, ...sections.later]} today={today} options={subcategoryOptions} allergiesFor={allergiesFor} onOpen={openOrderView} onTick={tickItem} onDone={finishOrder} />
                : <p className="ss-quiet">Nothing left to bake</p>
            ) : (<>
            <div className="ss-section">
              <h2>This week</h2>
              <span className="count">{countOf(sections.week)} {countOf(sections.week) === 1 ? 'order' : 'orders'}</span>
            </div>
            {sections.week.length > 0 ? sections.week.map(renderDay) : <p className="ss-quiet">Nothing due this week</p>}

            {sections.later.length > 0 && (
              <>
                <div className="ss-section" data-glide="later">
                  <h2>Coming up</h2>
                  <span className="count">{countOf(sections.later)} {countOf(sections.later) === 1 ? 'order' : 'orders'}</span>
                </div>
                {sections.later.map(renderDay)}
              </>
            )}
            </>)}

            {sections.done.length > 0 && (
              <>
                <button type="button" className="ss-section" data-glide="done" aria-expanded={showDone || !!search} onClick={() => setShowDone(s => !s)}>
                  <h2>Done</h2>
                  <span className="count">{countOf(sections.done)} {countOf(sections.done) === 1 ? 'order' : 'orders'} <Icon name="chevron" /></span>
                </button>
                {(showDone || search) && <div className="ss-extra">{sections.done.map(renderDay)}</div>}
              </>
            )}

            {older !== 'loaded' && (
              <button type="button" className="ss-gear" disabled={older === 'loading'} onClick={() => { setShowDone(true); loadAll() }}>
                {older === 'loading' ? 'Loading older orders…' : `Show finished orders from before ${parseKey(recentStart()).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}