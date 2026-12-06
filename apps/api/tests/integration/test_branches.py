"""Chain companies: branches are linked under a main record and hidden from lists, CRM and duplicates."""

from __future__ import annotations

import pytest

pytestmark = pytest.mark.integration


def _company(client, name, **kw):
    return client.post("/api/companies", json={"name": name, "country": "TR", "industry": "restaurants", **kw}).json()["id"]


def _names(client):
    res = client.post("/api/companies/query", json={"filter": {"q": "branchtest"}, "page_size": 100}).json()
    return sorted(i["name"] for i in res["items"])


def test_link_change_main_and_unlink(auth_client):
    a = _company(auth_client, "Branchtest Bornova", city="Izmir")
    b = _company(auth_client, "Branchtest Bayrakli", city="Izmir")
    c = _company(auth_client, "Branchtest Karsiyaka", city="Izmir")
    try:
        r = auth_client.post("/api/companies/branches/link", json={"parent_id": a, "company_ids": [a, b, c]})
        assert r.status_code == 200 and r.json()["linked"] == 2
        assert _names(auth_client) == ["Branchtest Bornova"]
        detail = auth_client.get(f"/api/companies/{a}").json()
        assert detail["branch_count"] == 2 and detail["parent"] is None
        assert {x["name"] for x in auth_client.get(f"/api/companies/{a}/branches").json()} == {
            "Branchtest Bayrakli", "Branchtest Karsiyaka"}
        assert auth_client.get(f"/api/companies/{b}").json()["parent"]["id"] == a
        board = auth_client.get("/api/crm/table", params={"page_size": 200})
        if board.status_code == 200:
            assert not any(x["id"] in (b, c) for x in board.json().get("items", []))

        # A branch becomes the main record; the old main and the other branch move under it.
        assert auth_client.post(f"/api/companies/{b}/branches/make-main").status_code == 200
        assert _names(auth_client) == ["Branchtest Bayrakli"]
        assert {x["id"] for x in auth_client.get(f"/api/companies/{b}/branches").json()} == {a, c}

        assert auth_client.post(f"/api/companies/{c}/branches/unlink").status_code == 200
        assert _names(auth_client) == ["Branchtest Bayrakli", "Branchtest Karsiyaka"]
        assert auth_client.post(f"/api/companies/{c}/branches/unlink").status_code == 400
    finally:
        for x in (a, b, c):
            auth_client.delete(f"/api/companies/{x}")


def test_bulk_by_filter_and_confirm_industry(auth_client, db):
    import uuid

    from leadradar.db.models import Company

    ids = [_company(auth_client, f"Branchtest Bulk {i}") for i in range(3)]
    try:
        for i in ids:
            db.get(Company, uuid.UUID(i)).industry_confidence = "review"
        db.commit()
        r = auth_client.post("/api/companies/bulk", json={"filter": {"q": "branchtest bulk"}, "action": "confirm_industry"})
        assert r.json()["affected"] == 3
        db.expire_all()
        assert {db.get(Company, uuid.UUID(i)).industry_confidence for i in ids} == {"confident"}
        r = auth_client.post("/api/companies/bulk", json={"filter": {"q": "branchtest bulk"}, "action": "audit_quick"})
        assert r.json() == {"affected": 3, "jobs": 0, "skipped": 3}  # no websites
    finally:
        for x in ids:
            auth_client.delete(f"/api/companies/{x}")
