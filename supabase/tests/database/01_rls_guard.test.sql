-- RLS guard (design 7b): fail if any table in an app-owned schema lacks enabled+forced RLS.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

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

select * from finish();
rollback;
