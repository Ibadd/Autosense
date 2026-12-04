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

## 3. Authentication URLs
In **Authentication → URL Configuration**:
- Set **Site URL** to `http://localhost:5173` (or your Vercel URL in production).
- Add `http://localhost:5173/**` to **Redirect URLs**.

## 4. Verify Row Level Security (RLS)
Create two test accounts and confirm:
- User A can create, view, edit, and delete their own vehicles and odometer readings.
- User B sees zero of User A's vehicles and cannot read, update, or delete User A's records by ID.
