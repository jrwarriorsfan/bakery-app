import { useState, useEffect, useRef } from 'react'
import { supabase } from './supabase'
import { kept, useKeep } from './kept.js'
import { shrinkPhoto } from './photo.js'
import Categories from './Categories.jsx'
import IconRecipes from './assets/icons/IconRecipes.jsx'
import Icon from './Icon.jsx'
import BakingMode from './BakingMode.jsx'

const BLANK = { name: '', description: '', yield_amount: '', yield_unit: '', notes: '', category_id: '', steps: '', oven_temp: '', prep_minutes: '', bake_minutes: '', story: '' }
const BLANK_ROW = { ingredient_name: '', quantity: '', unit: '', unit_price: '' }
const SCALES = [0.5, 1, 2, 3]
const num = v => (v === '' || v == null ? null : Number(v))
const fmt = n => String(+Number(n).toFixed(2)) // 0.5 -> "0.5", 2.6667 -> "2.67"
const mins = m => (m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`)

// returns the photo's public link, or throws
const uploadPhoto = async (original, prefix) => {
  const file = await shrinkPhoto(original)
  const fileName = `${prefix}-${Date.now()}.${file.name.split('.').pop()}`
  const { error } = await supabase.storage.from('project-photos').upload(fileName, file)
  if (error) throw error
  return supabase.storage.from('project-photos').getPublicUrl(fileName).data.publicUrl
}

export default function Recipes() {
  const [recipes, setRecipes] = useState(kept.recipes ?? [])
  const [selected, setSelected] = useState(null)
  const [ingredients, setIngredients] = useState([])
  const [loading, setLoading] = useState(recipes.length === 0)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(BLANK)
  const [ingredientRows, setIngredientRows] = useState([BLANK_ROW])
  const [editingId, setEditingId] = useState(null)
  const [oldIngIds, setOldIngIds] = useState([])
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [cardFile, setCardFile] = useState(null) // photo of the original recipe card
  const [cardPreview, setCardPreview] = useState(null)
  const [viewCard, setViewCard] = useState(null)
  const [saving, setSaving] = useState(false)
  const [scale, setScale] = useState(1)
  const [baking, setBaking] = useState(false)
  const [search, setSearch] = useState('')
  const [showCategories, setShowCategories] = useState(false)
  const [categories, setCategories] = useState(kept.categories ?? [])
  const [picked, setPicked] = useState(null) // category to show: null for all, 'none' for recipes without one

  useKeep({ recipes, categories })

  useEffect(() => {
    loadRecipes()
  }, [])

  const loadCategories = () => supabase.from('categories').select('*').order('name').then(({ data }) => {
    if (data) setCategories(data)
  })
  useEffect(() => { loadCategories() }, [])

  // opening or closing the edit form changes the recipe's height, so bring its name back to the top of the screen
  const lastEdited = useRef(null)
  useEffect(() => {
    document.getElementById(`recipe-${editingId ?? lastEdited.current}`)?.scrollIntoView()
    lastEdited.current = editingId
  }, [editingId])

  const loadRecipes = async () => {
    const { data, error } = await supabase.from('recipes').select('*').order('name')
    if (!error) setRecipes(data)
    setLoading(false)
  }

  const loadIngredients = async (recipeId) => {
    const { data, error } = await supabase
      .from('recipe_ingredients')
      .select('*')
      .eq('recipe_id', recipeId)
      .order('ingredient_name')
    if (!error) setIngredients(data)
  }

  const selectRecipe = (recipe) => {
    if (editingId === recipe.id) return // a stray tap on the name must not hide unsaved changes
    if (selected?.id === recipe.id) {
      setSelected(null)
      setIngredients([])
    } else {
      setSelected(recipe)
      setScale(1)
      loadIngredients(recipe.id)
    }
  }

  const addIngredientRow = () => {
    setIngredientRows(prev => [...prev, BLANK_ROW])
  }

  const updateIngredientRow = (index, field, value) => {
    setIngredientRows(prev => prev.map((row, i) => i === index ? { ...row, [field]: value } : row))
  }

  const removeIngredientRow = (index) => {
    setIngredientRows(prev => prev.filter((_, i) => i !== index))
  }

  const closeForm = () => {
    setForm(BLANK); setIngredientRows([BLANK_ROW]); setEditingId(null); setOldIngIds([])
    setPhotoFile(null); setPhotoPreview(null); setCardFile(null); setCardPreview(null); setAdding(false)
  }

  // true when no form is open, or she agrees to drop what's in it
  const canLeaveForm = () => !adding || confirm('Close the recipe you have open for editing? Changes you haven’t saved will be lost.')

  const startEdit = async (r) => {
    if (!canLeaveForm()) return
    const { data: ings, error } = await supabase.from('recipe_ingredients').select('*').eq('recipe_id', r.id).order('ingredient_name')
    if (error) { alert("Couldn't open the recipe for editing: " + error.message); return }
    setOldIngIds(ings.map(i => i.id))
    setForm({ ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map(k => [k, r[k] ?? ''])) })
    setIngredientRows(ings.length ? ings.map(i => ({ id: i.id, ingredient_name: i.ingredient_name || '', quantity: i.quantity ?? '', unit: i.unit || '', unit_price: i.unit_price ?? '' })) : [BLANK_ROW])
    setEditingId(r.id); setPhotoFile(null); setPhotoPreview(r.photo_url || null)
    setCardFile(null); setCardPreview(r.card_photo_url || null)
    setAdding(true)
  }

  const pickPhoto = (file, setFile, setPreview) => {
    if (!file) return
    setFile(file); setPreview(URL.createObjectURL(file))
  }

  const saveRecipe = async () => {
    if (!form.name.trim() || saving) return
    setSaving(true)
    const old = editingId ? recipes.find(r => r.id === editingId) : null
    let photo_url = old?.photo_url ?? null, card_photo_url = old?.card_photo_url ?? null
    try {
      if (photoFile) photo_url = await uploadPhoto(photoFile, 'recipe')
      if (cardFile) card_photo_url = await uploadPhoto(cardFile, 'recipe-card')
    } catch (e) {
      alert("Couldn't upload the photo, so the recipe wasn't saved. Please try again.\n\n" + e.message); setSaving(false); return
    }
    const fields = {
      name: form.name.trim(),
      description: form.description,
      yield_amount: num(form.yield_amount),
      yield_unit: form.yield_unit,
      notes: form.notes,
      category_id: form.category_id || null,
      steps: form.steps.trim() || null,
      oven_temp: num(form.oven_temp),
      prep_minutes: num(form.prep_minutes),
      bake_minutes: num(form.bake_minutes),
      photo_url,
      story: form.story.trim() || null,
      card_photo_url,
    }
    const { data, error } = editingId
      ? await supabase.from('recipes').update(fields).eq('id', editingId).select().single()
      : await supabase.from('recipes').insert(fields).select().single()
    if (error) { alert("Couldn't save the recipe: " + error.message); setSaving(false); return }

    // insert the new ingredient list first, then remove the old rows, so a failure never leaves the recipe empty
    const rows = ingredientRows.filter(r => r.ingredient_name.trim()).map(r => ({
      recipe_id: data.id, ingredient_name: r.ingredient_name.trim(), quantity: num(r.quantity), unit: r.unit, unit_price: num(r.unit_price),
    }))
    let ingError = null
    if (rows.length) ingError = (await supabase.from('recipe_ingredients').insert(rows)).error
    const oldIds = editingId ? oldIngIds : []
    if (!ingError && oldIds.length) ingError = (await supabase.from('recipe_ingredients').delete().in('id', oldIds)).error
    if (ingError) alert("The recipe saved, but its ingredients didn't. Please open it and save again.\n\n" + ingError.message)

    setRecipes(prev => [...prev.filter(r => r.id !== data.id), data].sort((a, b) => a.name.localeCompare(b.name)))
    if (editingId) { setSelected(data); loadIngredients(data.id) }
    if (activeCat && !inCategory(data)) setPicked(null) // so the saved recipe never seems to vanish
    setSaving(false)
    closeForm()
  }

  const deleteRecipe = async (id) => {
    if (!confirm('Delete this recipe?')) return
    await supabase.from('recipe_ingredients').delete().eq('recipe_id', id)
    await supabase.from('recipes').delete().eq('id', id)
    setRecipes(prev => prev.filter(r => r.id !== id))
    if (selected?.id === id) { setSelected(null); setIngredients([]) }
    if (editingId === id) closeForm()
  }

  const totalCost = (ings) => {
    const total = ings.reduce((sum, i) => {
      if (i.quantity && i.unit_price) return sum + (Number(i.quantity) * Number(i.unit_price))
      return sum
    }, 0)
    return total > 0 ? `$${total.toFixed(2)}` : null
  }

  const known = id => categories.some(c => c.id === id)
  const activeCat = picked === 'none' || known(picked) ? picked : null // a deleted category goes back to all
  const inCategory = r => !activeCat || (activeCat === 'none' ? !known(r.category_id) : r.category_id === activeCat)
  const matches = r => !search || r.name.toLowerCase().includes(search.toLowerCase()) || r.description?.toLowerCase().includes(search.toLowerCase())
  const shown = recipes.filter(r => r.id === editingId || (inCategory(r) && matches(r)))
  const chips = [[null, 'All'], ...categories.map(c => [c.id, c.name]), ...(recipes.some(r => !known(r.category_id)) ? [['none', 'No category']] : [])]

  const UNITS = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'pc', 'dozen']

  // one form for both: a new recipe opens it at the top, an edit opens it inside that recipe
  const recipeForm = (
    <div className="recipe-form" style={{ background: 'var(--card)', padding: '18px 18px 0', ...(editingId ? { border: '1px solid var(--accent)', borderTop: 'none', borderRadius: '0 0 18px 18px' } : { border: '1px solid var(--line)', borderRadius: 18, marginBottom: 24 }) }}>
      <h2 style={{ fontFamily: 'var(--font-title)', fontSize: 26, fontWeight: 700, margin: '0 0 14px' }}>{editingId ? 'Edit recipe' : 'New recipe'}</h2>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, gridColumn: '1 / -1' }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Recipe name</label>
          <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Chocolate chip cookies" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, gridColumn: '1 / -1' }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Description (optional)</label>
          <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Classic chewy cookies with semi-sweet chocolate chips" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Category</label>
          <select
            value={form.category_id}
            onChange={e => setForm({ ...form, category_id: e.target.value })}
            style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }}
          >
            <option value=''>No category</option>
            {categories.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Yield amount</label>
          <input type="number" value={form.yield_amount} onChange={e => setForm({ ...form, yield_amount: e.target.value })} placeholder="24" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Yield unit</label>
          <input value={form.yield_unit} onChange={e => setForm({ ...form, yield_unit: e.target.value })} placeholder="cookies" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Oven °F</label>
          <input type="number" inputMode="numeric" value={form.oven_temp} onChange={e => setForm({ ...form, oven_temp: e.target.value })} placeholder="350" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Prep minutes</label>
          <input type="number" inputMode="numeric" value={form.prep_minutes} onChange={e => setForm({ ...form, prep_minutes: e.target.value })} placeholder="20" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Bake minutes</label>
          <input type="number" inputMode="numeric" value={form.bake_minutes} onChange={e => setForm({ ...form, bake_minutes: e.target.value })} placeholder="12" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Photo</label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, border: '1px dashed var(--line)', borderRadius: 11, padding: '9px 12px', cursor: 'pointer', color: 'var(--ink-soft)', fontSize: 14, overflow: 'hidden' }}>
            {photoPreview ? <img src={photoPreview} alt="" style={{ width: 24, height: 24, borderRadius: 6, objectFit: 'cover' }} /> : <Icon name="camera" />}
            {photoPreview ? 'Change' : 'Add photo'}
            <input type="file" accept="image/*" onChange={e => pickPhoto(e.target.files[0], setPhotoFile, setPhotoPreview)} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', display: 'block', marginBottom: 10 }}>Ingredients</label>
        {ingredientRows.map((row, i) => (
          <div key={i} style={{ border: '1px solid var(--line)', borderRadius: 11, padding: 10, marginBottom: 8 }}>
            <div style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
              <input
                value={row.ingredient_name}
                onChange={e => updateIngredientRow(i, 'ingredient_name', e.target.value)}
                placeholder="Ingredient name (e.g. Butter)"
                style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none', width: '100%', minWidth: 0, boxSizing: 'border-box' }}
              />
              <button onClick={() => removeIngredientRow(i)} style={{ background: 'transparent', border: 'none', color: 'var(--ink-soft)', cursor: 'pointer', fontSize: 16, padding: '4px 6px', flexShrink: 0 }} aria-label="Remove ingredient"><Icon name="x" /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <input
                type="number"
                value={row.quantity}
                onChange={e => updateIngredientRow(i, 'quantity', e.target.value)}
                placeholder="Qty"
                style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none', width: '100%', minWidth: 0, boxSizing: 'border-box' }}
              />
              <select
                value={row.unit}
                onChange={e => updateIngredientRow(i, 'unit', e.target.value)}
                style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none', color: 'var(--ink)', width: '100%', minWidth: 0, boxSizing: 'border-box' }}
              >
                <option value=''>unit</option>
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
              <input
                type="number"
                value={row.unit_price}
                onChange={e => updateIngredientRow(i, 'unit_price', e.target.value)}
                placeholder="$/unit"
                style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none', width: '100%', minWidth: 0, boxSizing: 'border-box' }}
              />
            </div>
          </div>
        ))}
        <button onClick={addIngredientRow} style={{ background: 'transparent', border: '1px dashed var(--line)', borderRadius: 9, padding: '8px 14px', fontFamily: 'inherit', fontSize: 13, color: 'var(--ink-soft)', cursor: 'pointer', marginTop: 4 }}>
          + Add ingredient
        </button>
      </div>


      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 18 }}>
        <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Steps, one per line</label>
        <textarea rows={6} value={form.steps} onChange={e => setForm({ ...form, steps: e.target.value })} placeholder={'Cream the butter and sugar\nBeat in the eggs and vanilla\nFold in the flour and chips'} style={{ fontFamily: 'inherit', fontSize: 15, lineHeight: 1.5, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none', resize: 'vertical' }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 10 }}>
        <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Tips and notes (optional)</label>
        <input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Chill the dough 30 min for thicker cookies" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
      </div>

      <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
        <div style={{ fontFamily: 'var(--font-hand)', fontSize: 20, color: 'var(--ink)', marginBottom: 10 }}>Family cookbook</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <label htmlFor="recipe-story" style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>The story behind it (optional)</label>
          <textarea id="recipe-story" rows={3} value={form.story} onChange={e => setForm({ ...form, story: e.target.value })} placeholder="Who made it first, and when you bake it" style={{ fontFamily: 'inherit', fontSize: 15, lineHeight: 1.5, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none', resize: 'vertical' }} />
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, border: '1px dashed var(--line)', borderRadius: 11, padding: '9px 12px', marginTop: 10, cursor: 'pointer', color: 'var(--ink-soft)', fontSize: 14 }}>
          {cardPreview ? <img src={cardPreview} alt="" style={{ width: 32, height: 24, borderRadius: 4, objectFit: 'cover' }} /> : <Icon name="camera" />}
          {cardPreview ? 'Change the recipe card photo' : 'Add a photo of the handwritten card'}
          <input type="file" accept="image/*" onChange={e => pickPhoto(e.target.files[0], setCardFile, setCardPreview)} style={{ display: 'none' }} />
        </label>
      </div>

      <div className="recipe-save">
        <button type="button" onClick={closeForm} disabled={saving} className="recipe-cancel">Cancel</button>
        <button type="button" onClick={saveRecipe} disabled={saving} className="btn-primary">{saving ? 'Saving…' : editingId ? 'Save changes' : 'Save recipe'}</button>
      </div>
    </div>
  )

  return (
    <div style={{ fontFamily: 'var(--font-ui)', padding: '22px 16px 60px', maxWidth: 760, margin: '0 auto' }}>
      <style>{`
        .recipe-form input, .recipe-form select, .recipe-form textarea {
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
        }
        .recipe-save { position: sticky; bottom: 0; z-index: 5; display: flex; justify-content: flex-end; gap: 10px; margin: 18px -18px 0; padding: 12px 18px; background: var(--card); border-top: 1px solid var(--line); border-radius: 0 0 18px 18px; }
        .recipe-save button { min-height: 44px; }
        .recipe-cancel { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 0 18px; font: 600 15px var(--font-ui); color: var(--ink); cursor: pointer; }
        .recipe-cats { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
        .recipe-cats button { min-height: 40px; padding: 0 14px; border: 1px solid var(--line); border-radius: 50px; background: var(--card); color: var(--ink); font: 500 15px var(--font-ui); cursor: pointer; }
        .recipe-cats button[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
      `}</style>

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
          <div style={{ width: 40, height: 40, position: 'relative', flexShrink: 0 }}>
            <IconRecipes className="draw" style={{ width: 100, height: 100, color: 'var(--ink)', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 48, color: 'var(--ink)', margin: 0, lineHeight: 0.9 }}>
            Recipes
          </h1>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0, marginTop: 0 }}>
          <button onClick={() => setShowCategories(true)} style={{ background: 'var(--card)', border: '1px solid var(--line)', color: 'var(--ink)', borderRadius: 8, padding: '10px 16px', fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 15, lineHeight: 1.2, cursor: 'pointer' }}>
            Categories
          </button>
          <button onClick={() => { if (adding && !editingId) closeForm(); else if (canLeaveForm()) { closeForm(); setAdding(true); window.scrollTo(0, 0) } }} className="btn-primary">
            {adding && !editingId ? 'Cancel' : '+ Add recipe'}
          </button>
        </div>
      </div>

      {viewCard && (
        <div onClick={() => setViewCard(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(47,51,41,0.85)', zIndex: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <img src={viewCard} alt="Original recipe card" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 10 }} />
          <button aria-label="Close" style={{ position: 'absolute', top: 16, right: 16, width: 44, height: 44, borderRadius: 12, border: 'none', background: 'var(--card)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="x" size={20} /></button>
        </div>
      )}
      {showCategories && <Categories onClose={() => { setShowCategories(false); loadCategories() }} />}
      <p style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink-soft)', margin: '-40px 0 22px' }}>your tried and true favorites</p>
      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search recipes..."
        style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'var(--font-ui)', fontSize: 15, fontWeight: 400, lineHeight: 1.4, border: '1px solid var(--line)', borderRadius: 12, padding: '8px 14px', outline: 'none', background: 'var(--card)', color: 'var(--ink)', marginBottom: 14 }}
      />

      {categories.length > 0 && (
        <div className="recipe-cats" role="group" aria-label="Show recipes in">
          {chips.map(([id, name]) => <button key={id ?? 'all'} type="button" aria-pressed={activeCat === id} onClick={() => setPicked(id)}>{name}</button>)}
        </div>
      )}

      {adding && !editingId && recipeForm}

      {loading ? (
        <p style={{ color: 'var(--ink-soft)' }}>Loading…</p>
      ) : recipes.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, padding: '40px 20px', textAlign: 'center', color: 'var(--ink-soft)' }}>
          <div style={{ fontFamily: 'var(--font-hand)', fontSize: 22, color: 'var(--ink)', marginBottom: 6 }}>No recipes yet</div>
          <div>Add a tried and true favorite</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {shown.length === 0 && (
            <p style={{ color: 'var(--ink-soft)', margin: '8px 4px' }}>
              {search ? 'No recipes match that search' : 'No recipes here yet. To add one, open a recipe, tap Edit, and pick this category.'}
            </p>
          )}
          {shown.map(r => {
            const editing = editingId === r.id, open = editing || selected?.id === r.id
            return (
            <div key={r.id} id={`recipe-${r.id}`} style={{ scrollMarginTop: 112 }}>
              <div onClick={() => selectRecipe(r)} style={{ background: 'var(--card)', border: `1px solid ${open ? 'var(--accent)' : 'var(--line)'}`, borderRadius: open ? '18px 18px 0 0' : 18, padding: '14px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 30, color: 'var(--ink)', lineHeight: 1 }}>{r.name}</div>
                  {r.description && <div style={{ fontFamily: 'var(--font-hand)', fontSize: 16, color: 'var(--ink-soft)', marginTop: 2 }}>{r.description}</div>}
                  {r.yield_amount && <div style={{ fontFamily: 'var(--font-ui)', fontSize: 13, color: 'var(--ink-soft)' }}>Makes {r.yield_amount} {r.yield_unit}</div>}
                </div>
                <button onClick={e => { e.stopPropagation(); deleteRecipe(r.id) }} style={{ background: 'transparent', border: 'none', color: 'var(--ink-soft)', cursor: 'pointer', fontSize: 16, padding: '4px 8px', borderRadius: 8 }} aria-label="Delete recipe"><Icon name="trash" /></button>
              </div>

              {editing ? recipeForm : open && (() => {
                const steps = (r.steps || '').split('\n').map(t => t.trim()).filter(Boolean)
                const meta = [r.prep_minutes && `Prep ${mins(r.prep_minutes)}`, r.bake_minutes && `Bake ${mins(r.bake_minutes)}`, r.oven_temp && `${r.oven_temp}°F`].filter(Boolean)
                const scaled = ingredients.map(i => ({ ...i, quantity: i.quantity == null ? null : i.quantity * scale }))
                const sectionLabel = { fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', margin: '16px 0 8px' }
                return (
                <div style={{ background: 'var(--paper)', border: '1px solid var(--accent)', borderTop: 'none', borderRadius: '0 0 18px 18px', padding: '14px 16px' }}>
                  {r.photo_url && <img src={r.photo_url} alt={r.name} style={{ width: '100%', maxHeight: 280, objectFit: 'cover', borderRadius: 12, display: 'block', marginBottom: 12 }} />}
                  {meta.length > 0 && <div style={{ fontSize: 14, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{meta.join(' · ')}</div>}

                  {(ingredients.length > 0 || r.yield_amount) && <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
                    {SCALES.map(f => (
                      <button key={f} onClick={() => setScale(f)} style={{ fontFamily: 'inherit', fontSize: 14, fontWeight: 500, padding: '6px 12px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${scale === f ? 'var(--accent)' : 'var(--line)'}`, background: scale === f ? 'var(--accent)' : 'var(--card)', color: scale === f ? '#fff' : 'var(--ink)' }}>
                        {f === 0.5 ? '½' : `×${f}`}
                      </button>
                    ))}
                    {r.yield_amount && <span style={{ fontSize: 14, color: 'var(--ink-soft)', marginLeft: 4 }}>makes {fmt(r.yield_amount * scale)} {r.yield_unit}</span>}
                  </div>}

                  <div style={sectionLabel}>Ingredients</div>
                  {scaled.length === 0 ? (
                    <div style={{ fontSize: 14, color: 'var(--ink-soft)' }}>No ingredients added</div>
                  ) : (
                    <>
                      {scaled.map(ing => (
                        <div key={ing.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--line)' }}>
                          <div>
                            <span style={{ fontWeight: 600, fontSize: 14 }}>{ing.ingredient_name}</span>
                            {ing.quantity != null && <span style={{ fontSize: 13, color: 'var(--ink-soft)', marginLeft: 8 }}>{fmt(ing.quantity)} {ing.unit}</span>}
                          </div>
                          {ing.unit_price && ing.quantity != null && (
                            <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>${(ing.quantity * ing.unit_price).toFixed(2)}</span>
                          )}
                        </div>
                      ))}
                      {totalCost(scaled) && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0 0', marginTop: 6, borderTop: '2px solid var(--line)' }}>
                          <span style={{ fontWeight: 700, fontSize: 14 }}>Ingredient cost, estimated</span>
                          <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--accent)' }}>{totalCost(scaled)}</span>
                        </div>
                      )}
                    </>
                  )}

                  {steps.length > 0 && (
                    <>
                      <div style={sectionLabel}>Steps</div>
                      <ol style={{ margin: 0, paddingLeft: 22, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 15, lineHeight: 1.5, color: 'var(--ink)' }}>
                        {steps.map((t, i) => <li key={i}>{t}</li>)}
                      </ol>
                    </>
                  )}

                  {r.notes && (
                    <>
                      <div style={sectionLabel}>Tips and notes</div>
                      <div style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink)' }}>{r.notes}</div>
                    </>
                  )}

                  {(r.story || r.card_photo_url) && (
                    <>
                      <div style={sectionLabel}>Family cookbook</div>
                      {r.story && <div style={{ fontFamily: 'var(--font-hand)', fontSize: 18, lineHeight: 1.4, color: 'var(--ink)', whiteSpace: 'pre-line' }}>{r.story}</div>}
                      {r.card_photo_url && (
                        <button onClick={() => setViewCard(r.card_photo_url)} aria-label="See the original recipe card full size" style={{ display: 'block', padding: 0, border: '1px solid var(--line)', borderRadius: 10, overflow: 'hidden', background: 'var(--card)', cursor: 'pointer', marginTop: 10 }}>
                          <img src={r.card_photo_url} alt={`Original recipe card for ${r.name}`} style={{ display: 'block', maxWidth: '100%', maxHeight: 200 }} />
                        </button>
                      )}
                    </>
                  )}

                  <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                  {steps.length > 0 && (
                    <button onClick={() => setBaking(true)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Icon name="cake" size={16} /> Start baking
                    </button>
                  )}
                  <button onClick={() => startEdit(r)} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 8, padding: '8px 14px', fontFamily: 'inherit', fontSize: 14, fontWeight: 500, color: 'var(--ink)', cursor: 'pointer' }}>
                    <Icon name="edit" size={16} /> Edit recipe
                  </button>
                  </div>
                  {baking && <BakingMode recipe={r} ingredients={ingredients} scale={scale} onClose={() => setBaking(false)} />}
                </div>
                )
              })()}
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}