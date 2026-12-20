import React, { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from './supabase'
import CakeBuilder from './CakeBuilder.jsx'
import IconOrders from './assets/icons/IconOrders.jsx'
import Icon from './Icon.jsx'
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


const blankItemRow = () => ({ uid: uid(), recipe_id: null, item_name: "", quantity: 1, subcategory_id: null, option_id: null, cake_build_id: null, cake_build_summary: null, notes: "" })

// ---- component -----------------------------------------------------------
export default function SweetSchedule() {
  const [orders, setOrders] = useState([]); // each order has .items: []
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [recipes, setRecipes] = useState([]);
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
  const [formOpen, setFormOpen] = useState(false)
  const [extras, setExtras] = useState({}) // which optional fields (phone, notes, photo, supplies) are open
  const [showDone, setShowDone] = useState(false)
  const [headMenu, setHeadMenu] = useState(false)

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
      alert("Couldn't load orders. Check your connection and refresh.\n\n" + (e.message || e))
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
      setSelectedIds([])
      setSelectMode(false)
      showToast(`${selectedIds.length} order${selectedIds.length > 1 ? 's' : ''} marked done`)
    }
  }

  // ---- submit (create or update order + items + supplies) ----
  const submit = async () => {
    const validItems = itemRows.filter(r => r.item_name.trim())
    if (validItems.length === 0) return

    let inspiration_photo_url = form.inspiration_photo_url || null
    if (inspoFile) {
      const ext = inspoFile.name.split('.').pop()
      const fileName = `${Date.now()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('order-photos').upload(fileName, inspoFile)
      if (uploadError) { alert("Couldn't upload the photo, so the order wasn't saved. Please try again.\n\n" + uploadError.message); return }
      const { data } = supabase.storage.from('order-photos').getPublicUrl(fileName)
      inspiration_photo_url = data.publicUrl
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
      if (error) { alert("Couldn't save the order: " + error.message); return }
    } else {
      const { data, error } = await supabase.from('orders').insert(orderPayload).select().single()
      if (error) { alert("Couldn't save the order: " + error.message); return }
      orderId = data.id
    }

    // Add the new rows before removing the old ones, so a failed save never leaves an order empty.
    const saveChildRows = async (table, rows) => {
      let keepIds = []
      if (rows.length > 0) {
        const { data, error } = await supabase.from(table).insert(rows).select('id')
        if (error) return error
        keepIds = data.map(r => r.id)
      }
      if (!editingId) return null
      let oldRows = supabase.from(table).delete().eq('order_id', orderId)
      if (keepIds.length > 0) oldRows = oldRows.not('id', 'in', `(${keepIds.join(',')})`)
      return (await oldRows).error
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
        notes: r.notes || null,
      }))
    )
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
    setItemRows(
      o.items.length > 0
        ? o.items.map(it => ({ uid: uid(), recipe_id: it.recipe_id, item_name: it.item_name, quantity: it.quantity, subcategory_id: it.subcategory_id, option_id: it.option_id, cake_build_id: it.cake_build_id, cake_build_summary: it.cake_build_id ? 'Custom cake design' : null, notes: it.notes || "" }))
        : [blankItemRow()]
    )
    const { data } = await supabase.from('order_supplies').select('*').eq('order_id', o.id)
    setSupplyRows(data && data.length > 0 ? data.map(s => ({ supply_name: s.supply_name, quantity: s.quantity || '' })) : [{ supply_name: '', quantity: '' }])
    setInspoFile(null)
    setInspoPreview(null)
    document.getElementById("ss-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

  const cancelEdit = () => {
    setFormOpen(false)
    setExtras({})
    setEditingId(null)
    setForm(blankForm())
    setItemRows([blankItemRow()])
    setSupplyRows([{ supply_name: '', quantity: '' }])
    setInspoFile(null)
    setInspoPreview(null)
  };

  // the real delete, run once the undo window has passed
  const deleteForGood = async (order) => {
    await supabase.from('order_items').delete().eq('order_id', order.id)
    await supabase.from('order_supplies').delete().eq('order_id', order.id)
    const { error } = await supabase.from('orders').delete().eq('id', order.id)
    if (error) {
      alert("Couldn't delete the order: " + error.message)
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
    setOrders(prev => prev.filter(o => o.id !== id))
    const timer = setTimeout(() => { pendingDelete.current = null; deleteForGood(order) }, 5000)
    pendingDelete.current = { order, timer }
    showToast('Order deleted', {
      label: 'Undo',
      run: () => {
        clearTimeout(timer)
        pendingDelete.current = null
        setOrders(prev => [...prev, order])
        showToast('Order restored')
      },
    }, 5000)
  }

  // opens Messages with the customer's number and a pickup note filled in
  const phoneFor = (o) => o.contact || customers.find(c => c.id === o.customer_id)?.phone || ''
  const pickupText = (o) => {
    const first = (o.customer || '').split(' ')[0]
    const what = o.items.map(it => `${it.quantity > 1 ? it.quantity + ' ' : ''}${it.item_name}`).join(', ')
    const body = `Hi${first ? ' ' + first : ''}, your order${what ? ` (${what})` : ''} is ready for pickup. Thank you, ${settings.bakerName || 'Baking Up Joy'}`
    return `sms:${phoneFor(o).replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(body)}`
  }

  const cycleStatus = async (id) => {
    const order = orders.find(o => o.id === id)
    const nextStatus = STATUSES[(STATUSES.indexOf(order.status) + 1) % STATUSES.length]
    const { error } = await supabase.from('orders').update({ status: nextStatus }).eq('id', id)
    if (!error) setOrders(prev => prev.map(o => o.id === id ? { ...o, status: nextStatus } : o))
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
    if (error) { alert("Couldn't duplicate the order: " + error.message); return }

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
    showToast('Order duplicated')
  }

  const togglePaid = async (id) => {
    const order = orders.find(o => o.id === id)
    const { error } = await supabase.from('orders').update({ paid: !order.paid }).eq('id', id)
    if (!error) setOrders(prev => prev.map(o => o.id === id ? { ...o, paid: !o.paid } : o))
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
  const countOf = (groups) => groups.reduce((n, g) => n + g.items.length, 0)

  // ---- progressive form: each step opens once the one before it is filled ----
  const showForm = formOpen || !!editingId
  const hasCustomer = !!(form.customer_id || form.customer || editingId)
  const validItemRows = itemRows.filter(r => r.item_name.trim())
  const stage = !hasCustomer ? 1 : (validItemRows.length === 0 && !editingId) ? 2 : 3
  const extraHasData = {
    phone: !!form.contact,
    notes: !!form.notes,
    photo: !!(inspoPreview || form.inspiration_photo_url),
    supplies: supplyRows.some(s => s.supply_name.trim()),
  }
  const extraOn = (key) => extras[key] ?? extraHasData[key]
  const formSummary = [
    form.customer?.split(' ')[0],
    validItemRows.length ? `${validItemRows[0].quantity}× ${validItemRows[0].item_name}${validItemRows.length > 1 ? ` +${validItemRows.length - 1}` : ''}` : '',
    form.dueDate ? parseKey(form.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '',
    form.price ? `$${Number(form.price).toFixed(2)}` : '',
  ].filter(Boolean).join(' · ')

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

  // One day of orders; used by the This week, Coming up and Done sections.
  const renderDay = ({ date, items }) => {
    const active = items.filter((o) => o.status !== "Done").length;
    const cap = capInfo(active);
    const isPast = date < today;
    return (
      <div className="ss-day" key={date}>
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
              onClick={() => selectMode ? toggleSelect(o.id) : (() => { setViewOrder(o); loadOrderSupplies(o.id); loadCakeBuilds(o) })()}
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
                  {o.status === "Done" && <svg className="pencil-check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7" /></svg>}
                  {o.status}
                </button>
                <button className="ss-status" style={{ background: o.paid ? '#EEF4E7' : '#F4E9D8', color: o.paid ? '#46612F' : 'var(--ink-soft)' }} onClick={() => togglePaid(o.id)} title="Toggle paid">
                  {o.paid ? 'Paid' : 'Unpaid'}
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
          border:none;cursor:pointer;font-family:inherit;border-radius:50px;padding:5px 11px;}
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
          .ss-order .rowend{max-width:none;}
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
            fontSize: 13, fontWeight: 700, zIndex: 300, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 12,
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

        {viewOrder && (
          <div onClick={() => setViewOrder(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.6)', zIndex: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()} style={{ background: 'var(--card)', borderRadius: 20, maxWidth: 480, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}>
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
                <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 14 }}>{fmtLong(viewOrder.dueDate)}</div>
                {phoneFor(viewOrder) && (
                  <a href={pickupText(viewOrder)} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none', marginBottom: 16 }}>
                    <Icon name="message" /> Text: ready for pickup
                  </a>
                )}

                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Items</div>
                  {viewOrder.items.map(it => {
                    const sub = subcategories.find(s => s.id === it.subcategory_id)
                    const opt = subcategoryOptions.find(o => o.id === it.option_id)
                    const build = it.cake_build_id ? cakeBuilds[it.cake_build_id] : null
                    return (
                      <div key={it.id} style={{ display: 'flex', flexDirection: 'column', padding: '8px 0', borderTop: '1px solid var(--line)', fontSize: 14 }}>
                        <span style={{ fontWeight: 600 }}>{it.quantity}× {it.item_name}</span>
                        {(sub || opt) && <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{[sub?.name, opt?.label].filter(Boolean).join(' · ')}</span>}
                        {it.notes && <span style={{ fontSize: 12, color: 'var(--ink-soft)', fontStyle: 'italic', marginTop: 2 }}>{it.notes}</span>}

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
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 50, background: viewOrder.paid ? '#EEF4E7' : '#F4E9D8', color: viewOrder.paid ? '#46612F' : 'var(--ink-soft)' }}>{viewOrder.paid ? 'Paid' : 'Unpaid'}</span>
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
          <div style={{ display: 'flex', gap: 8 }}>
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
          onChange={e => setSearch(e.target.value)}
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
            </div>

            {showQuickAdd && (
              <div className="ss-field full ss-extra" style={{ background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 12, padding: 12 }}>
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

            <div className={`ss-step ${stage >= 2 ? 'on' : ''}`} inert={stage < 2}><div>
            <div className="ss-field full" style={{ marginTop: 16 }}>
              <label>What are we baking?</label>
              {itemRows.map(row => (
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
                      onChange={e => updateItemRow(row.uid, { item_name: e.target.value })}
                      placeholder="2-tier vanilla cake"
                    />
                    <input
                      className="item-qty"
                      type="number" min="1"
                      value={row.quantity}
                      onChange={e => updateItemRow(row.uid, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                    />
                    {itemRows.length > 1 && (
                      <button className="ss-icon" type="button" aria-label="Remove item" onClick={() => removeItemRow(row.uid)}><Icon name="x" /></button>
                    )}
                  </div>
                  <input
                    value={row.notes}
                    onChange={e => updateItemRow(row.uid, { notes: e.target.value })}
                    placeholder="Notes for this item (flavor, allergy, special request...)"
                    style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 13, border: '1px solid var(--line)', borderRadius: 9, padding: '7px 10px', outline: 'none', marginTop: 8 }}
                  />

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
              <button className="ss-add-row" type="button" onClick={addItemRow}>+ Add another item</button>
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
                ['photo', 'camera', 'Inspiration photo'],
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
                  placeholder="Gluten free, pickup at 4pm" />
              </div>
            )}

            {extraOn('photo') && (
              <div className="ss-field ss-extra">
                <label>Inspiration photo</label>
                <button
                  type="button"
                  onClick={() => inspoRef.current.click()}
                  style={{ border: '2px dashed var(--line)', borderRadius: 12, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', background: '#fff', padding: 0, fontFamily: 'inherit', width: '100%' }}
                >
                  {inspoPreview || form.inspiration_photo_url
                    ? <img src={inspoPreview || form.inspiration_photo_url} alt="Inspiration" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink-soft)', fontSize: 13 }}><Icon name="camera" /> Add a photo from the customer</span>
                  }
                </button>
                <input ref={inspoRef} type="file" accept="image/*" onChange={handleInspoChange} style={{ display: 'none' }} />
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
        ) : grouped.length === 0 ? (
          <div className="ss-card ss-empty">
            <div className="big">{search ? 'No orders match that search' : 'Your first order goes here'}</div>
            <div>{search ? 'Try a customer name or an item.' : showForm ? 'It shows up here once you add it.' : 'Tap New order above to start one.'}</div>
          </div>
        ) : (
          <>
            <div className="ss-section">
              <h2>This week</h2>
              <span className="count">{countOf(sections.week)} {countOf(sections.week) === 1 ? 'order' : 'orders'}</span>
            </div>
            {sections.week.length > 0 ? sections.week.map(renderDay) : <p className="ss-quiet">Nothing due this week</p>}

            {sections.later.length > 0 && (
              <>
                <div className="ss-section">
                  <h2>Coming up</h2>
                  <span className="count">{countOf(sections.later)} {countOf(sections.later) === 1 ? 'order' : 'orders'}</span>
                </div>
                {sections.later.map(renderDay)}
              </>
            )}

            {sections.done.length > 0 && (
              <>
                <button type="button" className="ss-section" aria-expanded={showDone || !!search} onClick={() => setShowDone(s => !s)}>
                  <h2>Done</h2>
                  <span className="count">{countOf(sections.done)} {countOf(sections.done) === 1 ? 'order' : 'orders'} <Icon name="chevron" /></span>
                </button>
                {(showDone || search) && <div className="ss-extra">{sections.done.map(renderDay)}</div>}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}