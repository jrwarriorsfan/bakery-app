import { profileUrl } from './social.js'

export const BLANK_CUSTOMER = { name: '', phone: '', notes: '', favorite_items: '', allergies: '', instagram: '', facebook: '' }

// the customer form as a database row, or null (after saying why) if it can't be saved yet
export const customerRow = (form) => {
  if (!form.name.trim()) return null
  const bad = ['instagram', 'facebook'].find(site => form[site].trim() && !profileUrl(site, form[site]))
  if (bad) {
    alert(`That ${bad === 'instagram' ? 'Instagram' : 'Facebook'} doesn't look right. Enter their username or paste the link to their profile.`)
    return null
  }
  return { name: form.name, phone: form.phone, notes: form.notes, favorite_items: form.favorite_items, allergies: form.allergies.trim() || null, instagram: form.instagram.trim() || null, facebook: form.facebook.trim() || null }
}
