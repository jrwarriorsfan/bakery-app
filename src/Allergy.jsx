// Allergy warning shown wherever a customer or their order appears. Renders nothing when there are none.
export default function Allergy({ text, style }) {
  if (!text?.trim()) return null
  return (
    <div style={{ width: 'fit-content', maxWidth: '100%', boxSizing: 'border-box', overflowWrap: 'anywhere', fontFamily: 'var(--font-ui)', fontSize: 13, fontWeight: 600, lineHeight: 1.35, color: '#8E2433', background: '#FBE6E6', borderRadius: 8, padding: '4px 10px', marginTop: 6, ...style }}>
      Allergies: {text}
    </div>
  )
}
