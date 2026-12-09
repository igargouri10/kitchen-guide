-- Recipe discovery: the site (anon) spends Spoonacular quota only through
-- app.try_consume_spoonacular_call(), which stops at 38 calls a day.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

delete from app.api_call_counter where provider = 'spoonacular';

set local role anon;
select is(app.try_consume_spoonacular_call(), true, 'anon can spend one call');
reset role;

select is((select calls from app.api_call_counter where provider = 'spoonacular'), 1, 'the call was counted');

update app.api_call_counter set calls = 37 where provider = 'spoonacular';
set local role anon;
select is(app.try_consume_spoonacular_call(), true, 'call 38 is allowed');
select is(app.try_consume_spoonacular_call(), false, 'calls stop at 38 a day');
reset role;
select is((select calls from app.api_call_counter where provider = 'spoonacular'), 38, 'a refused call is not counted');

select * from finish();
rollback;
