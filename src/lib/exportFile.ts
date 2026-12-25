export const EXPORTS = 'exports'

/** The website downloads the file. The Android app opens the share screen with it. */
export async function exportFile(name: string, text: string): Promise<void> {
  if (import.meta.env.MODE === 'android') return shareFile(name, text)
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

async function shareFile(name: string, text: string) {
  const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  // Kept after sharing, because the other app may still be reading it. phone.ts clears it.
  const { uri } = await Filesystem.writeFile({
    path: `${EXPORTS}/${name}`,
    data: text,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  })
  try {
    await Share.share({ title: name, files: [uri] })
  } catch (error) {
    if (!(error instanceof Error && error.message === 'Share canceled')) throw error
  }
}
