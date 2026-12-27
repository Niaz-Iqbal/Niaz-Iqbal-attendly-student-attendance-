# Attendly — Student Attendance Management

A web-based student attendance system built with Next.js, TypeScript, Tailwind CSS and Supabase. It includes admin sign-in, student/class management, CSV import, daily attendance, history editing, a monthly calendar and downloadable PDF reports.

## Requirements

- Node.js 20+
- A Supabase project
- npm

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set your project values:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```

   Find these in **Supabase → Project Settings → API**. The browser app uses only the public anon key. Never expose a service-role key.

3. Apply the schema in `supabase/migrations/20261227000000_initial_schema.sql` using the Supabase SQL Editor (or Supabase CLI migrations).

4. In Supabase Authentication settings, disable public sign-ups. Create/invite the administrator from the Supabase dashboard. The migration creates a matching admin profile when an Auth user is created. This keeps account provisioning under your control.

5. Start the development server:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000 and sign in with the administrator account.

## Features

- Dashboard totals, recent attendance entries, and a 7-day attendance chart are read from Supabase.
- Students can be created, updated, filtered, searched, exported, and deleted.
- CSV import previews all records, validates required values and roll-number uniqueness, then imports only valid records. Missing classes and sections in a confirmed import are created automatically. The template can be downloaded from the Import students page.
- Daily attendance supports Present, Absent, Late, and Leave, mark-all-present, and updates by student/date. The database enforces one record per student/date.
- History allows editing stored records. Calendar entries open a selected date in history.
- Reports query saved records at download time and create class or individual PDF reports with summaries and date-wise history.
- Settings offers administrator password changes. The header includes sign-out and a light/dark appearance toggle.

## Database and security

The migration creates `users`, `classes`, `sections`, `students`, and `attendance`, along with foreign keys, case-insensitive unique indexes, attendance/date constraints, lookup indexes, timestamps, and RLS policies. Application tables are restricted to authenticated admin profiles. The trigger assigns the admin role to newly provisioned Supabase Auth users, so public sign-ups must remain disabled and administrator creation must be controlled.

Report attendance percentage is calculated as `(present + late) / distinct class dates with attendance records`. A student without a record on one of those dates is counted as unrecorded, not absent. The dashboard's rate uses the enrolled student count as its denominator for today's attendance.

## Checks

```bash
npm run typecheck
npm run build
```

End-to-end data checks require valid Supabase credentials and an administrator account. Do not put credentials in the repository.

## GitHub

Create a repository on GitHub, then from this project directory:

```bash
git init
git add .
git commit -m "Build student attendance management system"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Ensure `.env.local` is not committed; it is excluded by `.gitignore`.

## Vercel deployment

1. Import the GitHub repository into Vercel and select the Next.js framework preset.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as project environment variables for Preview and Production.
3. Deploy. Vercel runs `npm run build`.
4. Confirm the production URL is allowed in Supabase **Authentication → URL Configuration** (Site URL and redirect URLs).
5. Sign in with your provisioned administrator account.

The app does not require server-only secrets or custom Vercel functions. All Supabase data access is protected by RLS.
