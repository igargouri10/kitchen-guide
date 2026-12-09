-- RLS guard (design 7b): fail if any table in an app-owned schema lacks enabled+forced RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is_empty(
  $$ select n.nspname || '.' || c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('app','raw','staging','marts','dq')
       and c.relkind in ('r','p')
       and not c.relrowsecurity $$,
  'every table in app/raw/staging/marts/dq has row level security enabled');

select is_empty(
  $$ select n.nspname || '.' || c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('app','raw','staging','marts','dq')
       and c.relkind in ('r','p')
       and not c.relforcerowsecurity $$,
  'every table in app/raw/staging/marts/dq has row level security forced');

select isnt_empty(
  $$ select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'app' and c.relkind = 'r' $$,
  'guard is not vacuous: app schema has tables');

select is_empty(
  $$ select table_schema || '.' || table_name
     from information_schema.role_table_grants
     where table_schema = 'public' and grantee in ('anon','authenticated') $$,
  'anon/authenticated hold no table grants in public');

-- M4: receipts. The server-only functions are not executable by API roles, and the bucket is private.
select ok(
  not has_function_privilege('anon', 'app.match_receipt_lines(text[])', 'execute')
  and not has_function_privilege('authenticated', 'app.match_receipt_lines(text[])', 'execute')
  and not has_function_privilege('authenticated', 'app.confirm_receipt(uuid,uuid,text,text,text,text,date,jsonb)', 'execute')
  and not has_function_privilege('anon', 'app.expired_receipt_images(int)', 'execute'),
  'receipt server functions are not executable by anon or authenticated');

select ok(
  not has_table_privilege('authenticated', 'app.receipts', 'insert')
  and not has_table_privilege('authenticated', 'app.receipts', 'update')
  and not has_table_privilege('authenticated', 'app.receipt_lines', 'insert')
  and not has_table_privilege('authenticated', 'app.receipt_lines', 'update'),
  'signed-in users cannot write receipts or receipt lines directly');

select is((select count(*)::int from storage.buckets where id = 'receipts' and not public), 1,
          'receipts bucket exists and is private');

select * from finish();
rollback;
