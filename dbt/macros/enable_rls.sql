{#- Also runs ANALYZE so downstream models get real row estimates (fresh tables have none).
    Keeps the RLS guard (supabase/tests/database/01_rls_guard) green for dbt-built tables:
    enabled + forced, no policies = invisible to anon/authenticated. -#}
{% macro enable_rls() -%}
  {%- if model.config.materialized == 'table' -%}
    alter table {{ this }} enable row level security;
    alter table {{ this }} force row level security;
    revoke all on {{ this }} from anon, authenticated;
    analyze {{ this }}
  {%- else -%}
    select 1
  {%- endif -%}
{%- endmacro %}
