/** The only places allowed to call read-receipt. The last one is the Android app. */
export const ALLOWED_ORIGINS = [
  'https://your-app.example.com',
  'http://localhost:5173',
  'https://localhost',
]
