-- ============================================================================
-- MessMate — Phase 2: Complete PostgreSQL + Supabase Auth + Storage + Realtime
-- Canonical Migration: 202612030001_initial_schema.sql
--
-- Tables:
--   1. profiles
--   2. households
--   3. household_members
--   4. household_invitations
--   5. purchases
--   6. purchase_images
--   7. notifications
--   8. monthly_closings
--   9. monthly_closing_members
--  10. settlements
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Roommate',
  email text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'SAR',
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  is_active boolean not null default true,
  joined_at timestamptz not null default now(),
  unique (household_id, user_id)
);

create index if not exists idx_household_members_user
  on public.household_members (user_id, is_active);

create table if not exists public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  token text not null unique default encode(gen_random_bytes(16), 'hex'),
  created_by uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '30 days'),
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_household_invitations_household
  on public.household_invitations (household_id, revoked, expires_at);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  paid_by uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  description text,
  purchase_date timestamptz not null default now(),
  month_key text not null, -- Format: 'YYYY-MM'
  client_request_id text,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_purchases_idempotency
  on public.purchases (household_id, client_request_id)
  where client_request_id is not null;

create index if not exists idx_purchases_household_month
  on public.purchases (household_id, month_key, purchase_date desc);

create table if not exists public.purchase_images (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  attachment_type text not null check (attachment_type in ('grocery_photo', 'receipt')),
  file_path text not null,
  file_name text not null,
  mime_type text not null,
  file_size integer not null check (file_size > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_purchase_images_purchase
  on public.purchase_images (purchase_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  purchase_id uuid references public.purchases(id) on delete cascade,
  type text not null default 'purchase_added'
    check (type in ('purchase_added', 'month_finalized', 'month_reopened', 'member_joined', 'settlement_marked')),
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient
  on public.notifications (recipient_id, is_read, created_at desc);

create table if not exists public.monthly_closings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  month_key text not null, -- Format: 'YYYY-MM'
  status text not null default 'open' check (status in ('open', 'finalized')),
  members_confirmed boolean not null default false,
  total_expenses numeric(12, 2) not null default 0,
  eligible_count integer not null default 0,
  per_person_share numeric(12, 2) not null default 0,
  finalized_by uuid references public.profiles(id) on delete set null,
  finalized_at timestamptz,
  reopened_by uuid references public.profiles(id) on delete set null,
  reopened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, month_key)
);

create table if not exists public.monthly_closing_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  month_key text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  is_eligible boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (household_id, month_key, user_id)
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  month_key text not null,
  from_user_id uuid not null references public.profiles(id) on delete cascade,
  to_user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  is_settled boolean not null default false,
  settled_at timestamptz,
  settled_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_settlements_month
  on public.settlements (household_id, month_key);

-- ----------------------------------------------------------------------------
-- 2. SECURITY DEFINER HELPERS (AVOID RLS RECURSION)
-- ----------------------------------------------------------------------------

create or replace function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members hm
    where hm.household_id = p_household_id
      and hm.user_id = auth.uid()
      and hm.is_active = true
  );
$$;

