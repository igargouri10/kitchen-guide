-- M0: schemas and a deny-by-default privilege baseline (design 6 / 7b).
-- Only `app` is exposed through the Data API (config.jsonc api.schemas).

create schema if not exists app;
create schema if not exists raw;
create schema if not exists staging;
create schema if not exists marts;
create schema if not exists dq;

-- Nothing in public is reachable by API roles.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- Future objects created by the migration role start with no API-role access.
alter default privileges in schema public  revoke all on tables    from anon, authenticated;
alter default privileges in schema public  revoke all on sequences from anon, authenticated;
alter default privileges in schema public  revoke all on functions from anon, authenticated;
alter default privileges in schema app     revoke all on tables    from anon, authenticated;
alter default privileges in schema app     revoke all on sequences from anon, authenticated;
alter default privileges in schema app     revoke all on functions from anon, authenticated;
alter default privileges in schema raw     revoke all on tables    from anon, authenticated;
alter default privileges in schema raw     revoke all on sequences from anon, authenticated;
alter default privileges in schema raw     revoke all on functions from anon, authenticated;
alter default privileges in schema staging revoke all on tables    from anon, authenticated;
alter default privileges in schema staging revoke all on sequences from anon, authenticated;
alter default privileges in schema staging revoke all on functions from anon, authenticated;
alter default privileges in schema marts   revoke all on tables    from anon, authenticated;
alter default privileges in schema marts   revoke all on sequences from anon, authenticated;
alter default privileges in schema marts   revoke all on functions from anon, authenticated;
alter default privileges in schema dq      revoke all on tables    from anon, authenticated;
alter default privileges in schema dq      revoke all on sequences from anon, authenticated;
alter default privileges in schema dq      revoke all on functions from anon, authenticated;

-- Functions are executable by PUBLIC by default; close that for the new schemas.
alter default privileges in schema app     revoke execute on functions from public;
alter default privileges in schema raw     revoke execute on functions from public;
alter default privileges in schema staging revoke execute on functions from public;
alter default privileges in schema marts   revoke execute on functions from public;
alter default privileges in schema dq      revoke execute on functions from public;

-- Schema usage. raw/staging/marts/dq: nobody on the API side.
revoke all on schema raw, staging, marts, dq from anon, authenticated;
-- app: authenticated, plus anon so public-read reference tables (recipes) work.
-- anon gets table privileges ONLY on those reference tables (see next migration).
revoke all on schema app from anon, authenticated;
grant usage on schema app to authenticated;
grant usage on schema app to anon;
grant usage on schema app to service_role;
