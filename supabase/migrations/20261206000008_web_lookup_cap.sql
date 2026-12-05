-- Live store lookups from the website share Kroger's daily quota with the price job.
-- The site (anon key) may spend calls only through this function, and only while today's
-- shared counter is under 7,000, which leaves the daily job (about 1,300 calls) its room
-- under the job's own 9,000 ceiling. Each call to this function counts one API call.
create or replace function app.try_consume_web_lookup()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  return app.try_consume_api_call('kroger', 7000);
end;
$$;

revoke all on function app.try_consume_web_lookup() from public;
grant execute on function app.try_consume_web_lookup() to anon, authenticated, service_role;