create or replace function public.is_household_admin(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members hm
    where hm.household_id = p_household_id
      and hm.user_id = auth.uid()
      and hm.role = 'admin'
      and hm.is_active = true
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY POLICIES
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invitations enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_images enable row level security;
alter table public.notifications enable row level security;
alter table public.monthly_closings enable row level security;
alter table public.monthly_closing_members enable row level security;
alter table public.settlements enable row level security;

-- Profiles: users can view their own profile and profiles of roommates in shared households
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (
    id = auth.uid()
    or exists (
      select 1
      from public.household_members hm1
      join public.household_members hm2 on hm1.household_id = hm2.household_id
      where hm1.user_id = auth.uid()
        and hm1.is_active = true
        and hm2.user_id = profiles.id
    )
  );

drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles
  for insert with check (id = auth.uid());

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Households: members can view; authenticated users can create via RPC; admins can update
drop policy if exists "households_select" on public.households;
create policy "households_select" on public.households
  for select using (public.is_household_member(id));

drop policy if exists "households_insert" on public.households;
create policy "households_insert" on public.households
  for insert with check (auth.uid() is not null);

drop policy if exists "households_update" on public.households;
create policy "households_update" on public.households
  for update using (public.is_household_admin(id));

-- Household members: members can view; only admins can update/remove
drop policy if exists "household_members_select" on public.household_members;
create policy "household_members_select" on public.household_members
  for select using (public.is_household_member(household_id) or user_id = auth.uid());

drop policy if exists "household_members_update_admin" on public.household_members;
create policy "household_members_update_admin" on public.household_members
  for update using (public.is_household_admin(household_id));

drop policy if exists "household_members_delete_admin" on public.household_members;
create policy "household_members_delete_admin" on public.household_members
  for delete using (public.is_household_admin(household_id) or user_id = auth.uid());

-- Invitations: members can read active links; only admins can create/revoke
drop policy if exists "invitations_select" on public.household_invitations;
create policy "invitations_select" on public.household_invitations
  for select using (public.is_household_member(household_id));

drop policy if exists "invitations_insert" on public.household_invitations;
create policy "invitations_insert" on public.household_invitations
  for insert with check (public.is_household_admin(household_id) and created_by = auth.uid());

drop policy if exists "invitations_update" on public.household_invitations;
create policy "invitations_update" on public.household_invitations
  for update using (public.is_household_admin(household_id));

-- Purchases: active household members can read & insert own purchases; owner or admin can delete
drop policy if exists "purchases_select" on public.purchases;
create policy "purchases_select" on public.purchases
  for select using (public.is_household_member(household_id));

drop policy if exists "purchases_insert" on public.purchases;
create policy "purchases_insert" on public.purchases
  for insert with check (
    public.is_household_member(household_id)
    and paid_by = auth.uid()
  );

drop policy if exists "purchases_delete" on public.purchases;
create policy "purchases_delete" on public.purchases
  for delete using (
    public.is_household_member(household_id)
    and (paid_by = auth.uid() or public.is_household_admin(household_id))
  );

-- Purchase images: scoped to household members
drop policy if exists "purchase_images_select" on public.purchase_images;
create policy "purchase_images_select" on public.purchase_images
  for select using (public.is_household_member(household_id));

drop policy if exists "purchase_images_insert" on public.purchase_images;
create policy "purchase_images_insert" on public.purchase_images
  for insert with check (public.is_household_member(household_id));

drop policy if exists "purchase_images_delete" on public.purchase_images;
create policy "purchase_images_delete" on public.purchase_images
  for delete using (public.is_household_member(household_id));

-- Notifications: users read and update only their own notifications
drop policy if exists "notifications_select" on public.notifications;
create policy "notifications_select" on public.notifications
  for select using (recipient_id = auth.uid());

drop policy if exists "notifications_update" on public.notifications;
create policy "notifications_update" on public.notifications
  for update using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

drop policy if exists "notifications_insert_member" on public.notifications;
create policy "notifications_insert_member" on public.notifications
  for insert with check (public.is_household_member(household_id));

-- Monthly closings: household members can view; admins manage
drop policy if exists "monthly_closings_select" on public.monthly_closings;
create policy "monthly_closings_select" on public.monthly_closings
  for select using (public.is_household_member(household_id));

drop policy if exists "monthly_closings_admin_all" on public.monthly_closings;
create policy "monthly_closings_admin_all" on public.monthly_closings
  for all using (public.is_household_admin(household_id));

-- Monthly closing members: household members can view; admins manage
drop policy if exists "monthly_closing_members_select" on public.monthly_closing_members;
create policy "monthly_closing_members_select" on public.monthly_closing_members
  for select using (public.is_household_member(household_id));

drop policy if exists "monthly_closing_members_admin_all" on public.monthly_closing_members;
create policy "monthly_closing_members_admin_all" on public.monthly_closing_members
  for all using (public.is_household_admin(household_id));

-- Settlements: household members can view; admins or involved members can mark settled
drop policy if exists "settlements_select" on public.settlements;
create policy "settlements_select" on public.settlements
  for select using (public.is_household_member(household_id));

drop policy if exists "settlements_update" on public.settlements;
create policy "settlements_update" on public.settlements
  for update using (
    public.is_household_admin(household_id)
    or auth.uid() in (from_user_id, to_user_id)
  );

drop policy if exists "settlements_admin_insert" on public.settlements;
create policy "settlements_admin_insert" on public.settlements
  for insert with check (public.is_household_admin(household_id));

-- ----------------------------------------------------------------------------
-- 4. TRIGGERS & BUSINESS LOGIC FUNCTIONS
-- ----------------------------------------------------------------------------

-- Auto-create profile when a user registers via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1), 'Roommate'),
    new.email,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(trim(excluded.full_name), ''), public.profiles.full_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ensure every household always retains at least one active admin
