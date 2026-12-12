-- Lock the daily-quota-consuming functions to the server (service_role) only.
--
-- app.try_consume_web_lookup() and app.try_consume_spoonacular_call() were
-- granted execute to `anon` (migrations …0008 and …0010). The anon key ships in
-- the browser bundle, so anyone could call
--   POST /rest/v1/rpc/try_consume_web_lookup
-- directly in a loop and drain the whole Kroger (7000/day) and Spoonacular
-- daily caps in seconds, taking live prices and online recipe search offline
-- for everyone — with no app-level throttle in the way at all.
--
-- These functions are only ever meant to be spent by the server before it makes
-- the upstream call. The app now calls them with the service-role client
-- (lib/kroger.ts, lib/spoonacular/client.ts), so anon/authenticated no longer
-- need execute. Revoke it; service_role keeps it.

revoke execute on function app.try_consume_web_lookup() from anon, authenticated;
revoke execute on function app.try_consume_spoonacular_call() from anon, authenticated;

grant execute on function app.try_consume_web_lookup() to service_role;
grant execute on function app.try_consume_spoonacular_call() to service_role;
