import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { checkAppSettings } from './src/lib/appSettings.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `npm run android:build` uses this mode. The website never does.
  const android = mode === 'android'
  if (android) checkAppSettings(loadEnv(mode, import.meta.dirname))
  return {
    plugins: [react()],
    build: { outDir: android ? 'dist-android' : 'dist' },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test-setup.ts',
    },
  }
})
