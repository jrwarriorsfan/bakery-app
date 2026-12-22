import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import IconCakeBuilder from './assets/icons/IconCakeBuilder.jsx'
import Icon from './Icon.jsx'
import CakeSketch from './CakeSketch.jsx'

const COLORS = [
  { name: 'Blush Pink', hex: '#F4C2C2' },
  { name: 'Cream White', hex: '#FFFDF5' },
  { name: 'Sage Green', hex: '#A8BFA0' },
  { name: 'Lavender', hex: '#D8C8E8' },
  { name: 'Butter Yellow', hex: '#F5E1A4' },
  { name: 'Terra Cotta', hex: '#C8643C' },
  { name: 'Chocolate Brown', hex: '#6B4226' },
  { name: 'Berry Red', hex: '#B5394F' },
]

const blankTier = (order) => ({
  tempId: Date.now() + Math.random(),
  tier_order: order,
  size: '',
  flavor: '',
  color: COLORS[1].hex,
})

export default function CakeBuilder({ onClose, onUse, embedded = false }) {
  const [tiers, setTiers] = useState([blankTier(1)])
  const [expandedTier, setExpandedTier] = useState(0)
  const [toppers, setToppers] = useState('')
  const [message, setMessage] = useState('')
  const [notes, setNotes] = useState('')
  const [templates, setTemplates] = useState([])
  const [templateId, setTemplateId] = useState('') // template picked in the dropdown
  const [saveAsTemplate, setSaveAsTemplate] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [loading, setLoading] = useState(true)
  const [renamingId, setRenamingId] = useState(null)
  const [renameValue, setRenameValue] = useState('')
  const [customColors, setCustomColors] = useState([])
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [pendingColor, setPendingColor] = useState('#ffffff')

  useEffect(() => {
    supabase.from('settings').select('custom_colors').limit(1).single().then(({ data }) => {
      if (data?.custom_colors) {
        setCustomColors(JSON.parse(data.custom_colors))
      }
    })
  }, [])

  const saveCustomColor = async (hex) => {
    const updated = [...customColors, { hex, name: 'Custom' }]
    setCustomColors(updated)
    await supabase.from('settings').update({ custom_colors: JSON.stringify(updated) }).eq('user_id', (await supabase.auth.getUser()).data.user.id)
    setShowColorPicker(false)
  }

  const removeCustomColor = async (hex) => {
    const updated = customColors.filter(c => c.hex !== hex)
    setCustomColors(updated)
    await supabase.from('settings').update({ custom_colors: JSON.stringify(updated) }).eq('user_id', (await supabase.auth.getUser()).data.user.id)
  }

  useEffect(() => { loadTemplates() }, [])

  const loadTemplates = async () => {
    const { data: builds } = await supabase.from('cake_builds').select('*').eq('is_template', true).order('name')
    if (builds) setTemplates(builds)
    setLoading(false)
  }

  const addTier = () => {
    setTiers(prev => {
      const next = [...prev, blankTier(prev.length + 1)]
      setExpandedTier(next.length - 1)
      return next
    })
  }

  const removeTier = (tempId) => {
    setTiers(prev => prev.filter(t => t.tempId !== tempId).map((t, i) => ({ ...t, tier_order: i + 1 })))
  }

  const updateTier = (tempId, patch) => {
    setTiers(prev => prev.map(t => t.tempId === tempId ? { ...t, ...patch } : t))
  }

  const loadTemplate = async (template) => {
    const { data: tierData } = await supabase.from('cake_tiers').select('*').eq('build_id', template.id).order('tier_order')
    setTiers(
      tierData && tierData.length > 0
        ? tierData.map(t => ({ tempId: Date.now() + Math.random(), tier_order: t.tier_order, size: t.size || '', flavor: t.flavor || '', color: t.color || COLORS[1].hex }))
        : [blankTier(1)]
    )
    setToppers(template.toppers || '')
    setMessage(template.message || '')
    setNotes(template.notes || '')
    setExpandedTier(0)
  }

  const deleteTemplate = async (id) => {
    if (!confirm('Delete this template? This cannot be undone.')) return
    await supabase.from('cake_tiers').delete().eq('build_id', id)
    await supabase.from('cake_builds').delete().eq('id', id)
    setTemplates(prev => prev.filter(t => t.id !== id))
    setTemplateId('')
  }

  const startRename = (template) => {
    setRenamingId(template.id)
    setRenameValue(template.name)
  }

  const confirmRename = async (id) => {
    if (!renameValue.trim()) return
    const { error } = await supabase.from('cake_builds').update({ name: renameValue }).eq('id', id)
    if (!error) {
      setTemplates(prev => prev.map(t => t.id === id ? { ...t, name: renameValue } : t))
    }
    setRenamingId(null)
    setRenameValue('')
  }

  const reset = () => {
    setTiers([blankTier(1)])
    setToppers('')
    setMessage('')
    setNotes('')
    setSaveAsTemplate(false)
    setTemplateName('')
    setTemplateId('')
    setExpandedTier(0)
  }

  const saveBuild = async (asTemplateOnly = false) => {
    const payload = {
      name: saveAsTemplate || asTemplateOnly ? templateName : null,
      is_template: saveAsTemplate || asTemplateOnly,
      toppers,
      message,
      notes,
    }
    const { data: build, error } = await supabase.from('cake_builds').insert(payload).select().single()
    if (error) { alert("Couldn't save the cake design: " + error.message); return null }

    await supabase.from('cake_tiers').insert(
      tiers.map(t => ({
        build_id: build.id,
        tier_order: t.tier_order,
        size: t.size,
        flavor: t.flavor,
        color: t.color,
      }))
    )
    return build
  }

  const handleUse = async () => {
    const build = await saveBuild(false)
    if (build && onUse) {
      onUse({ ...build, tiers })
      reset()
    }
  }

  const handleSaveTemplateOnly = async () => {
    if (!templateName.trim()) return
    const build = await saveBuild(true)
    if (build) {
      await loadTemplates()
      reset()
    }
  }

  return (
    <div style={{ fontFamily: 'var(--font-ui)', maxWidth: 480, margin: '0 auto', padding: embedded ? 0 : '20px 16px 60px' }}>
      <style>{`
        .cb-color-swatch { width: 28px; height: 28px; border-radius: 50%; cursor: pointer; border: 2px solid transparent; flex-shrink: 0; }
        .cb-color-swatch.selected { border-color: var(--ink); }
      `}</style>

      {!embedded && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 8, position: 'relative', minHeight: 132 }}>
          <div style={{ flex: 1, minWidth: 0, paddingRight: 12, }}>
            <h1 style={{ fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: 38, color: 'var(--ink)', margin: 0, lineHeight: 0.9 }}>Cake Builder</h1>
            <p style={{ fontFamily: 'var(--font-hand)', fontSize: 18, color: 'var(--ink-soft)', margin: '4px 0 0' }}>build something one-of-a-kind</p>
          </div>
          {onClose && <button onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink-soft)', flexShrink: 0 }} aria-label="Close"><Icon name="x" size={20} /></button>}
          <IconCakeBuilder className="draw" style={{ width: 250, height: 250, color: 'var(--ink)', position: 'absolute', top: -65, right: -30, zIndex: 0, pointerEvents: 'none' }} />
        </div>
      )}

      {/* template picker */}
      {templates.length > 0 && (
        <div style={{ marginBottom: 20, position: 'relative', zIndex: 1 }}>
          <label htmlFor="cb-template" style={{ display: 'block', fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6 }}>Start from a template</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {renamingId && renamingId === templateId ? (
              <>
                <input
                  value={renameValue}
                  onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && confirmRename(templateId)}
                  autoFocus
                  aria-label="Template name"
                  style={{ flex: 1, minWidth: 0, fontFamily: 'inherit', fontSize: 15, border: '1px solid var(--accent)', borderRadius: 10, padding: '10px 12px', outline: 'none', background: 'var(--card)' }}
                />
                <button onClick={() => confirmRename(templateId)} style={{ background: 'transparent', border: '1px solid var(--line)', borderRadius: 10, width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, color: '#46612F' }} aria-label="Save name"><Icon name="check" /></button>
                <button onClick={() => { setRenamingId(null); setRenameValue('') }} style={{ background: 'transparent', border: '1px solid var(--line)', borderRadius: 10, width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, color: 'var(--ink-soft)' }} aria-label="Cancel rename"><Icon name="x" /></button>
              </>
            ) : (
              <>
                <select
                  id="cb-template"
                  value={templateId}
                  onChange={e => { setTemplateId(e.target.value); const t = templates.find(x => x.id === e.target.value); if (t) loadTemplate(t) }}
                  style={{ flex: 1, minWidth: 0, fontFamily: 'inherit', fontSize: 15, color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px', outline: 'none', background: 'var(--card)' }}
                >
                  <option value="">Choose a template…</option>
                  {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                {templateId && (
                  <>
                    <button onClick={() => startRename(templates.find(t => t.id === templateId))} style={{ background: 'transparent', border: '1px solid var(--line)', borderRadius: 10, width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, color: 'var(--ink-soft)' }} aria-label="Rename template"><Icon name="edit" /></button>
                    <button onClick={() => deleteTemplate(templateId)} style={{ background: 'transparent', border: '1px solid var(--line)', borderRadius: 10, width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, color: 'var(--berry)' }} aria-label="Delete template"><Icon name="trash" /></button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* live sketch of the cake: tap a tier (or its button) to edit it */}
      <div style={{ marginBottom: 20, background: 'var(--paper)', borderRadius: 16, padding: '24px 16px 16px' }}>
        <CakeSketch tiers={tiers} message={message} toppers={toppers} selected={expandedTier}
          onTierClick={i => setExpandedTier(expandedTier === i ? null : i)} />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', margin: '16px 0 12px' }}>
          {tiers.map((t, i) => (
            <button key={t.tempId} type="button" onClick={() => setExpandedTier(expandedTier === i ? null : i)}
              aria-pressed={expandedTier === i}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: expandedTier === i ? 'var(--card)' : 'transparent', border: `1px solid ${expandedTier === i ? 'var(--accent)' : 'var(--line)'}`, color: 'var(--ink)', borderRadius: 50, padding: '6px 12px', fontFamily: 'inherit', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
              <span style={{ width: 12, height: 12, borderRadius: '50%', background: t.color, border: '1px solid var(--line)' }} />
              {i === 0 && tiers.length > 1 ? 'Bottom tier' : i === tiers.length - 1 && tiers.length > 1 ? 'Top tier' : `Tier ${t.tier_order}`}
            </button>
          ))}
          <button type="button" onClick={addTier}
            style={{ background: 'transparent', border: '1px dashed var(--accent)', color: 'var(--accent)', borderRadius: 50, padding: '6px 12px', fontFamily: 'inherit', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
            + Add tier
          </button>
        </div>

        {tiers.map((tier, index) => expandedTier === index && (
          <div key={tier.tempId} style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: '100%', maxWidth: 280, background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, padding: 14, marginBottom: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  value={tier.size}
                  onChange={e => updateTier(tier.tempId, { size: e.target.value })}
                  placeholder="Size (e.g. 8 inch)"
                  style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none' }}
                />
                <input
                  value={tier.flavor}
                  onChange={e => updateTier(tier.tempId, { flavor: e.target.value })}
                  placeholder="Flavor / filling (e.g. vanilla, raspberry filling)"
                  style={{ fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none' }}
                />
                <div>
                  <div style={{ fontSize: 11, color: 'var(--ink-soft)', marginBottom: 6 }}>Color</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {/* preset swatches */}
                    {COLORS.map(c => (
                      <div
                        key={c.hex}
                        className={`cb-color-swatch ${tier.color === c.hex ? 'selected' : ''}`}
                        style={{ background: c.hex }}
                        title={c.name}
                        onClick={() => updateTier(tier.tempId, { color: c.hex })}
                      />
                    ))}

                    {/* custom color swatches */}
                    {customColors.map(c => (
                      <div key={c.hex} style={{ position: 'relative' }}>
                        <div
                          className={`cb-color-swatch ${tier.color === c.hex ? 'selected' : ''}`}
                          style={{ background: c.hex }}
                          title="Custom color"
                          onClick={() => updateTier(tier.tempId, { color: c.hex })}
                        />
                        <button
                          onClick={() => removeCustomColor(c.hex)}
                          aria-label="Remove custom color"
                          style={{ position: 'absolute', top: -6, right: -6, background: 'var(--berry)', color: '#fff', border: 'none', borderRadius: 50, width: 16, height: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
                        ><Icon name="x" size={10} /></button>
                      </div>
                    ))}

                    {/* add custom color button */}
                    {showColorPicker ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="color"
                          value={pendingColor}
                          onChange={e => setPendingColor(e.target.value)}
                          style={{ width: 28, height: 28, borderRadius: '50%', border: '2px solid var(--line)', cursor: 'pointer', padding: 0 }}
                        />
                        <button onClick={() => saveCustomColor(pendingColor)} style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 8, padding: '4px 10px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>Save</button>
                        <button onClick={() => setShowColorPicker(false)} style={{ background: 'transparent', border: 'none', color: 'var(--ink-soft)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowColorPicker(true)}
                        aria-label="Add custom color"
                        title="Add custom color"
                        style={{ width: 28, height: 28, borderRadius: '50%', border: '2px dashed var(--line)', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--ink-soft)', padding: 0, flexShrink: 0 }}
                      ><Icon name="plus" size={14} /></button>
                    )}
                  </div>
                </div>
                {tiers.length > 1 && (
                  <button
                    onClick={() => removeTier(tier.tempId)}
                    style={{ background: 'transparent', border: '1px solid #EBC6CB', color: 'var(--berry)', borderRadius: 9, padding: '7px 12px', fontFamily: 'inherit', fontWeight: 700, fontSize: 12, cursor: 'pointer', alignSelf: 'flex-start' }}
                  >
                    Remove this tier
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* extras */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
        <div>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', display: 'block', marginBottom: 4 }}>Toppers / decorations</label>
          <input value={toppers} onChange={e => setToppers(e.target.value)} placeholder="Gold cake topper, fresh flowers..." style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none' }} />
        </div>
        <div>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', display: 'block', marginBottom: 4 }}>Message on cake</label>
          <input value={message} onChange={e => setMessage(e.target.value)} placeholder="Happy Birthday Sarah!" style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none' }} />
        </div>
        <div>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', display: 'block', marginBottom: 4 }}>Notes</label>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="anything else..." style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none', resize: 'vertical', minHeight: 50 }} />
        </div>
      </div>

      {/* save as template */}
      <div style={{ background: 'var(--paper)', borderRadius: 12, padding: 12, marginBottom: 18 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={saveAsTemplate} onChange={e => setSaveAsTemplate(e.target.checked)} />
          Save this design as a reusable template
        </label>
        {saveAsTemplate && (
          <input
            value={templateName}
            onChange={e => setTemplateName(e.target.value)}
            placeholder="Template name (e.g. Sarah's Birthday Style)"
            style={{ width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: 14, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px', outline: 'none', marginTop: 10 }}
          />
        )}
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        {onUse && (
          <button onClick={handleUse} style={{ background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 11, padding: '11px 18px', fontFamily: 'inherit', fontWeight: 700, fontSize: 14, cursor: 'pointer', flex: 1 }}>
            Use this design
          </button>
        )}
        {!onUse && (
          <button onClick={handleSaveTemplateOnly} className="btn-primary" style={{ flex: 1 }}>
            Save template
          </button>
        )}
      </div>
    </div>
  )
}