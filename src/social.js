// "(555) 555-0192" -> "5555550192" for call and text links; empty when there is no number
export const dialable = (phone) => (phone || '').replace(/[^\d+]/g, '')

const SITES = { instagram: ['instagram.com'], facebook: ['facebook.com', 'fb.com', 'fb.me'] }

// "@maria.bakes" or a pasted profile link -> a safe link to that profile, or null if it is neither
export function profileUrl(site, text) {
  const t = (text || '').trim()
  if (/^@?[\w.-]+$/.test(t) && !SITES[site].includes(t.toLowerCase())) return `https://www.${SITES[site][0]}/${t.replace('@', '')}`
  try {
    const url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    const known = SITES[site].some(s => url.hostname === s || url.hostname.endsWith('.' + s))
    return known && url.pathname.length > 1 ? `https://${url.host}${url.pathname}${url.search}` : null
  } catch { return null }
}
