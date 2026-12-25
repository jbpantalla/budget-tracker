import { App } from '@capacitor/app'
import { Camera } from '@capacitor/camera'
import { Filesystem } from '@capacitor/filesystem'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { keepRestoredPhotos, onRestoredPhoto, pickPhoto } from './camera.ts'

vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn() } }))
vi.mock('@capacitor/camera', () => ({
  Camera: { getPhoto: vi.fn() },
  CameraResultType: { Uri: 'uri' },
  CameraSource: { Camera: 'CAMERA', Photos: 'PHOTOS' },
}))
vi.mock('@capacitor/filesystem', () => ({ Filesystem: { deleteFile: vi.fn() } }))

const picture = new Blob(['picture'])
const taken = { path: 'file:///photo.jpg', webPath: 'https://localhost/photo.jpg', format: 'jpeg', saved: false }

beforeEach(() => {
  vi.stubEnv('MODE', 'android')
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => picture })))
  vi.mocked(Camera.getPhoto).mockResolvedValue(taken)
  vi.mocked(Filesystem.deleteFile).mockResolvedValue()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  window.location.hash = ''
})

test('the app opens the camera or the photo picker and never saves to the gallery', async () => {
  expect(await pickPhoto('camera')).toBe(picture)
  expect(await pickPhoto('library')).toBe(picture)
  const asked = vi.mocked(Camera.getPhoto).mock.calls.map(([options]) => options)
  expect(asked.map((options) => options.source)).toEqual(['CAMERA', 'PHOTOS'])
  expect(asked.every((options) => options.saveToGallery === false)).toBe(true)
})

test('the full-size copy, which can hold a location, is deleted once read', async () => {
  await pickPhoto('camera')
  expect(Filesystem.deleteFile).toHaveBeenCalledWith({ path: taken.path })
})

test('a copy that cannot be deleted does not lose the photo', async () => {
  vi.mocked(Filesystem.deleteFile).mockRejectedValue(new Error('busy'))
  expect(await pickPhoto('camera')).toBe(picture)
})

test.each([
  ['camera', 'User cancelled photos app', 'No photo was taken.'],
  ['library', 'User cancelled photos app', 'No photo was chosen.'],
  ['camera', "Device doesn't have a camera available", 'The camera could not be opened.'],
  ['library', 'Unable to resolve photo activity', 'Your photos could not be opened.'],
] as const)('%s: "%s" is explained', async (from, reason, message) => {
  vi.mocked(Camera.getPhoto).mockRejectedValue(new Error(reason))
  await expect(pickPhoto(from)).rejects.toThrow(message)
})

test('a photo Android hands back after closing the app opens Scan and waits there', async () => {
  await keepRestoredPhotos()
  const restore = vi.mocked(App.addListener).mock.calls[0][1] as unknown as (result: object) => void
  restore({ pluginId: 'Share', methodName: 'share', success: true, data: {} })
  expect(window.location.hash).toBe('')

  restore({ pluginId: 'Camera', methodName: 'getPhoto', success: true, data: taken })
  expect(window.location.hash).toBe('#/scan')
  const receive = vi.fn()
  const stop = onRestoredPhoto(receive)
  expect(await receive.mock.calls[0][0]()).toBe(picture)

  // Handed over once only, and straight away while Scan is open.
  restore({ pluginId: 'Camera', methodName: 'getPhoto', success: false, error: { message: 'User cancelled photos app' } })
  expect(receive).toHaveBeenCalledTimes(2)
  await expect(receive.mock.calls[1][0]()).rejects.toThrow('No photo was taken.')
  stop()
  const later = vi.fn()
  onRestoredPhoto(later)()
  expect(later).not.toHaveBeenCalled()
})
