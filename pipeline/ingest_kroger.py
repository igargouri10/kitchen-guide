"""Daily Kroger price ingestion (design 3.1).

Flow: OAuth token -> nearest store per ZIP -> products per (store x staple term)
      -> raw.kroger_locations / raw.kroger_products (+ upsert marts.dim_store / dim_product).
dbt then flattens raw JSON into prices, runs DQ checks and builds the marts.

Safety properties (design 7b):
  * hard ceilings: MAX_CALLS_PER_RUN per run, MAX_PAGES per query, all loops bounded
  * DB kill switch: every API call first consumes app.try_consume_api_call(provider, DAILY_CAP),
    so reruns on the same day cannot exceed Kroger's 10,000/day quota
  * credentials come from the environment only and are never logged
  * --dry-run is the default; real calls need --no-dry-run
"""
from __future__ import annotations

import argparse
import datetime as dt
import os
import re
import sys
import time
from pathlib import Path
from typing import Callable, Iterable

import requests

MAX_CALLS_PER_RUN = 3000
MAX_PAGES = 5
PAGE_SIZE = 50
DAILY_CAP = 9000  # kill-switch ceiling, below Kroger's 10,000 product calls/day
MAX_CONSECUTIVE_ERRORS = 10
BASE_URL = "https://api.kroger.com/v1"
TOKEN_URL = f"{BASE_URL}/connect/oauth2/token"
REQUEST_TIMEOUT_S = 20
PROVIDER = "kroger"
UPC_RE = re.compile(r"^[0-9]{8,14}$")
HERE = Path(__file__).resolve().parent


class CallCapExceeded(RuntimeError):
    """Raised when a run would exceed MAX_CALLS_PER_RUN."""


class BudgetExhausted(RuntimeError):
    """Raised when the DB kill switch refuses another call today."""


class KrogerClient:
    def __init__(self, session: requests.Session | None = None,
                 max_calls: int = MAX_CALLS_PER_RUN,
                 budget: Callable[[], bool] | None = None):
        self._session = session or requests.Session()
        self._max_calls = min(max_calls, MAX_CALLS_PER_RUN)
        self._budget = budget
        self._creds: tuple[str, str] | None = None
        self.token: str | None = None
        self.calls = 0

    def _get(self, path: str, params: dict, token: str | None = None) -> dict:
        if self.calls >= self._max_calls:
            raise CallCapExceeded(f"call cap {self._max_calls} reached")
        if self._budget is not None and not self._budget():
            raise BudgetExhausted(f"daily cap {DAILY_CAP} reached for {PROVIDER}")
        self.calls += 1
        resp = self._send(path, params, self.token or token)
        if resp.status_code == 401 and self._creds:
            # tokens live ~30 min; a full run takes longer. Refresh once and retry.
            self.get_token(*self._creds)
            resp = self._send(path, params, self.token)
        if resp.status_code == 429:
            raise BudgetExhausted("Kroger returned 429 (rate limited)")
        resp.raise_for_status()
        return resp.json()

    def _send(self, path: str, params: dict, token: str | None) -> requests.Response:
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        return self._session.get(f"{BASE_URL}{path}", params=params,
                                 headers=headers, timeout=REQUEST_TIMEOUT_S)

    def get_token(self, client_id: str, client_secret: str) -> str:
        resp = self._session.post(
            TOKEN_URL, auth=(client_id, client_secret),
            data={"grant_type": "client_credentials", "scope": "product.compact"},
            timeout=REQUEST_TIMEOUT_S)
        resp.raise_for_status()
        self._creds = (client_id, client_secret)
        self.token = resp.json()["access_token"]
        return self.token

    def fetch_nearest_location(self, zip_code: str, token: str) -> dict | None:
        data = self._get("/locations",
                         {"filter.zipCode.near": zip_code, "filter.limit": 1}, token)
        items = data.get("data", [])
        return items[0] if items else None

    def fetch_products(self, term: str, location_id: str, token: str,
                       max_pages: int = MAX_PAGES, page_size: int = PAGE_SIZE) -> list[dict]:
        """Bounded pagination: at most min(max_pages, MAX_PAGES) requests, iterative."""
        out: list[dict] = []
        for page in range(min(max_pages, MAX_PAGES)):
            data = self._get(
                "/products",
                {"filter.term": term, "filter.locationId": location_id,
                 "filter.limit": page_size, "filter.start": page * page_size},
                token,
            )
            items = data.get("data", [])
            out.extend(items)
            if len(items) < page_size:
                break
        return out


