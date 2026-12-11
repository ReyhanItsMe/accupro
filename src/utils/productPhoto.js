import { PHOTO_MAX_CHARS } from './costing.js'

/**
 * Mengubah berkas gambar menjadi data URL WebP kecil.
 * Sisi terpanjang diperkecil bertahap, lalu kualitas diturunkan sampai muat di batas penyimpanan.
 */
export async function imageToDataUrl(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Berkas ini tidak bisa dibaca sebagai gambar. Pilih foto lain.'))
      img.src = url
    })
    for (const maxSide of [480, 360, 280]) {
      for (const quality of [0.8, 0.65, 0.5]) {
        const dataUrl = drawScaled(image, maxSide, quality)
        if (dataUrl.length <= PHOTO_MAX_CHARS) return dataUrl
      }
    }
    throw new Error('Foto masih terlalu besar setelah diperkecil. Pilih foto lain.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function drawScaled(image, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/webp', quality)
}
