import { profileUrl, dialable } from './social.js'

// Buttons to call, text or open the profiles of a customer. Renders nothing when there are none.
export default function Connections({ customer, phone = customer?.phone }) {
  const number = dialable(phone)
  const links = [
    ['Call', number && `tel:${number}`], ['Text', number && `sms:${number}`],
    ['Instagram', profileUrl('instagram', customer?.instagram)], ['Facebook', profileUrl('facebook', customer?.facebook)],
  ].filter(([, url]) => url)
  if (!links.length) return null
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Connections</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {links.map(([label, url]) => (
          <a key={label} href={url} {...(url.startsWith('https') && { target: '_blank', rel: 'noreferrer' })} style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 11, padding: '10px 16px', fontWeight: 600, fontSize: 14, color: 'var(--ink)', textDecoration: 'none' }}>{label}</a>
        ))}
      </div>
    </div>
  )
}
