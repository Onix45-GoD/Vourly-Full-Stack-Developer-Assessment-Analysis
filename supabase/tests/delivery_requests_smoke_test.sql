-- Smoke test for public.delivery_requests (Stage 7 baseline).
--
-- HOW TO RUN
--   Supabase: Dashboard > SQL Editor > paste this whole file > Run.
--   psql:     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/delivery_requests_smoke_test.sql
--
-- Run it as the table owner (the SQL Editor's default "postgres" role).
--
-- HOW TO READ THE RESULT
--   Pass: no error, and the final query returns one row with
--         leftover_test_rows = 0.
--   Fail: an error whose message starts with "SMOKE TEST FAILED" and names the
--         check. Nothing is left behind either way.
--
-- SAFETY
--   Everything runs inside one transaction that is rolled back at the end, so
--   no test row, helper function or setting change survives. All data is
--   synthetic: names start with "SMOKE TEST" and the phone number uses the
--   reserved 555-01xx range.
--
-- EXPECTED VALUES
--   Every expected value below is a literal taken from the assessment brief.
--   None is produced by calling the trigger or any application code.
--
-- SCOPE
--   Section N checks the Stage 7 access baseline: no role can use the table
--   through the API. When a later migration grants public INSERT and staff
--   SELECT, section N must be updated to match.

begin;

-- Helper: insert the five customer columns and compare what was stored.
create function pg_temp.expect_request(
  p_check text, p_zip_code text, p_bale_type text, p_bale_count integer,
  e_outcome text, e_distance_miles numeric, e_zone text,
  e_delivery_fee_cents integer, e_minimum_bales integer, e_additional_bales integer
) returns void
language plpgsql
as $$
declare
  r public.delivery_requests;
begin
  insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count)
  values ('SMOKE TEST ' || p_check, '+13525550100', p_zip_code, p_bale_type, p_bale_count)
  returning * into r;

  if (r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales)
     is distinct from
     (e_outcome, e_distance_miles, e_zone, e_delivery_fee_cents, e_minimum_bales, e_additional_bales)
  then
    raise exception 'SMOKE TEST FAILED [%]: stored (%, %, %, %, %, %), expected (%, %, %, %, %, %)',
      p_check,
      r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales,
      e_outcome, e_distance_miles, e_zone, e_delivery_fee_cents, e_minimum_bales, e_additional_bales;
  end if;

  if r.customer_name <> 'SMOKE TEST ' || p_check or r.phone <> '+13525550100'
     or r.zip_code <> p_zip_code or r.bale_type <> p_bale_type or r.bale_count <> p_bale_count
  then
    raise exception 'SMOKE TEST FAILED [%]: customer input was changed on insert', p_check;
  end if;
end;
$$;

-- Helper: run a statement that must fail with the given SQLSTATE.
create function pg_temp.expect_rejected(p_check text, p_sqlstate text, p_statement text)
returns void
language plpgsql
as $$
begin
  begin
    execute p_statement;
  exception when others then
    if sqlstate = p_sqlstate then
      return;
    end if;
    raise exception 'SMOKE TEST FAILED [%]: expected SQLSTATE %, got % (%)',
      p_check, p_sqlstate, sqlstate, sqlerrm;
  end;
  raise exception 'SMOKE TEST FAILED [%]: the statement was accepted but must be rejected', p_check;
end;
$$;

-------------------------------------------------------------------------------
-- A to H: the delivery rules.
--                           check                          ZIP      type        n   outcome            miles  zone      fee   min  add
-------------------------------------------------------------------------------
select pg_temp.expect_request('A Zone 1 eligible',          '32696', '3-string', 10, 'eligible',         3.0, 'zone_1', 4000,  10,   0);
select pg_temp.expect_request('B Zone 1 below minimum',     '32696', '2-string', 14, 'below_minimum',    3.0, 'zone_1', 4000,  15,   1);
select pg_temp.expect_request('C Zone 1 boundary 25.0',     '32621', '3-string', 10, 'eligible',        25.0, 'zone_1', 4000,  10,   0);
select pg_temp.expect_request('D Zone 2 eligible at 25.1',  '32669', '3-string', 25, 'eligible',        25.1, 'zone_2', 5500,  25,   0);
select pg_temp.expect_request('E Zone 2 below minimum',     '34470', '2-string', 39, 'below_minimum',   40.0, 'zone_2', 5500,  40,   1);
select pg_temp.expect_request('F Zone 2 boundary 40.0',     '34470', '2-string', 40, 'eligible',        40.0, 'zone_2', 5500,  40,   0);
select pg_temp.expect_request('G custom quote at 40.1',     '32601', '3-string', 25, 'custom_quote',    40.1, 'custom', null, null, null);
select pg_temp.expect_request('H unsupported ZIP',          '00501', '3-string', 10, 'unsupported_zip', null,  null,    null, null, null);

