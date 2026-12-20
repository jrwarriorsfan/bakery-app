// A pencil-style drawing of a tiered cake, built from the tiers as they are picked.
// Tier 1 is the bottom tier. Each line draws itself in (see .sketch-line in index.css).

const W = 280, TIER_H = 54, PLATE_H = 18, MAX_W = 200, MIN_W = 64

// small seeded random, so a tier's wobble stays put between renders
const wobble = (seed) => {
  let s = seed * 9301 + 49297
  return (amt) => { s = (s * 9301 + 49297) % 233280; return (s / 233280 - 0.5) * 2 * amt }
}

const inches = (size) => { const m = String(size || '').match(/\d+(\.\d+)?/); return m ? Number(m[0]) : null }

const tierWidths = (tiers) => {
  const sizes = tiers.map(t => inches(t.size))
  if (sizes.every(s => s > 0)) {
    const max = Math.max(...sizes)
    return sizes.map(s => Math.max(MIN_W, MAX_W * s / max))
  }
  // no usable sizes: step down evenly from the bottom tier
  const step = tiers.length > 1 ? (MAX_W - 84) / (tiers.length - 1) : 0
  return tiers.map((_, i) => MAX_W - i * step)
}

const isDark = (hex = '') => {
  const n = parseInt(hex.slice(1), 16)
  if (Number.isNaN(n)) return false
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 140
}

function tierPaths(cx, top, w, seed) {
  const r = wobble(seed)
  const L = cx - w / 2, R = cx + w / 2, B = top + TIER_H
  const body = (j) => `M ${L + r(j)} ${top + 4} Q ${cx} ${top - 3 + r(j)} ${R + r(j)} ${top + 4} L ${R + r(j)} ${B - 3} Q ${cx} ${B + 4 + r(j)} ${L + r(j)} ${B - 3} Z`
  const n = Math.max(3, Math.round(w / 24))
  const seg = w / n
  let drip = `M ${L + 1} ${top + 12}`
  for (let i = 0; i < n; i++) drip += ` Q ${L + seg * i + seg / 2} ${top + 12 + 8 + r(2)} ${L + seg * (i + 1)} ${top + 12 + r(1)}`
  return { fill: body(0), line: body(1.2), echo: body(2.2), drip }
}

export default function CakeSketch({ tiers = [], message = '', toppers = '', selected = null, onTierClick, style }) {
  if (!tiers.length) return null
  const widths = tierWidths(tiers)
  const topPad = toppers ? 40 : 12
  const H = topPad + tiers.length * TIER_H + PLATE_H
  const cx = W / 2
  const plateY = H - PLATE_H + 4
  const plateW = widths[0] + 36
  const topTierTop = topPad

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sketch of a ${tiers.length}-tier cake`}
      style={{ width: '100%', maxWidth: W, display: 'block', margin: '0 auto', overflow: 'visible', ...style }}
      fill="none" stroke="var(--ink)" strokeLinecap="round" strokeLinejoin="round">

      {/* plate with little piped dots, like the hand-drawn page icon */}
      <path className="sketch-line" pathLength="1" strokeWidth="1.5"
        d={`M ${cx - plateW / 2} ${plateY} Q ${cx} ${plateY + 12} ${cx + plateW / 2} ${plateY}`} />
      {Array.from({ length: 5 }, (_, i) => (
        <path key={i} className="sketch-line" pathLength="1" strokeWidth="3.5"
          d={`M ${cx - widths[0] / 2 + (widths[0] / 4) * i} ${plateY + 2} h0.01`} />
      ))}

      {tiers.map((t, i) => {
        const top = H - PLATE_H - (i + 1) * TIER_H
        const p = tierPaths(cx, top, widths[i], i + 1)
        const pick = onTierClick ? () => onTierClick(i) : undefined
        return (
          <g key={t.tempId ?? t.id ?? i} onClick={pick} style={{ cursor: pick ? 'pointer' : 'default' }}>
            {selected === i && (
              <rect x={cx - widths[i] / 2 - 6} y={top - 6} width={widths[i] + 12} height={TIER_H + 10} rx="10"
                stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 4" />
            )}
            <path className="sketch-fill" d={p.fill} stroke="none" style={{ fill: t.color || 'var(--card)' }} />
            <path className="sketch-line" pathLength="1" d={p.line} strokeWidth="1.6" />
            <path className="sketch-line" pathLength="1" d={p.echo} strokeWidth="0.8" opacity="0.35" />
            <path className="sketch-line" pathLength="1" d={p.drip} strokeWidth="1.3" />
            {i === 0 && message && (
              <text x={cx} y={top + TIER_H - 9} textAnchor="middle" stroke="none"
                fill={isDark(t.color) ? '#FFFEFA' : 'var(--ink)'}
                style={{ font: '15px var(--font-hand)' }}
                {...(message.length * 6.5 > widths[0] - 24 ? { textLength: widths[0] - 24, lengthAdjust: 'spacingAndGlyphs' } : {})}>
                {message}
              </text>
            )}
          </g>
        )
      })}

      {/* a topper pick with a little heart when toppers are listed */}
      {toppers && (
        <g>
          <path className="sketch-line" pathLength="1" strokeWidth="1.5" d={`M ${cx} ${topTierTop} V ${topTierTop - 22}`} />
          <path className="sketch-line" pathLength="1" strokeWidth="1.5"
            d={`M ${cx} ${topTierTop - 22} C ${cx - 10} ${topTierTop - 28} ${cx - 8} ${topTierTop - 40} ${cx} ${topTierTop - 34} C ${cx + 8} ${topTierTop - 40} ${cx + 10} ${topTierTop - 28} ${cx} ${topTierTop - 22} Z`} />
        </g>
      )}
    </svg>
  )
}
