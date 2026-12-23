# Supabase cloud sync setup

Cloud sync is optional. The app reads `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` at build time. If both are empty, the cloud sync
card in Settings shows "not configured" and the rest of the app works offline.

## 1. Create a Supabase project

1. Open https://supabase.com/dashboard and sign in.
2. Create a new project (any region). Wait for it to finish provisioning.
3. In the project, open **Project Settings -> API**.
4. Copy the **Project URL** and the **anon public** key.

## 2. Set the environment variables

Local development:

1. Copy `.env.example` to `.env` in the project root.
2. Fill in the two values:

   ```
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-public-key
   ```

3. Restart `npm run dev` (Vite reads `.env` only at startup).

Production / Android build: set the same two variables in the build
environment before running `npm run build` or `npm run apk:debug`. Vite bakes
them into the bundle, so a rebuild is required after changing them.

Never commit `.env` or paste keys into source code.

## 3. Create the `user_data` table

1. In the Supabase dashboard, open **SQL Editor**.
2. Paste the contents of `supabase/migrations/001_user_data.sql` and run it.

The migration creates `public.user_data` with columns `user_id`, `payload`,
and `updated_at`, grants SELECT/INSERT/UPDATE/DELETE on the table to the
`authenticated` role (required for RLS policies to take effect), revokes
access from `anon`, enables Row Level Security, and adds policies so each
signed-in user can only read and write their own row.

## 4. Auth settings (optional)

The app uses email/password auth (`supabase.auth.signInWithPassword` /
`signUp`). In the Supabase dashboard, **Authentication -> Providers ->
Email** is enabled by default. If you require email confirmation, the sign-up
flow shows "check your email" and the user must confirm before signing in.

## 5. Verify

1. Run `npm run dev` with the env vars set.
2. Open Settings -> "مزامنة سحابية (Supabase)".
3. Create an account, then use "رفع" to push and "جلب" to pull.

## Table shape

| column      | type          | notes                              |
|-------------|---------------|------------------------------------|
| user_id     | uuid (PK)     | references auth.users, on delete cascade |
| payload     | jsonb         | bookmarks, notes, hifz, lastRead, fontLevel, nightMode |
| updated_at  | timestamptz   | set automatically on update        |

RLS: SELECT/INSERT/UPDATE/DELETE allowed only where `auth.uid() = user_id`.
