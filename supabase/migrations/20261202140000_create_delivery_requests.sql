-- Farmers Direct Hay Delivery Request: delivery_requests table.
--
-- What this migration does:
--   1. Creates public.delivery_requests with customer-input columns and
--      delivery-derived columns.
--   2. Adds CHECK constraints that re-validate customer input and that keep the
--      derived columns consistent with each other and with the input.
--   3. Adds a BEFORE INSERT trigger that calculates every derived column, the
--      id and the timestamp, overwriting whatever the caller sent.
--   4. Enables Row Level Security with no policies and revokes all table
--      privileges from the API roles, so the table is unreachable through the
--      Supabase Data API until a later migration grants access.
--
-- The delivery rules below mirror lib/delivery/rules.ts and
-- lib/delivery/zip-distances.ts. Change both together.
--
-- The five ZIP distances are synthetic assessment fixtures, not real road
-- distances.
--
-- Apply once. It is not idempotent on purpose: if the table already exists the
-- whole migration fails and changes nothing.

begin;

create table public.delivery_requests (
  -- Identification. Both are assigned by the trigger; a caller's values are discarded.
  id                 uuid        not null default gen_random_uuid(),
  created_at         timestamptz not null default now(),

  -- Customer input.
  customer_name      text        not null,
  phone              text        not null,
  zip_code           text        not null,
  bale_type          text        not null,
  bale_count         integer     not null,

  -- Delivery-derived values. Calculated by the trigger, never accepted from a caller.
  outcome            text        not null,
  distance_miles     numeric(4,1),
  zone               text,
  delivery_fee_cents integer,
  minimum_bales      integer,
  additional_bales   integer,

  constraint delivery_requests_pkey primary key (id),

  ---------------------------------------------------------------------------
  -- Customer input constraints. These repeat lib/validation for callers that
  -- reach the database without going through the application.
  ---------------------------------------------------------------------------

  -- 1 to 100 characters. char_length() counts characters, not bytes.
  constraint delivery_requests_customer_name_length_check
    check (char_length(customer_name) between 1 and 100),

  -- No leading or trailing whitespace. The list is the set JavaScript's
  -- String.prototype.trim() removes, written out because \s is locale-dependent
  -- for characters outside ASCII.
  constraint delivery_requests_customer_name_trimmed_check
    check (
      customer_name !~ '^[\u0009-\u000D    -     　﻿]'
      and customer_name !~ '[\u0009-\u000D    -     　﻿]$'
    ),

  -- No control characters (Unicode category Cc). U+0000 cannot be stored in
  -- PostgreSQL text at all, so the range starts at U+0001.
  constraint delivery_requests_customer_name_no_control_check
    check (customer_name !~ '[\u0001-\u001F\u007F-\u009F]'),

  -- Normalised E.164 for a ten-digit +1 number. This checks the shape only. It
  -- does not check that the number is a US number rather than another +1
  -- country; that is done by libphonenumber-js in the application.
  constraint delivery_requests_phone_format_check
    check (phone ~ '^[+]1[2-9][0-9]{2}[2-9][0-9]{6}$'),

  -- Exactly five ASCII digits, stored as text so leading zeros are kept.
  constraint delivery_requests_zip_code_format_check
    check (zip_code ~ '^[0-9]{5}$'),

  constraint delivery_requests_bale_type_check
    check (bale_type in ('2-string', '3-string')),

  -- The integer type itself caps the value at 2,147,483,647.
  constraint delivery_requests_bale_count_check
    check (bale_count > 0),

  ---------------------------------------------------------------------------
  -- Derived-value constraints. The trigger produces these values; the
  -- constraints make it impossible to store an inconsistent row by any route.
  --
  -- A CHECK passes when its expression is NULL, so every comparison that could
  -- involve a NULL column is written with IS [NOT] NULL, IS NOT DISTINCT FROM
  -- or COALESCE(..., false).
  ---------------------------------------------------------------------------

  constraint delivery_requests_outcome_check
    check (outcome in ('eligible', 'below_minimum', 'custom_quote', 'unsupported_zip')),

  constraint delivery_requests_zone_check
    check (zone is null or zone in ('zone_1', 'zone_2', 'custom')),

  -- The distance is fixed by the ZIP code: one of the five fixtures, or NULL.
  constraint delivery_requests_zip_distance_check
    check (
      distance_miles is not distinct from
        case zip_code
          when '32696' then 3.0
          when '32621' then 25.0
          when '32669' then 25.1
          when '34470' then 40.0
          when '32601' then 40.1
        end
    ),

  -- The zone is fixed by the distance, and the fee and minimum by the zone and
  -- bale type. Both boundaries are inclusive: 25.0 is Zone 1, 40.0 is Zone 2.
  constraint delivery_requests_zone_rules_check
    check (
      case
        when zone is null then
          distance_miles is null
          and delivery_fee_cents is null
          and minimum_bales is null
          and additional_bales is null
        when zone = 'zone_1' then
          distance_miles is not null
          and distance_miles >= 0
          and distance_miles <= 25.0
          and delivery_fee_cents is not distinct from 4000
          and minimum_bales is not distinct from
                case bale_type when '3-string' then 10 when '2-string' then 15 end
          and additional_bales is not null
        when zone = 'zone_2' then
          distance_miles is not null
          and distance_miles > 25.0
          and distance_miles <= 40.0
          and delivery_fee_cents is not distinct from 5500
          and minimum_bales is not distinct from
                case bale_type when '3-string' then 25 when '2-string' then 40 end
          and additional_bales is not null
        when zone = 'custom' then
          distance_miles is not null
          and distance_miles > 40.0
          and delivery_fee_cents is null
          and minimum_bales is null
          and additional_bales is null
        else false
      end
    ),

  -- The outcome is fixed by the zone and the bale count.
  constraint delivery_requests_outcome_rules_check
    check (
      case outcome
        when 'eligible' then
          coalesce(
            zone in ('zone_1', 'zone_2')
            and additional_bales = 0
            and bale_count >= minimum_bales,
            false
          )
        when 'below_minimum' then
          coalesce(
            zone in ('zone_1', 'zone_2')
            and additional_bales > 0
            and additional_bales = minimum_bales - bale_count,
            false
          )
        when 'custom_quote' then
          coalesce(zone = 'custom', false)
        when 'unsupported_zip' then
          zone is null
          and zip_code not in ('32696', '32621', '32669', '34470', '32601')
        else false
      end
    )
);

