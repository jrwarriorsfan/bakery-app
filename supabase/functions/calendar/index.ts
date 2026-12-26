// Turns upcoming orders into a calendar that an iPhone can subscribe to: /calendar?key=<secret key>
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

type Order = { id: string; due_date: string; customer: string | null; items: string | null }

const clean = (s: string) => s.replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/[\r\n]+/g, ' ')

// calendar lines may be at most 75 bytes; longer ones continue on the next line after a space
function fold(line: string) {
  const size = (s: string) => new TextEncoder().encode(s).length
  let out = '', used = 0
  for (const char of line) {
    if (used + size(char) > 75) { out += '\r\n '; used = 1 }
    out += char
    used += size(char)
  }
  return out
}

function calendar(orders: Order[]) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Bake Book//Orders//EN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Bake Book', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    ...orders.flatMap(o => {
      const next = new Date(`${o.due_date}T00:00:00Z`)
      next.setUTCDate(next.getUTCDate() + 1) // an all-day event ends on the following day
      return [
        'BEGIN:VEVENT', `UID:${o.id}@bake-book`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${o.due_date.replaceAll('-', '')}`,
        `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replaceAll('-', '')}`,
        `SUMMARY:${clean([o.customer?.trim() || 'Order', o.items].filter(Boolean).join(': '))}`,
        'TRANSP:TRANSPARENT', 'END:VEVENT',
      ]
    }),
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

Deno.serve(async (req: Request) => {
  const key = new URL(req.url).searchParams.get('key') ?? ''
  if (!UUID.test(key)) return new Response('Not found', { status: 404 })

  // the public key is enough: calendar_orders checks the link and limits what comes back
  const apikey = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default ?? Deno.env.get('SUPABASE_ANON_KEY')
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/calendar_orders`, {
    method: 'POST', headers: { apikey, 'content-type': 'application/json' }, body: JSON.stringify({ link: key }),
  })
  // an error, not an empty calendar, so the phone keeps the events it already has
  if (!res.ok) { console.error(await res.text()); return new Response('Try again later', { status: 503 }) }

  return new Response(calendar(await res.json()), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, no-store' },
  })
})
