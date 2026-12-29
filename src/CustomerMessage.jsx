// The text a customer sent with their order, kept word for word. Renders nothing when there is none.
export default function CustomerMessage({ text }) {
  if (!text?.trim()) return null
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 8 }}>Their text</div>
      <div style={{ fontSize: 14, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: 12, background: 'var(--paper)', borderRadius: 10 }}>{text}</div>
    </div>
  )
}
