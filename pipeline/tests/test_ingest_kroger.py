import pytest
import responses

import ingest_kroger as k


def test_caps_exist_and_sane():
    assert 0 < k.MAX_CALLS_PER_RUN <= k.DAILY_CAP < 10_000
    assert 0 < k.MAX_PAGES <= 20


def test_dry_run_is_default(capsys):
    assert k.main([]) == 0
    assert "dry-run" in capsys.readouterr().out


def test_missing_credentials_exit(monkeypatch):
    monkeypatch.delenv("KROGER_CLIENT_ID", raising=False)
    monkeypatch.delenv("KROGER_CLIENT_SECRET", raising=False)
    with pytest.raises(SystemExit):
        k.main(["--no-dry-run"])


@responses.activate
def test_client_refuses_beyond_cap():
    responses.add(responses.GET, f"{k.BASE_URL}/products",
                  json={"data": [{}] * k.PAGE_SIZE}, status=200)
    client = k.KrogerClient(max_calls=3)
    with pytest.raises(k.CallCapExceeded):
        client.fetch_products("milk", "L1", "tok")
    assert client.calls == 3
    assert len(responses.calls) == 3


@responses.activate
def test_pagination_bounded_by_max_pages():
    responses.add(responses.GET, f"{k.BASE_URL}/products",
                  json={"data": [{}] * k.PAGE_SIZE}, status=200)
    client = k.KrogerClient()
    items = client.fetch_products("milk", "L1", "tok")
    assert len(responses.calls) == k.MAX_PAGES
    assert len(items) == k.MAX_PAGES * k.PAGE_SIZE


@responses.activate
def test_budget_kill_switch_stops_before_request():
    responses.add(responses.GET, f"{k.BASE_URL}/products", json={"data": []}, status=200)
    allowed = iter([True, False])
    client = k.KrogerClient(budget=lambda: next(allowed))
    client.fetch_products("milk", "L1", "tok")
    with pytest.raises(k.BudgetExhausted):
        client.fetch_products("eggs", "L1", "tok")
    assert len(responses.calls) == 1


@responses.activate
def test_429_maps_to_budget_exhausted():
    responses.add(responses.GET, f"{k.BASE_URL}/products", status=429)
    with pytest.raises(k.BudgetExhausted):
        k.KrogerClient().fetch_products("milk", "L1", "tok")


def _prod(upc, regular):
    return {"upc": upc, "items": [{"price": {"regular": regular}, "size": "1 gal"}]}


def test_priced_products_filters_bad_rows():
    rows = k.priced_products([
        _prod("0001111041700", 3.29),
        _prod("0001111041700", 3.29),   # duplicate UPC
        _prod("abc", 1.0),              # bad UPC
        _prod("0001111041600", 0),      # no price at this store
        {"upc": "0001111040101"},       # no items
    ])
    assert [r["upc"] for r in rows] == ["0001111041700"]


def test_store_row_maps_banner_and_validates_state():
    row = k.store_row({"locationId": "70300022", "chain": "RALPHS",
                       "address": {"city": "Los Angeles", "state": "ca"},
                       "geolocation": {"latitude": 34.05, "longitude": -118.24}})
    assert row["chain"] == "kroger" and row["banner"] == "Ralphs" and row["state"] == "CA"
    assert k.store_row({"locationId": "1", "address": {"state": "XYZ"}})["state"] is None


def test_term_and_zip_lists_load():
    assert len(k.read_list(k.HERE / "tracked_items.txt")) >= 50
    assert len(k.read_list(k.HERE / "store_zips.txt")) >= 10


def test_dry_run_budget_within_caps(capsys):
    k.main([])
    out = capsys.readouterr().out
    planned = int(out.split("at most ")[1].split(" ")[0])
    assert planned <= k.MAX_CALLS_PER_RUN