# ---------------------------------------------------------------- pure helpers
def read_list(path: Path) -> list[str]:
    lines = (ln.strip() for ln in path.read_text().splitlines())
    return [ln for ln in lines if ln and not ln.startswith("#")]


def priced_products(products: Iterable[dict]) -> list[dict]:
    """Keep products with a valid UPC and a location price; drop duplicates by UPC."""
    seen: set[str] = set()
    out = []
    for p in products:
        upc = str(p.get("upc", ""))
        items = p.get("items") or []
        price = (items[0].get("price") or {}) if items else {}
        regular = price.get("regular") or 0
        if not UPC_RE.match(upc) or upc in seen or not (regular and regular > 0):
            continue
        seen.add(upc)
        out.append(p)
    return out


# Kroger's API returns banner codes ("KINGSOOPERS", "HART", "FRED"). Map them to the store
# names shoppers know; unknown codes fall back to title case.
BANNER_NAMES = {
    "KROGER": "Kroger", "RALPHS": "Ralphs", "KINGSOOPERS": "King Soopers", "FRED": "Fred Meyer",
    "FREDMEYER": "Fred Meyer", "SMITHS": "Smith's", "FRYS": "Fry's", "QFC": "QFC",
    "HART": "Harris Teeter", "HARRISTEETER": "Harris Teeter", "PICKNSAVE": "Pick 'n Save",
    "METRO MARKET": "Metro Market", "MARIANOS": "Mariano's", "DILLONS": "Dillons",
    "BAKERS": "Baker's", "CITYMARKET": "City Market", "GERBES": "Gerbes", "JAYC": "JayC",
    "PAYLESS": "Pay Less", "FOOD4LESS": "Food 4 Less", "FOODSCO": "Foods Co",
}


def banner_name(code: str | None) -> str:
    key = (code or "KROGER").strip().upper()
    return BANNER_NAMES.get(key) or BANNER_NAMES.get(key.replace(" ", "")) or key.title()


def store_row(loc: dict) -> dict:
    addr = loc.get("address") or {}
    geo = loc.get("geolocation") or {}
    state = (addr.get("state") or "").upper()
    return {
        "external_id": loc["locationId"],
        "chain": "kroger",
        "banner": banner_name(loc.get("chain")),
        "city": (addr.get("city") or "").strip().title() or None,
        "state": state if re.fullmatch(r"[A-Z]{2}", state) else None,
        "lat": geo.get("latitude"),
        "lon": geo.get("longitude"),
    }


# ---------------------------------------------------------------- DB layer (psycopg 3)
def db_budget(conn, cap: int = DAILY_CAP) -> Callable[[], bool]:
    def consume() -> bool:
        with conn.cursor() as cur:
            cur.execute("select app.try_consume_api_call(%s, %s)", (PROVIDER, cap))
            ok = cur.fetchone()[0]
        conn.commit()
        return bool(ok)
    return consume


def save_location(conn, loc: dict) -> None:
    from psycopg.types.json import Jsonb
    row = store_row(loc)
    with conn.cursor() as cur:
        cur.execute(
            """insert into raw.kroger_locations (location_id, payload) values (%s, %s)
               on conflict (location_id) do update
                 set payload = excluded.payload, ingested_at = now()""",
            (row["external_id"], Jsonb(loc)))
        cur.execute(
            """insert into marts.dim_store (chain, banner, city, state, lat, lon, external_id)
               values (%(chain)s, %(banner)s, %(city)s, %(state)s, %(lat)s, %(lon)s, %(external_id)s)
               on conflict (chain, external_id) do update
                 set banner = excluded.banner, city = excluded.city, state = excluded.state,
                     lat = excluded.lat, lon = excluded.lon""", row)
    conn.commit()