comment on table public.delivery_requests is
  'Hay delivery requests. Customer input plus delivery values calculated by a BEFORE INSERT trigger. Every valid submission is stored; outcome says whether it qualifies. A stored request is never a confirmed delivery.';
comment on column public.delivery_requests.phone is
  'E.164, +1 followed by ten digits.';
comment on column public.delivery_requests.zip_code is
  'Five digits as text; leading zeros are significant.';
comment on column public.delivery_requests.outcome is
  'eligible, below_minimum, custom_quote or unsupported_zip. Set by trigger.';
comment on column public.delivery_requests.distance_miles is
  'Synthetic assessment distance for the ZIP code, not a measured road distance. NULL for an unsupported ZIP. Set by trigger.';
comment on column public.delivery_requests.delivery_fee_cents is
  'Delivery fee in whole cents (4000 = $40). NULL when no flat fee applies. Set by trigger.';
comment on column public.delivery_requests.additional_bales is
  'Bales still needed to reach the zone minimum; 0 when eligible. Set by trigger.';

-------------------------------------------------------------------------------
-- Trigger: the authoritative source of id, created_at and every derived column.
--
-- SECURITY INVOKER: it runs as the inserting role and needs no extra rights,
-- because it only assigns to NEW and reads no tables.
-- search_path is empty, so nothing can be resolved through a schema a caller
-- controls. Built-in functions are found in pg_catalog, which PostgreSQL
-- always searches, and are schema-qualified here anyway.
-------------------------------------------------------------------------------

create function public.populate_delivery_request_derived_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_distance_miles numeric(4,1);
begin
  -- Never trust a caller's id or timestamp.
  new.id := pg_catalog.gen_random_uuid();
  new.created_at := pg_catalog.now();

  -- Synthetic assessment distances. An unlisted ZIP gives NULL: no distance is
  -- ever invented.
  v_distance_miles :=
    case new.zip_code
      when '32696' then 3.0
      when '32621' then 25.0
      when '32669' then 25.1
      when '34470' then 40.0
      when '32601' then 40.1
    end;

  if v_distance_miles is null then
    new.outcome            := 'unsupported_zip';
    new.distance_miles     := null;
    new.zone               := null;
    new.delivery_fee_cents := null;
    new.minimum_bales      := null;
    new.additional_bales   := null;

  elsif v_distance_miles > 40.0 then
    new.outcome            := 'custom_quote';
    new.distance_miles     := v_distance_miles;
    new.zone               := 'custom';
    new.delivery_fee_cents := null;
    new.minimum_bales      := null;
    new.additional_bales   := null;

  else
    new.distance_miles := v_distance_miles;

    if v_distance_miles <= 25.0 then
      new.zone               := 'zone_1';
      new.delivery_fee_cents := 4000;
      new.minimum_bales      := case new.bale_type when '3-string' then 10 when '2-string' then 15 end;
    else
      new.zone               := 'zone_2';
      new.delivery_fee_cents := 5500;
      new.minimum_bales      := case new.bale_type when '3-string' then 25 when '2-string' then 40 end;
    end if;

    -- minimum_bales is at most 40 and bale_count is at least 1 for any row the
    -- constraints accept, so this subtraction cannot overflow. For an invalid
    -- bale_type or a NULL bale_count the result is NULL and the row is then
    -- rejected by the constraints, which run after this trigger.
    new.additional_bales := greatest(new.minimum_bales - new.bale_count, 0);
    new.outcome :=
      case when new.additional_bales = 0 then 'eligible' else 'below_minimum' end;
  end if;

  return new;
end;
$$;

comment on function public.populate_delivery_request_derived_fields() is
  'BEFORE INSERT trigger function for public.delivery_requests. Overwrites id, created_at and all delivery-derived columns.';

-- PostgreSQL grants EXECUTE on new functions to PUBLIC, and Supabase projects
-- may also grant it to the API roles by default. Revoking keeps the function
-- out of the callable API surface. Two behaviours were confirmed by running
-- this migration on PostgreSQL 19 (PGlite), because the documentation does not
-- state them outright:
--   * the trigger still fires for a role that has no EXECUTE on this function;
--   * calling the function directly fails for every role: "permission denied"
--     without EXECUTE, and "trigger functions can only be called as triggers"
--     with it.
revoke all on function public.populate_delivery_request_derived_fields()
  from public, anon, authenticated;

create trigger delivery_requests_populate_derived_fields
  before insert on public.delivery_requests
  for each row
  execute function public.populate_delivery_request_derived_fields();

-------------------------------------------------------------------------------
-- Fail-closed baseline.
--
-- RLS is on with no policies, which is default-deny for every role that does
-- not bypass RLS. All table privileges are also revoked from the API roles,
-- because Supabase projects may grant them automatically on new tables and
-- "adding policies doesn't take those grants back".
--
-- No access is granted here. A later migration adds the insert and staff-read
-- grants and policies.
-------------------------------------------------------------------------------

alter table public.delivery_requests enable row level security;

revoke all on table public.delivery_requests from public, anon, authenticated;

commit;