create or replace function public.guard_last_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_other_admins integer;
  v_household_exists boolean;
begin
  if old.role = 'admin' and old.is_active = true then
    -- Allow cascade cleanup if parent household is being deleted
    select exists(select 1 from public.households where id = old.household_id) into v_household_exists;
    if not v_household_exists then
      return coalesce(new, old);
    end if;

    if TG_OP = 'DELETE' or (TG_OP = 'UPDATE' and (new.role <> 'admin' or new.is_active = false)) then
      select count(*) into v_other_admins
      from public.household_members
      where household_id = old.household_id
        and id <> old.id
        and role = 'admin'
        and is_active = true;

      if v_other_admins = 0 then
        raise exception 'A household must have at least one active admin.';
      end if;
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_guard_last_admin on public.household_members;
create trigger trg_guard_last_admin
  before update or delete on public.household_members
  for each row execute function public.guard_last_admin();

-- Block adding/deleting purchases inside a finalized month
create or replace function public.guard_finalized_month()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household_id uuid;
  v_month_key text;
  v_status text;
begin
  v_household_id := coalesce(new.household_id, old.household_id);
  v_month_key := coalesce(new.month_key, old.month_key);

  select status into v_status
  from public.monthly_closings
  where household_id = v_household_id
    and month_key = v_month_key;

  if v_status = 'finalized' then
    raise exception 'This month (%) is finalized. Ask the household admin to reopen it before editing purchases.', v_month_key;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_guard_finalized_month_ins on public.purchases;
create trigger trg_guard_finalized_month_ins
  before insert or delete on public.purchases
  for each row execute function public.guard_finalized_month();

-- Automatically notify all other active household members when a purchase is added
create or replace function public.notify_on_purchase_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_buyer_name text;
  v_currency text;
begin
  select full_name into v_buyer_name from public.profiles where id = new.paid_by;
  select currency into v_currency from public.households where id = new.household_id;

  insert into public.notifications (
    household_id,
    recipient_id,
    actor_id,
    purchase_id,
    type,
    title,
    message
  )
  select
    new.household_id,
    hm.user_id,
    new.paid_by,
    new.id,
    'purchase_added',
    coalesce(v_buyer_name, 'A roommate') || ' added groceries',
    coalesce(v_buyer_name, 'A roommate') || ' spent ' || to_char(new.amount, 'FM999,999,990.00') || ' ' || coalesce(v_currency, 'SAR')
      || case when new.description is not null and length(trim(new.description)) > 0 then ' — ' || new.description else '' end
  from public.household_members hm
  where hm.household_id = new.household_id
    and hm.is_active = true
    and hm.user_id <> new.paid_by;

  return new;
end;
$$;

drop trigger if exists trg_notify_on_purchase_insert on public.purchases;
create trigger trg_notify_on_purchase_insert
  after insert on public.purchases
  for each row execute function public.notify_on_purchase_insert();

-- ----------------------------------------------------------------------------
-- 5. RPCs FOR HOUSEHOLDS, INVITES & MONTH-END SETTLEMENT
-- ----------------------------------------------------------------------------

