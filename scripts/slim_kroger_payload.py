"""One-time cleanup: shrink raw.kroger_products payloads to the fields dbt reads.

Run from the repo root (it reads SUPABASE_DB_URL from .env.local, never prints it):
    .venv/bin/python scripts/slim_kroger_payload.py          # shows sizes only
    .venv/bin/python scripts/slim_kroger_payload.py --apply  # rewrites rows, then VACUUM FULL

Rows are rewritten in batches of 5,000, each committed on its own, so a dropped
connection loses at most one batch; re-running skips rows already slimmed.

Works while Supabase has put the project in read-only mode (over the free size limit):
the session switches itself to read-write, as Supabase's docs allow for freeing space.
Irreversible: every other field of the Kroger JSON (images, categories, aisles...) is dropped.
"""
import sys
from pathlib import Path

import psycopg

SLIM = """jsonb_build_object(
  'upc', payload->'upc', 'description', payload->'description', 'brand', payload->'brand',
  'items', jsonb_build_array(jsonb_build_object(
    'price', payload->'items'->0->'price',
    'inventory', jsonb_build_object('stockLevel', payload->'items'->0->'inventory'->'stockLevel'),
    'size', payload->'items'->0->'size',
    'soldBy', payload->'items'->0->'soldBy')))"""


def db_url() -> str:
    for line in Path(".env.local").read_text().splitlines():
        if line.startswith("SUPABASE_DB_URL="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("SUPABASE_DB_URL not found in .env.local")


def sizes(cur) -> None:
    cur.execute("""select pg_size_pretty(pg_total_relation_size('raw.kroger_products')),
                          pg_size_pretty(pg_database_size(current_database())),
                          (select count(*) from raw.kroger_products)""")
    table, db, rows = cur.fetchone()
    print(f"raw.kroger_products: {table} ({rows} rows); whole database: {db}")


BATCH = 5000
NOT_SLIM = "(select count(*) from jsonb_object_keys(payload)) > 4"


def connect():
    conn = psycopg.connect(db_url(), autocommit=True)
    cur = conn.cursor()
    cur.execute("set session characteristics as transaction read write")
    cur.execute("set statement_timeout = '20min'")
    return conn, cur


def main() -> None:
    apply = "--apply" in sys.argv
    conn, cur = connect()
    sizes(cur)
    cur.execute(f"select count(*) from raw.kroger_products where {NOT_SLIM}")
    print(f"rows still to slim: {cur.fetchone()[0]}")
    if not apply:
        print("Dry run. Re-run with --apply to slim the rows and VACUUM FULL.")
        return
    cur.execute("select min(id), max(id) from raw.kroger_products")
    lo, hi = cur.fetchone()
    done, n = 0, 0
    start = lo
    while start <= hi:
        end = start + BATCH - 1
        for attempt in range(5):
            try:
                with conn.transaction():
                    cur.execute(f"update raw.kroger_products set payload = {SLIM} "
                                f"where id between %s and %s and {NOT_SLIM}", (start, end))
                    done += cur.rowcount
                break
            except psycopg.OperationalError as e:
                print(f"  connection dropped ({e.__class__.__name__}), reconnecting (try {attempt + 1}/5)")
                try:
                    conn.close()
                except Exception:
                    pass
                conn, cur = connect()
        else:
            sys.exit("Gave up after 5 reconnects. Re-run the script; it skips rows already slimmed.")
        n += 1
        if n % 20 == 0:
            cur.execute("vacuum raw.kroger_products")
            print(f"  slimmed {done} rows so far (up to id {end} of {hi})")
        start = end + 1
    print(f"slimmed {done} rows")
    print("VACUUM FULL raw.kroger_products (locks the table, may take a few minutes)...")
    cur.execute("vacuum full raw.kroger_products")
    sizes(cur)
    conn.close()


if __name__ == "__main__":
    main()
