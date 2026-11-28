"""Kroger ingestion skeleton.

Safety properties (design section 7b):
  * hard ceilings: MAX_CALLS_PER_RUN and MAX_PAGES
  * no recursion; all loops are bounded
  * credentials come from the environment only
  * --dry-run is the default; real calls need --no-dry-run
M0: no real endpoint logic beyond the guarded client.
"""
from __future__ import annotations

import argparse
import os
import sys

import requests

MAX_CALLS_PER_RUN = 200
MAX_PAGES = 5
PAGE_SIZE = 50
BASE_URL = "https://api.kroger.com/v1"
REQUEST_TIMEOUT_S = 20


class CallCapExceeded(RuntimeError):
    """Raised when a run would exceed MAX_CALLS_PER_RUN."""


class KrogerClient:
    def __init__(self, session: requests.Session | None = None,
                 max_calls: int = MAX_CALLS_PER_RUN):
        self._session = session or requests.Session()
        self._max_calls = min(max_calls, MAX_CALLS_PER_RUN)
        self.calls = 0

    def _get(self, path: str, params: dict, token: str | None = None) -> dict:
        if self.calls >= self._max_calls:
            raise CallCapExceeded(f"call cap {self._max_calls} reached")
        self.calls += 1
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        resp = self._session.get(f"{BASE_URL}{path}", params=params,
                                 headers=headers, timeout=REQUEST_TIMEOUT_S)
        resp.raise_for_status()
        return resp.json()

    def fetch_products(self, term: str, location_id: str, token: str) -> list[dict]:
        """Bounded pagination: at most MAX_PAGES requests, iterative."""
        out: list[dict] = []
        for page in range(MAX_PAGES):
            data = self._get(
                "/products",
                {"filter.term": term, "filter.locationId": location_id,
                 "filter.limit": PAGE_SIZE, "filter.start": page * PAGE_SIZE},
                token,
            )
            items = data.get("data", [])
            out.extend(items)
            if len(items) < PAGE_SIZE:
                break
        return out


def load_credentials() -> tuple[str, str]:
    cid = os.environ.get("KROGER_CLIENT_ID", "")
    secret = os.environ.get("KROGER_CLIENT_SECRET", "")
    if not cid or not secret:
        raise SystemExit("KROGER_CLIENT_ID / KROGER_CLIENT_SECRET not set")
    return cid, secret


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--dry-run", action=argparse.BooleanOptionalAction, default=True)
    args = p.parse_args(argv)
    if args.dry_run:
        print(f"dry-run: would make at most {MAX_CALLS_PER_RUN} calls, "
              f"{MAX_PAGES} pages per query. No requests sent.")
        return 0
    load_credentials()
    raise SystemExit("live ingestion not implemented in M0")


if __name__ == "__main__":
    sys.exit(main())
