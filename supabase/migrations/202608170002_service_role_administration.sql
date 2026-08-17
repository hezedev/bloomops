-- Supabase's service_role bypasses RLS but still requires SQL privileges.
-- These grants support trusted server/admin tooling; the key must never be
-- exposed to browser code. End-user access remains governed by RLS.
grant all on table
  public.profiles,
  public.employees,
  public.apartments,
  public.audit_log
to service_role;

grant usage, select on all sequences in schema public to service_role;
