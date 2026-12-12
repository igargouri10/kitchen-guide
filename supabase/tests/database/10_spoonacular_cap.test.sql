-- Recipe discovery: the server (service_role) spends Spoonacular quota only through
-- app.try_consume_spoonacular_call(), which stops at 38 calls a day. Migration …0011
-- revoked execute from anon/authenticated (the anon key ships in the browser).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

delete from app.api_call_counter where provider = 'spoonacular';

-- anon can no longer spend a call directly: execute was revoked.
set local role anon;
select throws_ok($$ select app.try_consume_spoonacular_call() $$, '42501', null,
  'anon cannot call try_consume_spoonacular_call (execute revoked)');
reset role;

-- the server spends it as service_role.
set local role service_role;
select is(app.try_consume_spoonacular_call(), true, 'service_role can spend one call');
reset role;
select is((select calls from app.api_call_counter where provider = 'spoonacular'), 1, 'the call was counted');

update app.api_call_counter set calls = 37 where provider = 'spoonacular';
set local role service_role;
select is(app.try_consume_spoonacular_call(), true, 'call 38 is allowed');
select is(app.try_consume_spoonacular_call(), false, 'calls stop at 38 a day');
reset role;

select * from finish();
rollback;