def slim_payload(p: dict) -> dict:
    """Keep only the fields dbt reads (stg_kroger__prices) plus brand.

    Full Kroger product JSON is ~4 KB a row and filled the free 500 MB database
    in under two weeks; this keeps about 300 bytes.
    """
    item = (p.get("items") or [{}])[0] or {}
    inv = item.get("inventory") or {}
    return {
        "upc": p.get("upc"),
        "description": p.get("description"),
        "brand": p.get("brand"),
        "items": [{
            "price": item.get("price"),
            "inventory": {"stockLevel": inv.get("stockLevel")} if inv else None,
            "size": item.get("size"),
            "soldBy": item.get("soldBy"),
        }],
    }


def save_products(conn, location_id: str, term: str, products: list[dict],
                  ingest_date: dt.date) -> int:
    from psycopg.types.json import Jsonb
    rows = priced_products(products)
    if not rows:
        return 0
    with conn.cursor() as cur:
        cur.executemany(
            """insert into raw.kroger_products (ingest_date, location_id, upc, search_term, payload)
               values (%s, %s, %s, %s, %s)
               on conflict (location_id, upc, ingest_date) do update
                 set payload = excluded.payload, search_term = excluded.search_term,
                     ingested_at = now()""",
            [(ingest_date, location_id, p["upc"], term, Jsonb(slim_payload(p))) for p in rows])
        cur.executemany(
            """insert into marts.dim_product (upc, name, brand, size_text)
               values (%s, %s, %s, %s)
               on conflict (upc) do update
                 set name = excluded.name, brand = excluded.brand, size_text = excluded.size_text""",
            [(p["upc"], (p.get("description") or p["upc"])[:300], p.get("brand"),
              ((p.get("items") or [{}])[0].get("size") or None)) for p in rows])
    conn.commit()
    return len(rows)


# Days of raw rows kept, counting today. dbt rebuilds the price history from
# raw.kroger_products, so this is also how far back the site's prices go.
# One day is ~77k rows, ~110 MB with the dbt tables built from it; 3 days stays
# well under the Supabase free plan's 500 MB, with room for dbt's rebuild copies.
RAW_RETENTION_DAYS = 3


def prune_raw(conn, today: dt.date, keep_days: int = RAW_RETENTION_DAYS) -> int:
    """Keep the last keep_days days of raw rows, today included; returns rows deleted.

    Runs before the day's ingest, so with keep_days=3 the table holds 2 earlier days
    plus today once the run finishes.
    """
    if keep_days < 1:
        raise ValueError("keep_days must be >= 1")
    cutoff = today - dt.timedelta(days=keep_days - 1)
    with conn.cursor() as cur:
        cur.execute("delete from raw.kroger_products where ingest_date < %s", (cutoff,))
        deleted = cur.rowcount
    conn.commit()
    return deleted


def start_run(conn) -> int:
    with conn.cursor() as cur:
        cur.execute("insert into raw.ingest_runs (job) values ('kroger') returning id")
        run_id = cur.fetchone()[0]
    conn.commit()
    return run_id


def finish_run(conn, run_id: int, status: str, calls: int, rows: int,
               error: str | None = None) -> None:
    conn.rollback()  # clear any aborted transaction before logging
    with conn.cursor() as cur:
        cur.execute(
            """update raw.ingest_runs set finished_at = now(), status = %s,
                 api_calls = %s, rows_written = %s, error = %s where id = %s""",
            (status, calls, rows, error[:2000] if error else None, run_id))
    conn.commit()


