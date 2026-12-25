import { expect, test } from 'vitest'
import { checkAppSettings } from './appSettings.ts'

const good = {
  VITE_SUPABASE_URL: 'https://example.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc',
}

test('complete settings pass', () => {
  expect(() => checkAppSettings(good)).not.toThrow()
})

test.each([
  ['a missing address', { ...good, VITE_SUPABASE_URL: undefined }, /VITE_SUPABASE_URL is missing/],
  ['a blank address', { ...good, VITE_SUPABASE_URL: ' ' }, /VITE_SUPABASE_URL is missing/],
  ['an unencrypted address', { ...good, VITE_SUPABASE_URL: 'http://example.com' }, /https:/],
  ['a missing key', { VITE_SUPABASE_URL: good.VITE_SUPABASE_URL }, /PUBLISHABLE_KEY is missing/],
])('%s stops the app build', (_name, settings, message) => {
  expect(() => checkAppSettings(settings)).toThrow(message)
})

test('a secret key stops the app build and is not repeated in the message', () => {
  const secret = 'sb_secret_hunter2'
  let message = ''
  try {
    checkAppSettings({ ...good, VITE_SUPABASE_PUBLISHABLE_KEY: secret })
  } catch (error) {
    message = String(error)
  }
  expect(message).toMatch(/sb_publishable_/)
  expect(message).not.toContain('hunter2')
})
