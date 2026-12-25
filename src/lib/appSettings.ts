/** Stops the Android build, so an app that cannot connect or holds a secret is never installed. */
export function checkAppSettings(settings: Record<string, string | undefined>) {
  const url = settings.VITE_SUPABASE_URL?.trim()
  const key = settings.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  const problems = [
    !url && 'VITE_SUPABASE_URL is missing.',
    url && !url.startsWith('https://') && 'VITE_SUPABASE_URL must start with https://.',
    !key && 'VITE_SUPABASE_PUBLISHABLE_KEY is missing.',
    key &&
      !key.startsWith('sb_publishable_') &&
      'VITE_SUPABASE_PUBLISHABLE_KEY must start with sb_publishable_. Never use a secret key.',
  ].filter(Boolean)
  if (problems.length > 0)
    throw new Error(
      `The Android app was not built.\n- ${problems.join('\n- ')}\nFix this in .env.local. The names are listed in .env.example.`,
    )
}