-- Further rule coverage: each minimum, one below each minimum, several below,
-- the same order on both sides of the 25.0 boundary, and the integer maximum.
select pg_temp.expect_request('A2 Zone 1 two-string at 15', '32696', '2-string', 15, 'eligible',         3.0, 'zone_1', 4000,  15,   0);
select pg_temp.expect_request('A3 Zone 1 three-string 9',   '32621', '3-string',  9, 'below_minimum',   25.0, 'zone_1', 4000,  10,   1);
select pg_temp.expect_request('A4 Zone 1 one bale',         '32696', '3-string',  1, 'below_minimum',    3.0, 'zone_1', 4000,  10,   9);
select pg_temp.expect_request('D2 Zone 2 three-string 24',  '32669', '3-string', 24, 'below_minimum',   25.1, 'zone_2', 5500,  25,   1);
select pg_temp.expect_request('D3 10 bales at 25.1',        '32669', '3-string', 10, 'below_minimum',   25.1, 'zone_2', 5500,  25,  15);
select pg_temp.expect_request('D4 15 two-string at 25.1',   '32669', '2-string', 15, 'below_minimum',   25.1, 'zone_2', 5500,  40,  25);
select pg_temp.expect_request('F2 Zone 2 above minimum',    '34470', '3-string', 500,'eligible',        40.0, 'zone_2', 5500,  25,   0);
select pg_temp.expect_request('G2 custom quote, one bale',  '32601', '2-string',  1, 'custom_quote',    40.1, 'custom', null, null, null);
select pg_temp.expect_request('H2 unsupported 99999',       '99999', '2-string',  1, 'unsupported_zip', null,  null,    null, null, null);
select pg_temp.expect_request('H3 one digit from a fixture','32697', '3-string', 10, 'unsupported_zip', null,  null,    null, null, null);
select pg_temp.expect_request('X integer maximum, Zone 1',  '32696', '3-string', 2147483647, 'eligible', 3.0, 'zone_1', 4000,  10,   0);
select pg_temp.expect_request('X2 integer maximum, custom', '32601', '2-string', 2147483647, 'custom_quote', 40.1, 'custom', null, null, null);

-------------------------------------------------------------------------------
-- I: forged derived values are overwritten by the trigger.
-------------------------------------------------------------------------------
do $$
declare
  r public.delivery_requests;
begin
  -- A below-minimum Zone 2 order dressed up as a free, eligible Zone 1 order.
  insert into public.delivery_requests
    (customer_name, phone, zip_code, bale_type, bale_count,
     outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales)
  values
    ('SMOKE TEST I forged eligible', '+13525550100', '34470', '2-string', 5,
     'eligible', 1.0, 'zone_1', 0, 1, 0)
  returning * into r;

  if (r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales)
     is distinct from ('below_minimum', 40.0, 'zone_2', 5500, 40, 35)
  then
    raise exception 'SMOKE TEST FAILED [I forged eligible]: stored (%, %, %, %, %, %)',
      r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales;
  end if;

  -- An unsupported ZIP dressed up with a distance, zone, fee and minimum.
  insert into public.delivery_requests
    (customer_name, phone, zip_code, bale_type, bale_count,
     outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales)
  values
    ('SMOKE TEST I forged unsupported', '+13525550100', '90210', '3-string', 50,
     'eligible', 3.0, 'zone_1', 4000, 10, 0)
  returning * into r;

  if r.outcome is distinct from 'unsupported_zip'
     or r.distance_miles is not null or r.zone is not null or r.delivery_fee_cents is not null
     or r.minimum_bales is not null or r.additional_bales is not null
  then
    raise exception 'SMOKE TEST FAILED [I forged unsupported]: stored (%, %, %, %, %, %)',
      r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales;
  end if;

  -- A custom-quote ZIP dressed up with a fee and minimum.
  insert into public.delivery_requests
    (customer_name, phone, zip_code, bale_type, bale_count,
     outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales)
  values
    ('SMOKE TEST I forged custom', '+13525550100', '32601', '3-string', 50,
     'eligible', 40.0, 'zone_2', 5500, 25, 0)
  returning * into r;

  if r.outcome is distinct from 'custom_quote' or r.distance_miles is distinct from 40.1
     or r.zone is distinct from 'custom' or r.delivery_fee_cents is not null
     or r.minimum_bales is not null or r.additional_bales is not null
  then
    raise exception 'SMOKE TEST FAILED [I forged custom]: stored (%, %, %, %, %, %)',
      r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales;
  end if;

  -- Explicit NULLs for derived columns are replaced as well.
  insert into public.delivery_requests
    (customer_name, phone, zip_code, bale_type, bale_count,
     outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales)
  values
    ('SMOKE TEST I forged nulls', '+13525550100', '32696', '3-string', 10,
     null, null, null, null, null, null)
  returning * into r;

  if (r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales)
     is distinct from ('eligible', 3.0, 'zone_1', 4000, 10, 0)
  then
    raise exception 'SMOKE TEST FAILED [I forged nulls]: stored (%, %, %, %, %, %)',
      r.outcome, r.distance_miles, r.zone, r.delivery_fee_cents, r.minimum_bales, r.additional_bales;
  end if;
