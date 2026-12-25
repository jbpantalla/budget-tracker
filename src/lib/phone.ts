import { App } from '@capacitor/app'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { goBack } from './back.ts'
import { keepRestoredPhotos } from './camera.ts'
import { EXPORTS } from './exportFile.ts'

/** What only the Android app needs when it starts. */
export function startPhone() {
  void App.addListener('backButton', () => {
    if (!goBack()) void App.minimizeApp()
  })
  void keepRestoredPhotos()
  // Exported records do not stay on the phone. Fails harmlessly when there are none.
  Filesystem.rmdir({ path: EXPORTS, directory: Directory.Cache, recursive: true }).catch(() => {})
}
