-- Live recipe discovery from the website spends Spoonacular's free quota (50 points a day).
-- A recipe search costs 1 point plus 0.01 per result, so a 12-result search is about 1.1 points.
-- The site (anon key) may spend calls only through this function, and only while today's counter
-- is under 38 calls: 38 x 1.12 is at most about 43 points, which leaves headroom under 50.
-- Each successful call to this function counts one API call, and a refused call is not counted.
create or replace function app.try_consume_spoonacular_call()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  return app.try_consume_api_call('spoonacular', 38);
end;
$$;

revoke all on function app.try_consume_spoonacular_call() from public;
grant execute on function app.try_consume_spoonacular_call() to anon, authenticated, service_role;
