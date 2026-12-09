"""One-time cleanup: shrink raw.kroger_products payloads to the fields dbt reads.

Run from the repo root (it reads SUPABASE_DB_URL from .env.local, never prints it):
    .venv/bin/python scripts/slim_kroger_payload.py          # shows sizes only
    .venv/bin/python scripts/slim_kroger_payload.py --apply  # rewrites rows, then VACUUM FULL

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


def main() -> None:
    apply = "--apply" in sys.argv
    with psycopg.connect(db_url(), autocommit=True) as conn:
        cur = conn.cursor()
        cur.execute("set session characteristics as transaction read write")
        cur.execute("set statement_timeout = '20min'")
        sizes(cur)
        if not apply:
            print("Dry run. Re-run with --apply to slim the rows and VACUUM FULL.")
            return
        with conn.transaction():
            cur.execute(f"update raw.kroger_products set payload = {SLIM}")
            print(f"slimmed {cur.rowcount} rows")
        print("VACUUM FULL raw.kroger_products (locks the table, may take a few minutes)...")
        cur.execute("vacuum full raw.kroger_products")
        sizes(cur)


if __name__ == "__main__":
    main()