end;
$$;

-------------------------------------------------------------------------------
-- J: a forged id and timestamp are replaced.
-------------------------------------------------------------------------------
do $$
declare
  r public.delivery_requests;
  r2 public.delivery_requests;
  forged_id constant uuid := '00000000-0000-4000-8000-000000000001';
begin
  insert into public.delivery_requests (id, created_at, customer_name, phone, zip_code, bale_type, bale_count)
  values (forged_id, timestamptz '2001-01-01 00:00:00+00', 'SMOKE TEST J forged id', '+13525550100', '32696', '3-string', 10)
  returning * into r;

  if r.id = forged_id then
    raise exception 'SMOKE TEST FAILED [J forged id]: the caller-supplied id was stored';
  end if;
  if r.created_at is distinct from now() then
    raise exception 'SMOKE TEST FAILED [J forged timestamp]: stored %, expected the transaction time %', r.created_at, now();
  end if;
  if r.created_at < timestamptz '2026-01-01 00:00:00+00' then
    raise exception 'SMOKE TEST FAILED [J forged timestamp]: stored a timestamp in the past, %', r.created_at;
  end if;

  -- The same forged id a second time must not collide, because it is never used.
  insert into public.delivery_requests (id, created_at, customer_name, phone, zip_code, bale_type, bale_count)
  values (forged_id, timestamptz '2099-12-31 00:00:00+00', 'SMOKE TEST J forged id again', '+13525550100', '32696', '3-string', 10)
  returning * into r2;

  if r2.id = forged_id or r2.id = r.id then
    raise exception 'SMOKE TEST FAILED [J forged id again]: ids are not freshly generated';
  end if;
  if r2.created_at is distinct from now() then
    raise exception 'SMOKE TEST FAILED [J future timestamp]: stored %', r2.created_at;
  end if;
end;
$$;

-------------------------------------------------------------------------------
-- K: invalid customer data is rejected by the database.
-- 23514 = check_violation, 23502 = not_null_violation, 22003 = numeric_value_out_of_range.
-------------------------------------------------------------------------------

