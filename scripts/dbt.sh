#!/usr/bin/env bash
# Run dbt against the DB in SUPABASE_DB_URL (or the local stack if unset).
# Usage: scripts/dbt.sh build   |   scripts/dbt.sh source freshness
set -euo pipefail
cd "$(dirname "$0")/../dbt"
if [[ -n "${SUPABASE_DB_URL:-}" ]]; then
  eval "$(python3 - <<'PY'
import os, shlex, urllib.parse as u
p = u.urlparse(os.environ["SUPABASE_DB_URL"])
env = {"DBT_HOST": p.hostname, "DBT_PORT": str(p.port or 5432),
       "DBT_USER": u.unquote(p.username or ""), "DBT_PASSWORD": u.unquote(p.password or ""),
       "DBT_DBNAME": (p.path or "/postgres").lstrip("/") or "postgres", "DBT_SSLMODE": "require"}
print("\n".join(f"export {k}={shlex.quote(v)}" for k, v in env.items()))
PY
)"
else
  export DBT_PASSWORD="${DBT_PASSWORD:-postgres}"
fi
DBT_BIN="${DBT_BIN:-dbt}"
exec "$DBT_BIN" "$@" --profiles-dir ci
