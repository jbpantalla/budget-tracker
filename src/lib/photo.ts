const TARGET_BYTES = 300 * 1024
/** The server and the storage both refuse anything larger. */
const MAX_BYTES = 1024 * 1024
// Tried in order. Quality drops before size, because small print needs pixels.
// It stops while print is still readable, even if a dense page is then over the
// target. Counting pixels, not width, keeps long narrow receipts readable.
const PIXELS = [4_000_000, 3_000_000, 2_200_000]
const QUALITIES = [0.8, 0.7, 0.6]

export function fitPixels(width: number, height: number, pixels: number) {
  const scale = Math.min(1, Math.sqrt(pixels / (width * height)))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** The largest, sharpest version within the target, or else the smallest one. */
export async function smallEnough(
  encode: (pixels: number, quality: number) => Promise<Blob>,
): Promise<Blob> {
  let photo: Blob | undefined
  for (const pixels of PIXELS) {
    for (const quality of QUALITIES) {
      photo = await encode(pixels, quality)
      if (photo.size <= TARGET_BYTES) return photo
    }
  }
  if (!photo || photo.size > MAX_BYTES) throw new Error('Photo is too large')
  return photo
}

/**
 * Makes a new JPEG of about 300 KB. Only the picture is redrawn, so location
 * and other hidden data in the original are left behind.
 */
export async function shrinkPhoto(original: Blob): Promise<Blob> {
  const picture = await createImageBitmap(original)
  try {
    return await smallEnough(async (pixels, quality) => {
      const canvas = document.createElement('canvas')
      const { width, height } = fitPixels(picture.width, picture.height, pixels)
      canvas.width = width
      canvas.height = height
      const pen = canvas.getContext('2d')!
      pen.imageSmoothingQuality = 'high'
      // See-through parts would turn black in a JPEG.
      pen.fillStyle = '#fff'
      pen.fillRect(0, 0, width, height)
      pen.drawImage(picture, 0, 0, width, height)
      const photo = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      )
      if (!photo) throw new Error('Photo could not be made')
      return photo
    })
  } finally {
    picture.close()
  }
}
