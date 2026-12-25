import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { askGemini } from './gemini.ts'
import { createHandler } from './handler.ts'

const url = Deno.env.get('SUPABASE_URL')!
const publishableKey = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')!).default
const geminiKey = Deno.env.get('GEMINI_API_KEY')

Deno.serve(
  createHandler({
    async signedIn(token) {
      // Acts as the caller, so the database's own access rules still apply.
      const client = createClient(url, publishableKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      })
      const { data, error } = await client.auth.getUser(token)
      if (error || !data.user) return null
      return {
        async useScan() {
          const { data: allowed, error: failed } = await client.rpc('use_scan')
          if (failed) throw new Error(`use_scan: ${failed.message}`)
          return allowed === true
        },
        async categories() {
          const { data: settings, error: failed } = await client
            .from('settings')
            .select('categories')
            .maybeSingle()
          if (failed) throw new Error(`settings: ${failed.message}`)
          return settings?.categories ?? []
        },
      }
    },
    askAi(photo, categories) {
      if (!geminiKey) throw new Error('GEMINI_API_KEY is not set')
      return askGemini(geminiKey, photo, categories)
    },
  }),
)
