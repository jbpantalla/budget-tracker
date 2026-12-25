import { Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { exportFile } from './exportFile.ts'

vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: vi.fn() },
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
}))
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn() } }))

beforeEach(() => {
  vi.stubEnv('MODE', 'android')
  vi.mocked(Filesystem.writeFile).mockResolvedValue({ uri: 'file:///cache/exports/a.csv' })
  vi.mocked(Share.share).mockResolvedValue({ activityType: '' })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

test('the app writes the file and opens the share screen with it', async () => {
  await exportFile('a.csv', '\uFEFFñ')
  expect(Filesystem.writeFile).toHaveBeenCalledWith(
    expect.objectContaining({ path: 'exports/a.csv', data: '\uFEFFñ', directory: 'CACHE' }),
  )
  expect(Share.share).toHaveBeenCalledWith(
    expect.objectContaining({ files: ['file:///cache/exports/a.csv'] }),
  )
})

test('closing the share screen is not an error, but failing to open it is', async () => {
  vi.mocked(Share.share).mockRejectedValueOnce(new Error('Share canceled'))
  await expect(exportFile('a.csv', 'x')).resolves.toBeUndefined()
  vi.mocked(Share.share).mockRejectedValueOnce(new Error('No app'))
  await expect(exportFile('a.csv', 'x')).rejects.toThrow('No app')
})
