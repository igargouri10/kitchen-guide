-- Live store lookups: the site (anon) spends Kroger quota only through app.try_consume_web_lookup(),
-- which stops at 7,000 calls a day on the counter it shares with the daily price job.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

delete from app.api_call_counter where provider = 'kroger';

set local role anon;
select is(app.try_consume_web_lookup(), true, 'anon can spend one lookup');
select throws_ok($$ select app.try_consume_api_call('kroger', 100000) $$, '42501', null,
  'anon cannot call the raw cap function with its own ceiling');
reset role;

select is((select calls from app.api_call_counter where provider = 'kroger'), 1, 'the lookup was counted');

update app.api_call_counter set calls = 7000 where provider = 'kroger';
set local role anon;
select is(app.try_consume_web_lookup(), false, 'lookups stop at 7,000 a day');
reset role;
select is((select calls from app.api_call_counter where provider = 'kroger'), 7000, 'a refused lookup is not counted');

select * from finish();
rollback;