# ---------------------------------------------------------------- orchestration
def run(conn, client: KrogerClient, token: str, zips: list[str], terms: list[str],
        ingest_date: dt.date, max_pages: int, log=print,
        deadline: float | None = None, clock: Callable[[], float] = time.monotonic) -> tuple[str, int]:
    """Ingest until done, capped, or `deadline` (a clock() value) passes.

    Stopping on the deadline returns "capped" so the run is logged and dbt still builds
    from what was saved, instead of the CI job being killed mid-write.
    """
    rows = 0
    errors = 0
    try:
        locations: list[dict] = []
        for z in zips:
            loc = client.fetch_nearest_location(z, token)
            if loc and loc.get("locationId") not in {l["locationId"] for l in locations}:
                save_location(conn, loc)
                locations.append(loc)
        log(f"stores: {len(locations)}")
        for loc in locations:
            for term in terms:
                if deadline is not None and clock() >= deadline:
                    log(f"stopped early: time budget used, rows so far {rows}")
                    return "capped", rows
                try:
                    prods = client.fetch_products(term, loc["locationId"], token,
                                                  max_pages=max_pages)
                    rows += save_products(conn, loc["locationId"], term, prods, ingest_date)
                    errors = 0
                except requests.HTTPError as e:
                    errors += 1
                    log(f"warn: {term!r} @ {loc['locationId']}: HTTP {e.response.status_code}")
                    if errors >= MAX_CONSECUTIVE_ERRORS:
                        log("stopped: too many consecutive API errors")
                        return "failed", rows
            log(f"  {loc['locationId']} done, rows so far {rows}, calls {client.calls}")
        return "ok", rows
    except (CallCapExceeded, BudgetExhausted) as e:
        log(f"stopped early: {e}")
        return "capped", rows


def load_credentials() -> tuple[str, str]:
    cid = os.environ.get("KROGER_CLIENT_ID", "")
    secret = os.environ.get("KROGER_CLIENT_SECRET", "")
    if not cid or not secret:
        raise SystemExit("KROGER_CLIENT_ID / KROGER_CLIENT_SECRET not set")
    return cid, secret


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Kroger daily price ingestion")
    p.add_argument("--dry-run", action=argparse.BooleanOptionalAction, default=True)
    p.add_argument("--max-stores", type=int, default=None, help="limit stores (smoke runs)")
    p.add_argument("--max-terms", type=int, default=None, help="limit terms (smoke runs)")
    p.add_argument("--max-pages", type=int, default=1, help=f"pages per query (<= {MAX_PAGES})")
    p.add_argument("--max-calls", type=int, default=MAX_CALLS_PER_RUN)
    p.add_argument("--max-minutes", type=float, default=None,
                   help="stop cleanly after this many minutes (CI sets it below the job timeout)")
    args = p.parse_args(argv)

    zips = read_list(HERE / "store_zips.txt")[: args.max_stores]
    terms = read_list(HERE / "tracked_items.txt")[: args.max_terms]
    planned = len(zips) + len(zips) * len(terms) * min(args.max_pages, MAX_PAGES)
    if args.dry_run:
        print(f"dry-run: {len(zips)} stores x {len(terms)} terms; at most "
              f"{min(planned, args.max_calls, MAX_CALLS_PER_RUN)} calls "
              f"(cap {MAX_CALLS_PER_RUN}/run, {DAILY_CAP}/day). No requests sent.")
        return 0

    cid, secret = load_credentials()
    db_url = os.environ.get("SUPABASE_DB_URL", "")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL not set")

    import psycopg
    with psycopg.connect(db_url, connect_timeout=15) as conn:
        today = dt.datetime.now(dt.timezone.utc).date()
        # Prune first: a run that stops early must not skip the cleanup.
        pruned = prune_raw(conn, today)
        print(f"pruned {pruned} raw rows (keeping {RAW_RETENTION_DAYS} days including today)")
        deadline = time.monotonic() + args.max_minutes * 60 if args.max_minutes else None
        client = KrogerClient(max_calls=args.max_calls, budget=db_budget(conn))
        run_id = start_run(conn)
        try:
            token = client.get_token(cid, secret)
            status, rows = run(conn, client, token, zips, terms, today, args.max_pages,
                               deadline=deadline)
        except Exception as e:  # log the failure, then re-raise for a red CI run
            finish_run(conn, run_id, "failed", client.calls, 0, f"{type(e).__name__}: {e}")
            raise
        finish_run(conn, run_id, status, client.calls, rows)
    print(f"{status}: {rows} rows, {client.calls} API calls")
    return 1 if status == "failed" else 0


if __name__ == "__main__":
    sys.exit(main())