@responses.activate
def test_401_refreshes_token_once_and_retries():
    responses.add(responses.POST, k.TOKEN_URL, json={"access_token": "t1"})
    responses.add(responses.POST, k.TOKEN_URL, json={"access_token": "t2"})
    responses.add(responses.GET, f"{k.BASE_URL}/products", status=401)
    responses.add(responses.GET, f"{k.BASE_URL}/products", json={"data": []})
    client = k.KrogerClient()
    client.get_token("id", "secret")
    assert client.fetch_products("milk", "L1", "ignored") == []
    assert client.token == "t2"
    assert responses.calls[-1].request.headers["Authorization"] == "Bearer t2"


def test_banner_codes_map_to_store_names():
    assert k.banner_name("KINGSOOPERS") == "King Soopers"
    assert k.banner_name("HART") == "Harris Teeter"
    assert k.banner_name("FRED") == "Fred Meyer"
    assert k.banner_name("FRYS") == "Fry's"
    assert k.banner_name("Metro Market") == "Metro Market"
    assert k.banner_name(None) == "Kroger"
    assert k.banner_name("NEWBANNER") == "Newbanner"


def test_store_row_title_cases_city():
    assert k.store_row({"locationId": "1", "address": {"city": "MILWAUKEE"}})["city"] == "Milwaukee"
    assert k.store_row({"locationId": "1", "address": {}})["city"] is None


def test_slim_payload_keeps_only_fields_dbt_reads():
    full = {
        "upc": "0001111041700", "description": "Kroger 2% Milk", "brand": "Kroger",
        "images": [{"sizes": [{"url": "x" * 500}]}], "categories": ["Dairy"],
        "aisleLocations": [{"description": "Dairy"}],
        "items": [{"price": {"regular": 3.49, "promo": 2.99},
                   "inventory": {"stockLevel": "HIGH"}, "size": "1/2 gal",
                   "soldBy": "UNIT", "fulfillment": {"curbside": True}}],
    }
    slim = k.slim_payload(full)
    assert slim == {
        "upc": "0001111041700", "description": "Kroger 2% Milk", "brand": "Kroger",
        "items": [{"price": {"regular": 3.49, "promo": 2.99},
                   "inventory": {"stockLevel": "HIGH"}, "size": "1/2 gal", "soldBy": "UNIT"}],
    }


def test_slim_payload_handles_missing_items():
    assert k.slim_payload({"upc": "1"})["items"][0]["price"] is None


class _Cur:
    def __init__(self, log): self.log, self.rowcount = log, 7
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def execute(self, sql, params): self.log.append((sql, params))


class _Conn:
    def __init__(self): self.log, self.committed = [], False
    def cursor(self): return _Cur(self.log)
    def commit(self): self.committed = True


def test_prune_raw_deletes_before_cutoff():
    import datetime as dt
    conn = _Conn()
    assert k.prune_raw(conn, dt.date(2026, 12, 20), keep_days=3) == 7
    sql, params = conn.log[0]
    assert "delete from raw.kroger_products where ingest_date < %s" in sql
    # keeps Dec 18, 19 and today (Dec 20)
    assert params == (dt.date(2026, 12, 18),)
    assert conn.committed


def test_prune_raw_refuses_zero_days():
    import datetime as dt
    with pytest.raises(ValueError):
        k.prune_raw(_Conn(), dt.date(2026, 12, 20), keep_days=0)


class _FakeClient:
    calls = 0

    def fetch_nearest_location(self, zip_code, token):
        return {"locationId": "L" + zip_code, "chain": "KROGER", "address": {"state": "OH"}}

    def fetch_products(self, term, location_id, token, max_pages=1):
        raise AssertionError("must not fetch after the deadline")


def test_run_stops_cleanly_when_time_budget_is_used(monkeypatch):
    monkeypatch.setattr(k, "save_location", lambda conn, loc: None)
    logs = []
    status, rows = k.run(None, _FakeClient(), "t", ["45202"], ["milk", "eggs"],
                         None, 1, log=logs.append, deadline=10.0, clock=lambda: 11.0)
    assert (status, rows) == ("capped", 0)
    assert any("time budget" in m for m in logs)


def test_retention_is_three_days():
    assert k.RAW_RETENTION_DAYS == 3