create or replace function public.create_household(p_name text, p_currency text default 'SAR')
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household public.households;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if length(trim(coalesce(p_name, ''))) = 0 then
    raise exception 'Household name is required';
  end if;

  -- Ensure profile row exists in case user signed up prior to migration
  insert into public.profiles (id, full_name, email)
  select
    u.id,
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1), 'Roommate'),
    u.email
  from auth.users u
  where u.id = auth.uid()
  on conflict (id) do nothing;

  insert into public.households (name, currency, created_by)
  values (trim(p_name), coalesce(nullif(trim(p_currency), ''), 'SAR'), auth.uid())
  returning * into v_household;

  insert into public.household_members (household_id, user_id, role, is_active)
  values (v_household.id, auth.uid(), 'admin', true);

  insert into public.household_invitations (household_id, created_by)
  values (v_household.id, auth.uid());

  return v_household;
end;
$$;

create or replace function public.get_invite_preview(p_token_or_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household public.households;
  v_member_count integer;
begin
  select h.* into v_household
  from public.household_invitations hi
  join public.households h on h.id = hi.household_id
  where hi.token = trim(p_token_or_code)
    and hi.revoked = false
    and hi.expires_at > now()
  limit 1;

  if v_household.id is null then
    select h.* into v_household
    from public.households h
    where upper(h.invite_code) = upper(trim(p_token_or_code))
    limit 1;
  end if;

  if v_household.id is null then
    return null;
  end if;

  select count(*) into v_member_count
  from public.household_members
  where household_id = v_household.id
    and is_active = true;

  return jsonb_build_object(
    'id', v_household.id,
    'name', v_household.name,
    'currency', v_household.currency,
    'member_count', v_member_count
  );
end;
$$;

create or replace function public.join_household_by_invite(p_token_or_code text)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  v_household public.households;
  v_user_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  -- Ensure profile row exists
  insert into public.profiles (id, full_name, email)
  select
    u.id,
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1), 'Roommate'),
    u.email
  from auth.users u
  where u.id = auth.uid()
  on conflict (id) do nothing;

  select h.* into v_household
  from public.household_invitations hi
  join public.households h on h.id = hi.household_id
  where hi.token = trim(p_token_or_code)
    and hi.revoked = false
    and hi.expires_at > now()
  limit 1;

  if v_household.id is null then
    select h.* into v_household
    from public.households h
    where upper(h.invite_code) = upper(trim(p_token_or_code))
    limit 1;
  end if;

  if v_household.id is null then
    raise exception 'Invalid or expired invitation link or code.';
  end if;

  insert into public.household_members (household_id, user_id, role, is_active)
  values (v_household.id, auth.uid(), 'member', true)
  on conflict (household_id, user_id) do update
    set is_active = true;

  select full_name into v_user_name from public.profiles where id = auth.uid();

  insert into public.notifications (household_id, recipient_id, actor_id, type, title, message)
  select
    v_household.id,
    hm.user_id,
    auth.uid(),
    'member_joined',
    coalesce(v_user_name, 'A new roommate') || ' joined ' || v_household.name,
    coalesce(v_user_name, 'A new roommate') || ' is now part of your shared kitchen.'
  from public.household_members hm
  where hm.household_id = v_household.id
    and hm.is_active = true
    and hm.user_id <> auth.uid();

  return v_household;
end;
$$;

