// an order item's inspiration photos; tap one to see it full size
export default function ItemPhotos({ photos, onOpen }) {
  if (!photos?.length) return null
  return (
    <div style={{ display: 'flex', gap: 8, overflowX: 'auto', marginTop: 8, paddingBottom: 4 }}>
      {photos.map(p => (
        <img key={p.id} src={p.photo_url} alt="inspiration" onClick={() => onOpen(p.photo_url)}
          style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 10, cursor: 'pointer', border: '1px solid var(--line)', flexShrink: 0 }} />
      ))}
    </div>
  )
}
