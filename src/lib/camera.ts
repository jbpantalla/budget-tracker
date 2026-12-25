import type { Photo } from '@capacitor/camera'

type Source = 'camera' | 'library'
type OpenPhoto = () => Promise<Blob>

/**
 * The only place that reaches the camera and photo library.
 *
 * Gives the chosen picture. If the owner backs out, the website gives null. The
 * Android app fails with a message to show, there and when the camera cannot open.
 */
export function pickPhoto(from: Source): Promise<Blob | null> {
  if (import.meta.env.MODE === 'android') return pickInApp(from)
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    // Phones open the back camera. Computers ignore this and show their files.
    if (from === 'camera') input.setAttribute('capture', 'environment')
    input.hidden = true
    // Some phones forget an input that is not on the page.
    document.body.append(input)
    const finish = () => {
      input.remove()
      resolve(input.files?.[0] ?? null)
    }
    input.addEventListener('change', finish)
    input.addEventListener('cancel', finish)
    input.click()
  })
}

async function pickInApp(from: Source): Promise<Blob> {
  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera')
  let photo: Photo
  try {
    // Deprecated, but the newer takePhoto loses the picture if Android closes the
    // app while the camera is open (checked in version 9.0.2).
    photo = await Camera.getPhoto({
      source: from === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      resultType: CameraResultType.Uri,
      saveToGallery: false,
    })
  } catch (error) {
    throw explain(from, error)
  }
  return readPhoto(photo)
}

function explain(from: Source, error: unknown): Error {
  const cancelled = (error as { message?: string } | undefined)?.message === 'User cancelled photos app'
  if (from === 'camera')
    return new Error(cancelled ? 'No photo was taken.' : 'The camera could not be opened.')
  return new Error(cancelled ? 'No photo was chosen.' : 'Your photos could not be opened.')
}

async function readPhoto({ path, webPath }: Photo): Promise<Blob> {
  const response = await fetch(webPath!)
  if (!response.ok) throw new Error('The photo could not be opened.')
  const photo = await response.blob()
  // The full-size copy can hold the location. Only the shrunk one is kept.
  const { Filesystem } = await import('@capacitor/filesystem')
  await Filesystem.deleteFile({ path: path! }).catch(() => {})
  return photo
}

let waiting: OpenPhoto | undefined
let receiver: ((open: OpenPhoto) => void) | undefined

/** Android may close the app while the camera is open. It hands the photo back on the next start. */
export async function keepRestoredPhotos() {
  const { App } = await import('@capacitor/app')
  await App.addListener('appRestoredResult', ({ pluginId, success, data, error }) => {
    if (pluginId !== 'Camera') return
    const open: OpenPhoto = async () => {
      if (!success) throw explain('camera', error)
      return readPhoto(data as Photo)
    }
    if (receiver) return receiver(open)
    waiting = open
    window.location.hash = '#/scan'
  })
}

/** Gives Scan a photo handed back after a restart, now or when it arrives. */
export function onRestoredPhoto(receive: (open: OpenPhoto) => void): () => void {
  receiver = receive
  if (waiting) receive(waiting)
  waiting = undefined
  return () => {
    receiver = undefined
  }
}
