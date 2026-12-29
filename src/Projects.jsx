import { useState, useEffect, useRef } from 'react'
import { supabase } from './supabase'
import { kept, useKeep } from './kept.js'
import { shrinkPhoto } from './photo.js'
import IconProjects from './assets/icons/IconProjects.jsx'
import Icon from './Icon.jsx'

export default function Projects({ onViewOrder, pendingProjectView, onProjectViewed }) {
  const [projects, setProjects] = useState(kept.projects ?? [])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(projects.length === 0)
  const [adding, setAdding] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [form, setForm] = useState({ item_name: '', customer_name: '', project_date: '', notes: '' })
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState({ item_name: '', customer_name: '', project_date: '', notes: '' })
  const [linkedOrder, setLinkedOrder] = useState(null)
  const fileRef = useRef()

  useKeep({ projects })

  useEffect(() => {
    loadProjects()
  }, [])

  useEffect(() => {
    if (pendingProjectView && projects.length > 0) {
      const project = projects.find(p => p.id === pendingProjectView)
      if (project) {
        setSelected(project)
        if (project.order_id) {
          supabase.from('orders').select('*').eq('id', project.order_id).single().then(async ({ data: orderData }) => {
            if (orderData) {
              const { data: itemsData } = await supabase.from('order_items').select('*').eq('order_id', project.order_id)
              setLinkedOrder({ ...orderData, order_items: itemsData || [] })
            }
          })
        }
        onProjectViewed()
      }
    }
  }, [pendingProjectView, projects])

  const loadProjects = async () => {
    const { data, error } = await supabase.from('projects').select('*').order('project_date', { ascending: false })
    if (!error) setProjects(data)
    setLoading(false)
  }

  const handlePhotoChange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  const saveProject = async () => {
  if (!form.item_name.trim()) return
  setUploading(true)

  let photo_url = null

  if (photoFile) {
    const photo = await shrinkPhoto(photoFile)
    const ext = photo.name.split('.').pop()
    const fileName = `${Date.now()}.${ext}`
    const { error: uploadError } = await supabase.storage
      .from('project-photos')
      .upload(fileName, photo)
    if (uploadError) {
      alert("Couldn't upload the photo, so the project wasn't saved. Please try again.\n\n" + uploadError.message)
      setUploading(false)
      return
    }
    const { data } = supabase.storage.from('project-photos').getPublicUrl(fileName)
    photo_url = data.publicUrl
  }

  const { data, error } = await supabase
    .from('projects')
    .insert({
      item_name: form.item_name,
      customer_name: form.customer_name,
      project_date: form.project_date || null,
      notes: form.notes,
      photo_url,
    })
    .select()
    .single()

  if (error) alert("Couldn't save the project: " + error.message)
  else {
    setProjects(prev => [data, ...prev])
    setForm({ item_name: '', customer_name: '', project_date: '', notes: '' })
    setPhotoFile(null)
    setPhotoPreview(null)
    setAdding(false)
  }

  setUploading(false)
}

  const deleteProject = async (id, photo_url) => {
    if (!confirm('Delete this project?')) return
    if (photo_url) {
      const fileName = photo_url.split('/').pop()
      await supabase.storage.from('project-photos').remove([fileName])
    }
    await supabase.from('projects').delete().eq('id', id)
    setProjects(prev => prev.filter(p => p.id !== id))
    if (selected?.id === id) setSelected(null)
  }

  const saveEdit = async () => {
  if (!editForm.item_name.trim()) return
  const { error } = await supabase
    .from('projects')
    .update({
      item_name: editForm.item_name,
      customer_name: editForm.customer_name,
      project_date: editForm.project_date || null,
      notes: editForm.notes,
    })
    .eq('id', selected.id)
  if (!error) {
    const updated = { ...selected, ...editForm }
    setProjects(prev => prev.map(p => p.id === selected.id ? updated : p))
    setSelected(updated)
    setEditing(false)
  }
}

  const fmt = (date) => {
    if (!date) return ''
    return new Date(date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
  
  return (
    <div style={{ fontFamily: 'var(--font-ui)', padding: '22px 16px 60px', maxWidth: 760, margin: '0 auto' }}>
      <style>{`
        .photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        .photo-card { position: relative; aspect-ratio: 1; border-radius: 12px; overflow: hidden; cursor: pointer; background: var(--line); }
        .photo-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .photo-card .overlay { position: absolute; inset: 0; background: linear-gradient(to top, rgba(47,51,41,0.7) 0%, transparent 60%); opacity: 1; display: flex; align-items: flex-end; padding: 8px; }
        .photo-card .overlay span { color: #fff; font-size: 12px; font-weight: 600; line-height: 1.3; }
        .no-photo { display: flex; align-items: center; justify-content: center; font-size: 28px; }
        .modal-bg { position: fixed; inset: 0; background: rgba(47,51,41,0.6); z-index: 200; display: flex; align-items: center; justify-content: center; padding: 20px; }
        .modal { background: var(--card); border-radius: 20px; max-width: 800px; width: 100%; max-height: 90vh; overflow-y: auto; display: flex; flex-direction: row; }
        .modal img { width: 55%; border-radius: 20px 0 0 20px; object-fit: cover; max-height: 90vh; }
        .modal-details { flex: 1; padding: 24px; display: flex; flex-direction: column; justify-content: space-between; }
        @media(max-width: 600px) { .modal { flex-direction: column; } .modal img { width: 100%; border-radius: 20px 20px 0 0; max-height: 260px; } .modal-details { padding: 16px; } }
        `}</style>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 40, height: 40, position: 'relative', flexShrink: 0 }}>
            <IconProjects className="draw" style={{ width: 90, height: 90, color: 'var(--ink)', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
          </div>
          <h1 style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 42, color: 'var(--ink)', margin: 0, lineHeight: 0.9 }}>
            Projects
          </h1>
        </div>
        <button onClick={() => setAdding(s => !s)} className="btn-primary">
          {adding ? 'Cancel' : '+ Add project'}
        </button>
      </div>
      <p style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink-soft)', margin: '0 0 22px' }}>a look back at what you've made</p>

      {adding && (
        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, padding: 18, marginBottom: 24 }}>
          <h2 style={{ fontFamily: 'var(--font-title)', fontSize: 26, fontWeight: 700, margin: '0 0 14px' }}>New project</h2>

          <div style={{ marginBottom: 14 }}>
            <div
              onClick={() => fileRef.current.click()}
              style={{ border: '2px dashed var(--line)', borderRadius: 14, height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', background: 'var(--paper)' }}
            >
              {photoPreview
                ? <img src={photoPreview} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <div style={{ textAlign: 'center', color: 'var(--ink-soft)' }}>
                    <div style={{ marginBottom: 6 }}><Icon name="camera" size={32} /></div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Tap to add a photo</div>
                  </div>
              }
            </div>
            <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, gridColumn: '1 / -1' }}>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>What was it</label>
              <input value={form.item_name} onChange={e => setForm({ ...form, item_name: e.target.value })} placeholder="3-tier wedding cake" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Customer</label>
              <input value={form.customer_name} onChange={e => setForm({ ...form, customer_name: e.target.value })} placeholder="Maria" style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Date</label>
              <input type="date" value={form.project_date} onChange={e => setForm({ ...form, project_date: e.target.value })} style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, gridColumn: '1 / -1' }}>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Notes</label>
              <input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="vanilla buttercream, fondant flowers..." style={{ fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--line)', borderRadius: 11, padding: '10px 12px', outline: 'none' }} />
            </div>
          </div>

          <button onClick={saveProject} disabled={uploading} style={{ marginTop: 14, background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 11, padding: '11px 18px', fontFamily: 'inherit', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: uploading ? 0.6 : 1 }}>
            {uploading ? 'Saving...' : 'Save project'}
          </button>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--ink-soft)' }}>Loading…</p>
      ) : projects.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 18, padding: '40px 20px', textAlign: 'center', color: 'var(--ink-soft)' }}>
          <div style={{ fontFamily: 'var(--font-hand)', fontSize: 22, color: 'var(--ink)', marginBottom: 6 }}>No bakes here yet</div>
          <div>Add a photo of something you made</div>
        </div>
      ) : (
        <div className="photo-grid">
          {projects.map(p => (
            <div key={p.id} className="photo-card" 
              onClick={async () => {
                setSelected(p)
                if (p.order_id) {
                  const { data: orderData } = await supabase
                    .from('orders')
                    .select('*')
                    .eq('id', p.order_id)
                    .single()
                  
                  if (orderData) {
                    const { data: itemsData } = await supabase
                      .from('order_items')
                      .select('*')
                      .eq('order_id', p.order_id)
                    
                    setLinkedOrder({ ...orderData, order_items: itemsData || [] })
                  } else {
                    setLinkedOrder(null)
                  }
                } else {
                  setLinkedOrder(null)
                }
              }}>
              {p.photo_url
                ? <img loading="lazy" src={p.photo_url} alt={p.item_name} />
                : <div className="no-photo"><Icon name="cake" size={32} /></div>
              }
              <div className="overlay">
                <span>{p.item_name}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div onClick={() => { setSelected(null); setEditing(false); setLinkedOrder(null) }} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(47,51,41,0.6)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            {selected.photo_url && <img src={selected.photo_url} alt={selected.item_name} />}
            <div className="modal-details">
              <div>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ fontFamily: 'var(--font-title)', fontSize: 30, fontWeight: 700, lineHeight: 1.2 }}>{selected.item_name}</div>
                  <button onClick={() => { setSelected(null); setEditing(false); setLinkedOrder(null) }} style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink-soft)', padding: '0 0 0 12px', flexShrink: 0 }} aria-label="Close"><Icon name="x" size={20} /></button>
                </div>
                {selected.customer_name && <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginBottom: 4 }}>For {selected.customer_name}</div>}
                {selected.project_date && <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 14 }}>{fmt(selected.project_date)}</div>}

                {linkedOrder && (
                  <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--paper)', borderRadius: 12, border: '1px solid var(--line)' }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6 }}>Linked order</div>
                    <div style={{ fontSize: 14, color: 'var(--ink)', marginBottom: 4 }}>
                      {linkedOrder.order_items?.map(it => `${it.quantity}× ${it.item_name}`).join(', ')}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 10 }}>
                      {linkedOrder.customer_name} · {fmtDate(linkedOrder.due_date)}
                    </div>
                    <button
                      onClick={() => onViewOrder && onViewOrder(linkedOrder.id)}
                      style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 9, padding: '8px 14px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                    >
                      View order
                    </button>
                  </div>
                )}

                {editing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                    {[
                      { label: 'What was it', key: 'item_name', placeholder: '3-tier wedding cake' },
                      { label: 'Customer', key: 'customer_name', placeholder: 'Maria' },
                      { label: 'Notes', key: 'notes', placeholder: 'vanilla buttercream...' },
                    ].map(f => (
                      <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>{f.label}</label>
                        <input value={editForm[f.key]} onChange={e => setEditForm({ ...editForm, [f.key]: e.target.value })} placeholder={f.placeholder} style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none' }} />
                      </div>
                    ))}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)' }}>Date</label>
                      <input type="date" value={editForm.project_date} onChange={e => setEditForm({ ...editForm, project_date: e.target.value })} style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none' }} />
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button onClick={saveEdit} style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 11, padding: '10px 16px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Save</button>
                      <button onClick={() => setEditing(false)} style={{ background: 'transparent', border: '1px solid var(--line)', borderRadius: 11, padding: '10px 16px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer', color: 'var(--ink-soft)' }}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  <>
                    {selected.notes && <div style={{ fontSize: 14, color: 'var(--ink-soft)', fontStyle: 'italic', lineHeight: 1.6, marginTop: 8, padding: '12px', background: 'var(--paper)', borderRadius: 10 }}>{selected.notes}</div>}
                  </>
                )}
              </div>

              {!editing && (
                <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
                  <button
                    onClick={() => { setEditing(true); setEditForm({ item_name: selected.item_name, customer_name: selected.customer_name || '', project_date: selected.project_date || '', notes: selected.notes || '' }) }}
                    style={{ background: 'var(--card)', border: '1px solid var(--line)', color: 'var(--ink)', borderRadius: 11, padding: '9px 14px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteProject(selected.id, selected.photo_url)}
                    style={{ background: 'transparent', border: '1px solid #EBC6CB', color: 'var(--berry)', borderRadius: 11, padding: '9px 14px', fontFamily: 'inherit', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}