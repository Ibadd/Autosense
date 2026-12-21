# Supabase Setup for AutoSense

## 1. Create a Supabase Project
Create a project in the [Supabase Dashboard](https://supabase.com/dashboard), then copy:
- **Project URL** → `VITE_SUPABASE_URL`
- **Publishable / anon key** → `VITE_SUPABASE_ANON_KEY`

Save them in `.env.local` at the repository root (copied from `.env.example`). Never commit `.env.local` or put a `service_role` key into any `VITE_*` variable.

## 2. Apply Migrations
Option A — **Supabase CLI** (recommended once linked):
```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote
```

Option B — **Supabase SQL Editor**:
Run the migration files in order:
1. `supabase/migrations/20261204000001_initial_schema.sql`
2. `supabase/migrations/20261204000002_receipts_storage.sql`
3. `supabase/migrations/20261204000003_grant_authenticated_table_privileges.sql`
4. `supabase/migrations/20261205000001_phase5_obd_and_reminders.sql`
5. `supabase/migrations/20261206000001_phase6_templates_diagnostics_saas.sql`
6. `supabase/migrations/20261208000001_phase7_proactive_notifications.sql`
7. `supabase/migrations/20261208000002_grant_service_role_notifications.sql`
8. `supabase/migrations/20261221000001_part_purchases.sql`

## 3. Authentication URLs
In **Authentication → URL Configuration**:
- Set **Site URL** to `http://localhost:5173` (or your Vercel URL in production).
- Add `http://localhost:5173/**` to **Redirect URLs**.

## 4. Verify Row Level Security (RLS)
Create two test accounts and confirm:
- User A can create, view, edit, and delete their own vehicles and odometer readings.
- User B sees zero of User A's vehicles and cannot read, update, or delete User A's records by ID.

## 5. Deploy Phase 4–6 AI Edge Functions (Optional AI Features)
Smart Service Entry, Receipt Extraction, Maintenance Insights, and Safety-Controlled AI Diagnostics run exclusively on Supabase Edge Functions so your LLM API key never touches the browser.

1. Set **one** provider API key in Supabase Edge Function secrets (Gemini supports both text and JPEG/PNG/WebP/PDF receipts natively):
   ```bash
   # Option A — Google Gemini (recommended; supports images & PDF receipts)
   npx supabase secrets set GEMINI_API_KEY="your-gemini-api-key"

   # Option B — OpenAI or OpenAI-compatible provider (images + text)
   npx supabase secrets set OPENAI_API_KEY="your-openai-api-key"
   # Optional overrides:
   # npx supabase secrets set AI_BASE_URL="https://api.openai.com/v1" AI_MODEL="gpt-4o-mini"
   ```
2. Deploy the Edge Functions to your linked project (each function validates the caller's Supabase session directly against Supabase Auth):
   ```bash
   npx supabase functions deploy ai-smart-service-entry --no-verify-jwt
   npx supabase functions deploy ai-extract-receipt --no-verify-jwt
   npx supabase functions deploy ai-maintenance-insights --no-verify-jwt
   npx supabase functions deploy ai-vehicle-diagnostics --no-verify-jwt
   ```
3. All manual maintenance, schedule, odometer, receipt upload, and expense features continue to work with zero AI configuration.
