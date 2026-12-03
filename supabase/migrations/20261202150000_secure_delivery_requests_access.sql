-- Farmers Direct Hay Delivery Request: access control for delivery_requests.
--
-- Final access model:
--
--   role                          insert (5 input columns)   select          update   delete
--   anon                          yes                        no              no       no
--   authenticated, not staff      yes                        zero rows       no       no
--   authenticated, staff          yes                        yes             no       no
--
-- Two mechanisms work together. A GRANT decides whether a role may run an
-- operation at all; a row level security policy decides which rows it applies
-- to. Both are needed, and both are set here.
--
-- What a caller can never do, whatever they send:
--   * supply id, created_at or any delivery-derived column: there is no INSERT
--     privilege on those columns, and the BEFORE INSERT trigger from the
--     previous migration overwrites them in any case;
--   * read a row back after inserting it without being staff;
--   * update or delete anything.
--
-- service_role is not mentioned in this migration and is left exactly as the
-- project configures it. It bypasses row level security by design and must
-- never be used by the customer-facing application.
--
-- The staff check calls auth.jwt(), which Supabase provides. This migration
-- does not create or replace anything in the auth schema.
--
-- Apply once, after 20261202140000_create_delivery_requests.sql.

begin;

-------------------------------------------------------------------------------
-- 1. Start from nothing.
--
-- Revoking a table privilege also revokes the matching column privileges, but
-- both are written out so the starting point does not depend on that rule.
-- PUBLIC is included because every role also holds whatever PUBLIC holds.
-------------------------------------------------------------------------------

revoke all privileges on table public.delivery_requests
  from public, anon, authenticated;

revoke all privileges (
    id, created_at,
    customer_name, phone, zip_code, bale_type, bale_count,
    outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales
  )
  on table public.delivery_requests
  from public, anon, authenticated;

-------------------------------------------------------------------------------
-- 2. Grant only what the access model needs.
--
-- INSERT is granted on the five customer columns and nothing else. There is
-- deliberately no table-level INSERT: a table-level grant would cover every
-- column, including the derived ones.
--
-- With no SELECT privilege, anon cannot use INSERT ... RETURNING. The
-- application inserts without reading the row back.
-------------------------------------------------------------------------------

grant insert (customer_name, phone, zip_code, bale_type, bale_count)
  on table public.delivery_requests
  to anon, authenticated;

-- SELECT for signed-in users. On its own this shows them nothing: the policy
-- below returns rows to staff only.
grant select
  on table public.delivery_requests
  to authenticated;

-------------------------------------------------------------------------------
-- 3. Row level security.
--
-- Already enabled by the previous migration; stated again so this file is
-- complete on its own. Enabling it twice is harmless.
-------------------------------------------------------------------------------

alter table public.delivery_requests enable row level security;

-- Anyone may submit a request. The row's content is not judged here: the
-- CHECK constraints validate the customer columns and the trigger calculates
-- everything else.
create policy "Customers can submit delivery requests"
  on public.delivery_requests
  for insert
  to anon, authenticated
  with check (true);

-- Only staff may read requests.
--
-- The role comes from app_metadata in the caller's verified JWT. app_metadata
-- can be changed only with the project's secret key; a user cannot edit it.
-- user_metadata is never consulted, because a user can write anything there.
--
-- auth.jwt() is wrapped in a sub-select so PostgreSQL evaluates it once per
-- statement instead of once per row. If there is no JWT, or no role in it, the
-- comparison is NULL and no rows are returned.
create policy "Staff can read delivery requests"
  on public.delivery_requests
  for select
  to authenticated
  using (
    (((select auth.jwt()) -> 'app_metadata') ->> 'role') = 'staff'
  );

-- There is intentionally no UPDATE policy, no DELETE policy, no SELECT policy
-- for anon, and no policy that names service_role.

commit;
