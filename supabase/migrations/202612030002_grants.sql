-- ============================================================================
-- MessMate — Phase 2: Explicit Schema & Table Grants for Supabase Roles
-- Ensures authenticated users can query tables protected by RLS, and anon users
-- can preview invite links via get_invite_preview().
-- ============================================================================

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
