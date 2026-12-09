-- Anon smoke test (design 7b): anon reads 0 rows or is denied on every app table.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- seed one row in a user-owned table as the migration role
insert into auth.users (id, aud, role, email, raw_user_meta_data)
values ('aaaaaaaa-0000-0000-0000-000000000001','authenticated','authenticated','seed@example.test', '{"age_13_plus":"true"}');
insert into app.user_prefs (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');

-- returns the number of app tables where anon could read at least one row
create function pg_temp.anon_leaks() returns text language plpgsql as $$
declare t record; n bigint; leaks text := '';
begin
  -- public-read reference tables (recipes, cuisines, steps, ingredients) are readable by design
  for t in select tablename from pg_tables where schemaname = 'app'
             and tablename not in ('cuisines','recipes','recipe_steps','recipe_ingredients') loop
    begin
      set local role anon;
      execute format('select count(*) from app.%I', t.tablename) into n;
      reset role;
      if n > 0 then leaks := leaks || t.tablename || ' '; end if;
    exception when insufficient_privilege then
      reset role;  -- permission denied is the expected outcome
    end;
  end loop;
  reset role;
  return leaks;
end $$;

select is(pg_temp.anon_leaks(), '', 'anon reads 0 rows (or is denied) on every non-reference app table');

set local role anon;
select throws_ok($$ select * from app.user_prefs $$, '42501', null, 'anon denied on user_prefs');
select throws_ok($$ select * from app.api_call_counter $$, '42501', null, 'anon denied on api_call_counter');
select throws_ok($$ insert into app.cuisines (slug, name) values ('x','X') $$, '42501', null, 'anon cannot write reference tables');
select throws_ok($$ select app.try_consume_api_call('kroger', 10) $$, '42501', null, 'anon cannot call kill-switch function');
select throws_ok($$ select * from marts.dim_product $$, '42501', null, 'anon cannot read marts');
select throws_ok($$ select * from app.receipts $$, '42501', null, 'anon denied on receipts');
select throws_ok($$ select app.product_search('milk', 5) $$, '42501', null, 'anon cannot call product_search');
reset role;

select * from finish();
rollback;
