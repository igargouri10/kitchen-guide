-- Policies, grants, and the API-call kill switch.
-- raw/staging/marts/dq tables get RLS with NO policies: invisible to API roles.

-- ---------------------------------------------------------------- user-owned: owner-only CRUD
do $$
declare t text;
begin
  foreach t in array array['user_prefs','pantry_items','receipts','receipt_lines']
  loop
    execute format('grant select, insert, update, delete on app.%I to authenticated', t);
    execute format($p$create policy %I on app.%I for select to authenticated
                      using ((select auth.uid()) = user_id)$p$, t||'_select_own', t);
    execute format($p$create policy %I on app.%I for insert to authenticated
                      with check ((select auth.uid()) = user_id)$p$, t||'_insert_own', t);
    execute format($p$create policy %I on app.%I for update to authenticated
                      using ((select auth.uid()) = user_id)
                      with check ((select auth.uid()) = user_id)$p$, t||'_update_own', t);
    execute format($p$create policy %I on app.%I for delete to authenticated
                      using ((select auth.uid()) = user_id)$p$, t||'_delete_own', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- reference: public read, no writes
do $$
declare t text;
begin
  foreach t in array array['cuisines','recipes','recipe_steps','recipe_ingredients']
  loop
    execute format('grant select on app.%I to anon, authenticated', t);
    execute format($p$create policy %I on app.%I for select to anon, authenticated
                      using (true)$p$, t||'_public_read', t);
  end loop;
end $$;

-- app.api_call_counter: no grants, no policies. Only the SECURITY DEFINER function touches it.

-- ---------------------------------------------------------------- kill switch
-- Atomically consume one call for (provider, today UTC). Returns false once the cap is reached.
-- SQL-language body uses $1/$2 so column names (provider, day) never clash with parameters.
create or replace function app.try_consume_api_call(provider text, daily_cap int)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with consumed as (
    insert into app.api_call_counter as c (provider, day, calls)
    select $1, (now() at time zone 'utc')::date, 1
    where $2 > 0 and length(btrim($1)) > 0
    on conflict (provider, day) do update
      set calls = c.calls + 1
      where c.calls < $2
    returning 1
  )
  select exists (select 1 from consumed);
$$;

revoke all on function app.try_consume_api_call(text, int) from public, anon, authenticated;
grant execute on function app.try_consume_api_call(text, int) to service_role;
