-- Live store lookups: the server (service_role) spends Kroger quota only through
-- app.try_consume_web_lookup(), which stops at 7,000 calls a day on the counter it
-- shares with the daily price job. Migration …0011 revoked execute from anon/authenticated
-- (the anon key ships in the browser, so a direct rpc loop could drain the cap).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

delete from app.api_call_counter where provider = 'kroger';

-- anon can no longer spend a lookup directly: execute was revoked.
set local role anon;
select throws_ok($$ select app.try_consume_web_lookup() $$, '42501', null,
  'anon cannot call try_consume_web_lookup (execute revoked)');
reset role;

-- the server spends it as service_role.
set local role service_role;
select is(app.try_consume_web_lookup(), true, 'service_role can spend one lookup');
reset role;
select is((select calls from app.api_call_counter where provider = 'kroger'), 1, 'the lookup was counted');

update app.api_call_counter set calls = 7000 where provider = 'kroger';
set local role service_role;
select is(app.try_consume_web_lookup(), false, 'lookups stop at 7,000 a day');
reset role;
select is((select calls from app.api_call_counter where provider = 'kroger'), 7000, 'a refused lookup is not counted');

select * from finish();
rollback;
