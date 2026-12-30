// An order item written the way she writes it: size and flavor first, then what it is.
// Several flavors, or one already in the name, don't go in front: `under` is the small line below.
export function itemWords({ name, size, flavor, notes, message }) {
  const f = (flavor || '').trim()
  const inName = f && name.toLowerCase().includes(f.toLowerCase())
  const several = /[,&/:]|\band\b/i.test(f)
  const text = [size, !inName && !several && f, name].filter(Boolean).join(' ')
  return {
    text: text.charAt(0).toUpperCase() + text.slice(1),
    under: [several && !inName && f, message && `Message: “${message}”`, notes].filter(Boolean).join(' · '),
  }
}
