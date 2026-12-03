# MessMate — Shared Grocery Expense Tracker & Automatic Monthly Splitter

MessMate is a clean, mobile-first shared grocery expense tracker for roommates sharing a kitchen.

## Tech Stack
- **Frontend:** React.js, Vite, Tailwind CSS, React Router, Lucide React, React Hook Form, Zod, Date-fns
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Realtime)

## Database Schema & Tables
All database tables, Row Level Security (RLS) policies, Storage buckets, Realtime publications, triggers, and RPCs are defined in [`supabase/migrations/202612030001_initial_schema.sql`](supabase/migrations/202612030001_initial_schema.sql) (and mirrored in [`supabase/schema.sql`](supabase/schema.sql)):

- `profiles` — User profiles linked to `auth.users`
- `households` — Shared kitchens (`name`, `currency`, `invite_code`)
- `household_members` — Membership and roles (`admin` | `member`)
- `household_invitations` — Shareable token invitation links with expiration & revocation
- `purchases` — Household grocery purchases (`paid_by`, `amount`, `month_key`, `client_request_id`)
- `purchase_images` — Grocery photos and receipt files stored in the private `purchase-media` bucket
- `notifications` — Automatic per-roommate notifications via DB trigger
- `monthly_closings` — Month lock status (`open` | `finalized`) and summary snapshots
- `monthly_closing_members` — Admin-confirmed eligible roommates for a given month
- `settlements` — Automatic month-end payment instructions (`from_user_id` -> `to_user_id`) and paid status

## Supabase Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   - Copy `.env.example` to `.env`:
     ```env
     VITE_SUPABASE_URL=https://your-project-ref.supabase.co
     VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
     ```
   - Never add `SUPABASE_SERVICE_ROLE_KEY` to `.env` or any frontend file.

3. **Apply Database Migrations**
   - Using Supabase CLI:
     ```bash
     supabase link --project-ref your-project-ref
     supabase db push
     ```
   - Or open the **SQL Editor** in your Supabase dashboard and run [`supabase/migrations/202612030001_initial_schema.sql`](supabase/migrations/202612030001_initial_schema.sql).

4. **Run the app**
   ```bash
   npm run dev
   ```

> **Interactive Demo Fallback:** When `.env` is not configured, MessMate offers a local demo mode (*Villa 14 Kitchen*) so the UI can be explored offline. Once `.env` is configured, MessMate connects directly to your Supabase project.
