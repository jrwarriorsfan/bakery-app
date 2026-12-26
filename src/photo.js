const MAX = 2000 // longest side, in pixels

// Returns a smaller JPEG copy of a big photo, ready to upload. Small photos, and any the
// browser can't read, come back unchanged so the upload still goes through.
export async function shrinkPhoto(file) {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' }) // keeps phone photos upright
    const scale = MAX / Math.max(img.width, img.height)
    if (scale >= 1) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff' // JPEG has no see-through areas; without this they turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    img.close()
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}