-- Confirm eligible members for a given month (Admin only)
create or replace function public.confirm_monthly_members(
  p_household_id uuid,
  p_month_key text,
  p_eligible_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_household_admin(p_household_id) then
    raise exception 'Only household admins can confirm the monthly roommate list.';
  end if;

  if coalesce(array_length(p_eligible_user_ids, 1), 0) = 0 then
    raise exception 'At least one eligible roommate must be selected.';
  end if;

  insert into public.monthly_closings (household_id, month_key, members_confirmed)
  values (p_household_id, p_month_key, true)
  on conflict (household_id, month_key) do update
    set members_confirmed = true,
        updated_at = now();

  delete from public.monthly_closing_members
  where household_id = p_household_id
    and month_key = p_month_key;

  insert into public.monthly_closing_members (household_id, month_key, user_id, is_eligible)
  select
    p_household_id,
    p_month_key,
    hm.user_id,
    hm.user_id = any(p_eligible_user_ids)
  from public.household_members hm
  where hm.household_id = p_household_id
    and hm.is_active = true;
end;
$$;

-- Finalize a month and generate settlement instructions (Admin only)
create or replace function public.finalize_month(
  p_household_id uuid,
  p_month_key text
)
returns public.monthly_closings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_closing public.monthly_closings;
  v_total numeric(12, 2);
  v_count integer;
  v_share numeric(12, 2);
  v_admin_name text;
  v_currency text;
  v_debtor record;
  v_creditor record;
  v_transfer numeric(12, 2);
  v_debt_rem numeric(12, 2);
  v_cred_rem numeric(12, 2);
begin
  if not public.is_household_admin(p_household_id) then
    raise exception 'Only household admins can finalize a month.';
  end if;

  if not exists (
    select 1 from public.monthly_closing_members
    where household_id = p_household_id and month_key = p_month_key
  ) then
    insert into public.monthly_closing_members (household_id, month_key, user_id, is_eligible)
    select p_household_id, p_month_key, user_id, true
    from public.household_members
    where household_id = p_household_id and is_active = true
    on conflict (household_id, month_key, user_id) do nothing;
  end if;

  select count(*) into v_count
  from public.monthly_closing_members
  where household_id = p_household_id
    and month_key = p_month_key
    and is_eligible = true;

  if v_count = 0 then
    raise exception 'At least one eligible roommate is required to finalize the month.';
  end if;

  select coalesce(sum(amount), 0) into v_total
  from public.purchases
  where household_id = p_household_id
    and month_key = p_month_key;

  v_share := round(v_total / v_count, 2);

  insert into public.monthly_closings (
    household_id, month_key, status, members_confirmed,
    total_expenses, eligible_count, per_person_share,
    finalized_by, finalized_at
  )
  values (
    p_household_id, p_month_key, 'finalized', true,
    v_total, v_count, v_share,
    auth.uid(), now()
  )
  on conflict (household_id, month_key) do update
    set status = 'finalized',
        members_confirmed = true,
        total_expenses = excluded.total_expenses,
        eligible_count = excluded.eligible_count,
        per_person_share = excluded.per_person_share,
        finalized_by = auth.uid(),
        finalized_at = now(),
        updated_at = now()
  returning * into v_closing;

  delete from public.settlements
  where household_id = p_household_id and month_key = p_month_key;

  create temp table tmp_balances on commit drop as
  select
    mem.user_id,
    coalesce(p.paid, 0) as paid,
    round(coalesce(p.paid, 0) - (v_total / v_count), 2) as net_balance
  from public.monthly_closing_members mem
  left join (
    select paid_by, sum(amount) as paid
    from public.purchases
    where household_id = p_household_id and month_key = p_month_key
    group by paid_by
  ) p on p.paid_by = mem.user_id
  where mem.household_id = p_household_id
    and mem.month_key = p_month_key
    and mem.is_eligible = true;

  for v_debtor in
    select user_id, abs(net_balance) as owes
    from tmp_balances
    where net_balance < -0.009
    order by net_balance asc
  loop
    v_debt_rem := v_debtor.owes;
    for v_creditor in
      select user_id, net_balance as receivable
      from tmp_balances
      where net_balance > 0.009
      order by net_balance desc
    loop
      exit when v_debt_rem <= 0.009;
      select net_balance into v_cred_rem from tmp_balances where user_id = v_creditor.user_id;
      continue when v_cred_rem <= 0.009;

      v_transfer := round(least(v_debt_rem, v_cred_rem), 2);
      if v_transfer > 0.009 then
        insert into public.settlements (
          household_id, month_key, from_user_id, to_user_id, amount
        ) values (
          p_household_id, p_month_key, v_debtor.user_id, v_creditor.user_id, v_transfer
        );
        v_debt_rem := round(v_debt_rem - v_transfer, 2);
        update tmp_balances
        set net_balance = round(net_balance - v_transfer, 2)
        where user_id = v_creditor.user_id;
      end if;
    end loop;
  end loop;

  select full_name into v_admin_name from public.profiles where id = auth.uid();
  select currency into v_currency from public.households where id = p_household_id;

  insert into public.notifications (household_id, recipient_id, actor_id, type, title, message)
  select
    p_household_id,
    hm.user_id,
    auth.uid(),
    'month_finalized',
    p_month_key || ' finalized',
    coalesce(v_admin_name, 'Admin') || ' finalized ' || p_month_key || '. Total: '
      || to_char(v_total, 'FM999,999,990.00') || ' ' || coalesce(v_currency, 'SAR')
      || ' (' || to_char(v_share, 'FM999,999,990.00') || ' ' || coalesce(v_currency, 'SAR') || ' per person).'
  from public.household_members hm
  where hm.household_id = p_household_id
    and hm.is_active = true
    and hm.user_id <> auth.uid();

  return v_closing;
end;
$$;

-- Reopen a finalized month (Admin only)
create or replace function public.reopen_month(
  p_household_id uuid,
  p_month_key text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_name text;
begin
  if not public.is_household_admin(p_household_id) then
    raise exception 'Only household admins can reopen a finalized month.';
  end if;

  update public.monthly_closings
  set status = 'open',
      reopened_by = auth.uid(),
      reopened_at = now(),
      updated_at = now()
  where household_id = p_household_id
    and month_key = p_month_key;

  delete from public.settlements
  where household_id = p_household_id
    and month_key = p_month_key;

  select full_name into v_admin_name from public.profiles where id = auth.uid();

  insert into public.notifications (household_id, recipient_id, actor_id, type, title, message)
  select
    p_household_id,
    hm.user_id,
    auth.uid(),
    'month_reopened',
    p_month_key || ' reopened',
    coalesce(v_admin_name, 'Admin') || ' reopened ' || p_month_key || ' for edits.'
  from public.household_members hm
  where hm.household_id = p_household_id
    and hm.is_active = true
    and hm.user_id <> auth.uid();
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('purchase-media', 'purchase-media', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "purchase_media_select" on storage.objects;
create policy "purchase_media_select" on storage.objects
  for select using (
    bucket_id = 'purchase-media'
    and public.is_household_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "purchase_media_insert" on storage.objects;
create policy "purchase_media_insert" on storage.objects
  for insert with check (
    bucket_id = 'purchase-media'
    and public.is_household_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "purchase_media_delete" on storage.objects;
create policy "purchase_media_delete" on storage.objects
  for delete using (
    bucket_id = 'purchase-media'
    and public.is_household_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "avatars_select" on storage.objects;
create policy "avatars_select" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_insert" on storage.objects;
create policy "avatars_insert" on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update" on storage.objects;
create policy "avatars_update" on storage.objects
  for update using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 7. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'purchases'
  ) then
    alter publication supabase_realtime add table public.purchases;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'purchase_images'
  ) then
    alter publication supabase_realtime add table public.purchase_images;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'monthly_closings'
  ) then
    alter publication supabase_realtime add table public.monthly_closings;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'monthly_closing_members'
  ) then
    alter publication supabase_realtime add table public.monthly_closing_members;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'settlements'
  ) then
    alter publication supabase_realtime add table public.settlements;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'household_members'
  ) then
    alter publication supabase_realtime add table public.household_members;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 8. EXPLICIT ROLE GRANTS FOR SUPABASE API
-- ----------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke all on function public.create_household(text, text) from public;
grant execute on function public.create_household(text, text) to authenticated;

revoke all on function public.join_household_by_invite(text) from public;
grant execute on function public.join_household_by_invite(text) to authenticated;

revoke all on function public.confirm_monthly_members(uuid, text, uuid[]) from public;
grant execute on function public.confirm_monthly_members(uuid, text, uuid[]) to authenticated;

revoke all on function public.finalize_month(uuid, text) from public;
grant execute on function public.finalize_month(uuid, text) to authenticated;

revoke all on function public.reopen_month(uuid, text) from public;
grant execute on function public.reopen_month(uuid, text) to authenticated;

grant execute on function public.get_invite_preview(text) to anon, authenticated;