-- Phone.
select pg_temp.expect_rejected('K phone: national format', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '(352) 555-0100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: no plus sign', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: nine digits', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+1352555010', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: eleven digits', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+135255501000', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: area code starts with 1', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+11525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: exchange starts with 0', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13520550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: other country code', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+442079460958', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: trailing newline', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', E'+13525550100\n', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: empty', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K phone: null', '23502',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', null, '32696', '3-string', 10)$q$);

-- ZIP code.
select pg_temp.expect_rejected('K zip: four digits', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '3269', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: six digits', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '326960', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: letter', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32A96', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: ZIP+4', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696-1234', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: leading space', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', ' 32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: trailing newline', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', E'32696\n', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: full-width digits', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', U&'\FF13\FF12\FF16\FF19\FF16', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: empty', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '', '3-string', 10)$q$);
select pg_temp.expect_rejected('K zip: null', '23502',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', null, '3-string', 10)$q$);

-- Bale type.
select pg_temp.expect_rejected('K bale type: 4-string', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '4-string', 10)$q$);
select pg_temp.expect_rejected('K bale type: 3 string', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '3 string', 10)$q$);
select pg_temp.expect_rejected('K bale type: wrong case', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '3-String', 10)$q$);
select pg_temp.expect_rejected('K bale type: invalid, unsupported ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '99999', '4-string', 10)$q$);
select pg_temp.expect_rejected('K bale type: empty', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '', 10)$q$);
select pg_temp.expect_rejected('K bale type: null', '23502',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', null, 10)$q$);

-- Bale count.
select pg_temp.expect_rejected('K bale count: zero', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '3-string', 0)$q$);
select pg_temp.expect_rejected('K bale count: negative', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '3-string', -1)$q$);
select pg_temp.expect_rejected('K bale count: zero, unsupported ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '99999', '3-string', 0)$q$);
select pg_temp.expect_rejected('K bale count: zero, custom ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32601', '3-string', 0)$q$);
select pg_temp.expect_rejected('K bale count: above integer maximum', '22003',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '3-string', 2147483648)$q$);
select pg_temp.expect_rejected('K bale count: null', '23502',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K', '+13525550100', '32696', '3-string', null)$q$);

-- Customer name.
select pg_temp.expect_rejected('K name: 101 characters', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (repeat('a', 101), '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: 101 four-byte characters', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (repeat(U&'\+01F33E', 101), '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: empty', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: spaces only', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('   ', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: leading space', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (' SMOKE TEST K', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: trailing space', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST K ', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: leading no-break space', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (U&'\00A0SMOKE TEST K', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: trailing ideographic space', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (U&'SMOKE TEST K\3000', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: trailing newline', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (E'SMOKE TEST K\n', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: tab inside', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (E'SMOKE\tTEST K', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: line break inside', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (E'SMOKE\nTEST K', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: escape character inside', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (E'SMOKE\x1bTEST K', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: C1 control character inside', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (U&'SMOKE\0085TEST K', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('K name: null', '23502',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values (null, '+13525550100', '32696', '3-string', 10)$q$);

-- Names that must be accepted: the limits and ordinary international names.
do $$
declare
  n integer;
begin
  insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values
    (repeat('a', 100),                 '+13525550100', '32696', '3-string', 10),  -- exactly 100
    (repeat(U&'\+01F33E', 100),        '+13525550100', '32696', '3-string', 10),  -- 100 characters, 400 bytes
    ('X',                              '+13525550100', '32696', '3-string', 10),
    ('SMOKE TEST O''Brien-Smith',      '+13525550100', '32696', '3-string', 10),
    (U&'SMOKE TEST Jos\00E9 \00C1lvarez', '+13525550100', '32696', '3-string', 10),
    (U&'SMOKE TEST \674E\5C0F\9F99',   '+13525550100', '32696', '3-string', 10),
    (U&'SMOKE TEST A\00A0B',           '+13525550100', '32696', '3-string', 10);  -- no-break space inside is fine
  get diagnostics n = row_count;
  if n <> 7 then
    raise exception 'SMOKE TEST FAILED [K valid names]: inserted % of 7 rows', n;
  end if;
end;
$$;

-------------------------------------------------------------------------------
-- L: every stored row has the right NULL / non-NULL structure for its outcome.
-------------------------------------------------------------------------------
do $$
declare
  bad integer;
  outcomes integer;
begin
  select count(*) into bad
  from public.delivery_requests
  where not (
    case outcome
      when 'eligible' then
        distance_miles is not null and zone is not null and delivery_fee_cents is not null
        and minimum_bales is not null and additional_bales is not null and additional_bales = 0
      when 'below_minimum' then
        distance_miles is not null and zone is not null and delivery_fee_cents is not null
        and minimum_bales is not null and additional_bales is not null and additional_bales > 0
      when 'custom_quote' then
        distance_miles is not null and zone is not null and delivery_fee_cents is null
        and minimum_bales is null and additional_bales is null
      when 'unsupported_zip' then
        distance_miles is null and zone is null and delivery_fee_cents is null
        and minimum_bales is null and additional_bales is null
      else false
    end
  );
  if bad <> 0 then
    raise exception 'SMOKE TEST FAILED [L structure]: % rows have the wrong NULL structure', bad;
  end if;

  select count(distinct outcome) into outcomes from public.delivery_requests where customer_name like 'SMOKE TEST%';
  if outcomes <> 4 then
    raise exception 'SMOKE TEST FAILED [L structure]: expected test rows for 4 outcomes, found %', outcomes;
  end if;
end;
$$;

-------------------------------------------------------------------------------
-- M: the constraints hold on their own, with the trigger switched off.
-- This proves the CHECK constraints are a real second layer, including against
-- rows built from NULLs. The ALTER TABLE is undone by the final ROLLBACK.
-------------------------------------------------------------------------------
alter table public.delivery_requests disable trigger delivery_requests_populate_derived_fields;

select pg_temp.expect_rejected('M eligible with every derived value NULL', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10, 'eligible')$q$);
select pg_temp.expect_rejected('M below_minimum with every derived value NULL', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 1, 'below_minimum')$q$);
select pg_temp.expect_rejected('M custom_quote with every derived value NULL', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '32601', '3-string', 10, 'custom_quote')$q$);
-- For an unlisted ZIP the distance and zone are correctly NULL, so only the
-- outcome rule can reject these. They fail only because that rule treats a
-- NULL comparison as false instead of letting it pass.
select pg_temp.expect_rejected('M eligible claimed for an unlisted ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '99999', '3-string', 10, 'eligible')$q$);
select pg_temp.expect_rejected('M below_minimum claimed for an unlisted ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '99999', '3-string', 1, 'below_minimum')$q$);
select pg_temp.expect_rejected('M custom_quote claimed for an unlisted ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '99999', '3-string', 10, 'custom_quote')$q$);
select pg_temp.expect_rejected('M unsupported_zip claimed for a listed ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10, 'unsupported_zip')$q$);
select pg_temp.expect_rejected('M outcome missing', '23502',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10)$q$);
select pg_temp.expect_rejected('M unknown outcome', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome) values ('SMOKE TEST M', '+13525550100', '99999', '3-string', 10, 'confirmed')$q$);
select pg_temp.expect_rejected('M unknown zone', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10, 'eligible', 3.0, 'zone_3', 4000, 10, 0)$q$);
select pg_temp.expect_rejected('M wrong fee', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10, 'eligible', 3.0, 'zone_1', 0, 10, 0)$q$);
select pg_temp.expect_rejected('M Zone 2 fee in Zone 1', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10, 'eligible', 3.0, 'zone_1', 5500, 10, 0)$q$);
select pg_temp.expect_rejected('M wrong minimum for bale type', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '2-string', 10, 'eligible', 3.0, 'zone_1', 4000, 10, 0)$q$);
select pg_temp.expect_rejected('M lowered minimum', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 2, 'eligible', 3.0, 'zone_1', 4000, 1, 0)$q$);
select pg_temp.expect_rejected('M eligible below the minimum', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 9, 'eligible', 3.0, 'zone_1', 4000, 10, 0)$q$);
select pg_temp.expect_rejected('M below_minimum at the minimum', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10, 'below_minimum', 3.0, 'zone_1', 4000, 10, 0)$q$);
select pg_temp.expect_rejected('M wrong additional bales', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 7, 'below_minimum', 3.0, 'zone_1', 4000, 10, 1)$q$);
select pg_temp.expect_rejected('M wrong distance for the ZIP', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32669', '3-string', 10, 'eligible', 25.0, 'zone_1', 4000, 10, 0)$q$);
select pg_temp.expect_rejected('M 25.1 miles placed in Zone 1', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32669', '3-string', 10, 'eligible', 25.1, 'zone_1', 4000, 10, 0)$q$);
select pg_temp.expect_rejected('M 25.0 miles placed in Zone 2', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32621', '3-string', 25, 'eligible', 25.0, 'zone_2', 5500, 25, 0)$q$);
select pg_temp.expect_rejected('M 40.1 miles placed in Zone 2', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32601', '3-string', 25, 'eligible', 40.1, 'zone_2', 5500, 25, 0)$q$);
select pg_temp.expect_rejected('M 40.0 miles marked custom', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone) values ('SMOKE TEST M', '+13525550100', '34470', '3-string', 25, 'custom_quote', 40.0, 'custom')$q$);
select pg_temp.expect_rejected('M custom quote with a fee', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents) values ('SMOKE TEST M', '+13525550100', '32601', '3-string', 25, 'custom_quote', 40.1, 'custom', 5500)$q$);
select pg_temp.expect_rejected('M custom quote with a minimum', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, minimum_bales) values ('SMOKE TEST M', '+13525550100', '32601', '3-string', 25, 'custom_quote', 40.1, 'custom', 25)$q$);
select pg_temp.expect_rejected('M unsupported ZIP given a distance', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles) values ('SMOKE TEST M', '+13525550100', '99999', '3-string', 10, 'unsupported_zip', 3.0)$q$);
select pg_temp.expect_rejected('M unsupported ZIP given a zone and fee', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '99999', '3-string', 10, 'eligible', 3.0, 'zone_1', 4000, 10, 0)$q$);
select pg_temp.expect_rejected('M custom outcome in Zone 1', '23514',
  $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales) values ('SMOKE TEST M', '+13525550100', '32696', '3-string', 10, 'custom_quote', 3.0, 'zone_1', 4000, 10, 0)$q$);

