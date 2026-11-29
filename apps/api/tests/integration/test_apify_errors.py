"""Apify Actor configuration and run errors are returned as translatable codes."""

from __future__ import annotations


def _actor(auth_client, **extra):  # type: ignore[no-untyped-def]
    body = {"name": "Maps", "actor_id": "https://apify.com/vortex_data/google-maps/input-schema", "purpose": "discovery",
            "input_template": {"searchStringsArray": [], "locationQueries": []},
            "allowed_input_keys": ["searchStringsArray", " locationQueries ", "searchStringsArray"],
            "field_mapping": {"name": "title"}, "max_items": 50, "max_cost_usd": 1, "enabled": True, **extra}
    r = auth_client.post("/api/apify/actors", json=body)
    assert r.status_code == 200, r.text
    return r.json()["id"]


def test_actor_id_from_url_and_keys_cleaned(auth_client) -> None:  # type: ignore[no-untyped-def]
    aid = _actor(auth_client)
    a = next(x for x in auth_client.get("/api/apify/actors").json() if x["id"] == aid)
    assert a["actor_id"] == "vortex_data/google-maps"
    assert a["allowed_input_keys"] == ["searchStringsArray", "locationQueries"]


def test_invalid_field_reports_its_location(auth_client) -> None:  # type: ignore[no-untyped-def]
    r = auth_client.post("/api/apify/actors", json={"name": "x", "actor_id": "bad id with spaces", "max_items": 0})
    assert r.status_code == 422
    locs = {e["loc"][-1] for e in r.json()["errors"]}
    assert {"actor_id", "max_items"} <= locs


def test_run_errors_are_codes(auth_client) -> None:  # type: ignore[no-untyped-def]
    aid = _actor(auth_client)
    put = lambda v: auth_client.put("/api/settings", json={"values": v})  # noqa: E731
    put({"apify.enabled": False})
    r = auth_client.post(f"/api/apify/actors/{aid}/run", json={"input": {}})
    assert (r.status_code, r.json()["detail"]) == (402, "apify_disabled")
    put({"apify.enabled": True, "apify.daily_budget_usd": 0})
    r = auth_client.post(f"/api/apify/actors/{aid}/run", json={"input": {}})
    assert (r.status_code, r.json()["detail"]) == (402, "apify_budget_not_configured")
    assert auth_client.get("/api/apify/status").json()["budgets_set"] is False
    put({"apify.daily_budget_usd": 5, "apify.monthly_budget_usd": 50, "apify.max_cost_per_task_usd": 2})
    assert auth_client.get("/api/apify/status").json()["budgets_set"] is True
    r = auth_client.post(f"/api/apify/actors/{aid}/run", json={"input": {"maxItems": 5}})
    assert (r.status_code, r.json()["detail"]) == (400, "apify_input_not_allowed:maxItems")
    put({"apify.enabled": False, "apify.daily_budget_usd": 0, "apify.monthly_budget_usd": 0,
         "apify.max_cost_per_task_usd": 0})
