-- Kill switch: try_consume_api_call stops at the cap.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is(app.try_consume_api_call('kroger', 2), true,  'call 1 allowed');
select is(app.try_consume_api_call('kroger', 2), true,  'call 2 allowed');
select is(app.try_consume_api_call('kroger', 2), false, 'call 3 refused at cap 2');
select is(app.try_consume_api_call('spoonacular', 0), false, 'cap 0 refuses everything');
select is((select calls from app.api_call_counter where provider = 'kroger'), 2, 'counter stops at cap');

select * from finish();
rollback;