-- With the trigger off, a fully correct hand-built row is still accepted, which
-- shows the constraints reject wrong rows and not every row.
do $$
declare
  n integer;
begin
  insert into public.delivery_requests
    (customer_name, phone, zip_code, bale_type, bale_count, outcome, distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales)
  values
    ('SMOKE TEST M correct eligible',  '+13525550100', '32696', '3-string', 10, 'eligible',        3.0,  'zone_1', 4000, 10,   0),
    ('SMOKE TEST M correct below',     '+13525550100', '34470', '2-string', 39, 'below_minimum',   40.0, 'zone_2', 5500, 40,   1),
    ('SMOKE TEST M correct custom',    '+13525550100', '32601', '3-string', 25, 'custom_quote',    40.1, 'custom', null, null, null),
    ('SMOKE TEST M correct unsupported','+13525550100','00501', '3-string', 10, 'unsupported_zip', null, null,     null, null, null);
  get diagnostics n = row_count;
  if n <> 4 then
    raise exception 'SMOKE TEST FAILED [M correct rows]: inserted % of 4 rows', n;
  end if;
end;
$$;

alter table public.delivery_requests enable trigger delivery_requests_populate_derived_fields;

-------------------------------------------------------------------------------
-- N: Stage 7 access baseline. RLS is on, there are no policies, the API roles
-- hold no privileges, and the trigger function is not callable.
-------------------------------------------------------------------------------
do $$
declare
  v_rls boolean;
  v_policies integer;
  v_grants integer;
  v_role text;
  v_privilege text;
