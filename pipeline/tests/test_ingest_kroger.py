import pytest
import responses

import ingest_kroger as k


def test_caps_exist_and_sane():
    assert 0 < k.MAX_CALLS_PER_RUN <= 1000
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