begin
  select relrowsecurity into v_rls from pg_catalog.pg_class where oid = 'public.delivery_requests'::regclass;
  if v_rls is not true then
    raise exception 'SMOKE TEST FAILED [N RLS]: row level security is not enabled';
  end if;

  select count(*) into v_policies from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'delivery_requests';
  if v_policies <> 0 then
    raise exception 'SMOKE TEST FAILED [N policies]: expected no policies in Stage 7, found %', v_policies;
  end if;

  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_privilege in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      if has_table_privilege(v_role, 'public.delivery_requests', v_privilege) then
        raise exception 'SMOKE TEST FAILED [N privileges]: role % has % on the table', v_role, v_privilege;
      end if;
    end loop;
    if has_any_column_privilege(v_role, 'public.delivery_requests', 'SELECT, INSERT, UPDATE, REFERENCES') then
      raise exception 'SMOKE TEST FAILED [N privileges]: role % has a column-level privilege', v_role;
    end if;
    if has_function_privilege(v_role, 'public.populate_delivery_request_derived_fields()', 'EXECUTE') then
      raise exception 'SMOKE TEST FAILED [N function]: role % can execute the trigger function', v_role;
    end if;
  end loop;

  select count(*) into v_grants
  from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'delivery_requests' and grantee = 'PUBLIC';
  if v_grants <> 0 then
    raise exception 'SMOKE TEST FAILED [N privileges]: PUBLIC holds % table privileges', v_grants;
  end if;
end;
$$;

-- The trigger function cannot be called directly, even by the owner.
select pg_temp.expect_rejected('N trigger function called directly', '0A000',
  $q$select public.populate_delivery_request_derived_fields()$q$);

-- Acting as each API role, every operation is refused (42501 = insufficient_privilege).
do $$
declare
  v_role text;
  v_statement text;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_statement in array array[
      $q$insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count) values ('SMOKE TEST N', '+13525550100', '32696', '3-string', 10)$q$,
      $q$select count(*) from public.delivery_requests$q$,
      $q$update public.delivery_requests set bale_count = 1$q$,
      $q$delete from public.delivery_requests$q$
    ] loop
      execute format('set local role %I', v_role);
      begin
        execute v_statement;
        reset role;
        raise exception 'SMOKE TEST FAILED [N as %]: statement was allowed: %', v_role, v_statement;
      exception
        when insufficient_privilege then
          reset role;
      end;
    end loop;
  end loop;
end;
$$;

-- Everything above is discarded here.
rollback;

-- Reached only when no check raised an error. leftover_test_rows must be 0.
select
  'delivery_requests smoke test completed with no failed check' as result,
  (select count(*) from public.delivery_requests where customer_name like 'SMOKE TEST%') as leftover_test_rows;
