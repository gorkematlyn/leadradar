"""Company filters by contact channel (all selected must be present / missing) and social platform."""

from __future__ import annotations

import uuid

import pytest

pytestmark = pytest.mark.integration


def _company(client, name, **kw):
    return client.post("/api/companies", json={"name": name, "country": "NL", "industry": "restaurants", **kw}).json()["id"]


def _names(client, f):
    res = client.post("/api/companies/query", json={"filter": {"q": "contacttest", **f}, "page_size": 100}).json()
    return sorted(i["name"] for i in res["items"])


def test_contact_channel_filters(auth_client, db):
    from leadradar.db.models import Company, SocialProfile

    both = _company(auth_client, "Contacttest Both", email="info@both.example", phone="+31 20 123 4567")
    mail = _company(auth_client, "Contacttest Mail", email="info@mail.example")
    tel = _company(auth_client, "Contacttest Phone", phone="+31 20 765 4321")
    bare = _company(auth_client, "Contacttest Bare")
    c = db.get(Company, uuid.UUID(bare))
    c.email = "  "  # blank values count as missing
    db.add(SocialProfile(company_id=uuid.UUID(mail), platform="instagram", handle="mail", url="https://instagram.com/mail",
                         source="manual"))
    db.add(SocialProfile(company_id=uuid.UUID(both), platform="instagram", handle="both", url="https://instagram.com/both",
                         source="manual"))
    db.add(SocialProfile(company_id=uuid.UUID(both), platform="linkedin", handle="both", url="https://linkedin.com/company/both",
                         source="manual"))
    db.commit()
    try:
        assert _names(auth_client, {"contact_has": ["email"]}) == ["Contacttest Both", "Contacttest Mail"]
        assert _names(auth_client, {"contact_has": ["email", "phone"]}) == ["Contacttest Both"]
        assert _names(auth_client, {"contact_missing": ["email", "phone"]}) == ["Contacttest Bare"]
        assert _names(auth_client, {"contact_has": ["phone"], "contact_missing": ["email"]}) == ["Contacttest Phone"]
        assert _names(auth_client, {"contact_has": ["social"]}) == ["Contacttest Both", "Contacttest Mail"]
        assert _names(auth_client, {"social_platforms": ["instagram", "linkedin"]}) == ["Contacttest Both"]
        f = auth_client.get("/api/companies/facets").json()
        contact = {x["value"]: x["count"] for x in f["contact"]}
        assert set(contact) == {"website", "email", "phone", "social", "address"} and contact["email"] >= 2
        assert {x["value"] for x in f["social_platforms"]} >= {"instagram", "linkedin"}
        assert auth_client.post("/api/companies/query", json={"filter": {"contact_has": ["fax"]}}).status_code == 422
    finally:
        for cid in (both, mail, tel, bare):
            auth_client.delete(f"/api/companies/{cid}")


def test_saved_filter_stores_only_set_conditions(auth_client):
    r = auth_client.post("/api/saved-filters", json={"name": "Contacttest saved", "filters": {"contact_has": ["email", "phone"]}})
    fid = r.json()["id"]
    try:
        f = next(x for x in auth_client.get("/api/saved-filters").json() if x["id"] == fid)
        assert f["filters"] == {"contact_has": ["email", "phone"]}
        assert auth_client.put(f"/api/saved-filters/{fid}", json={"name": "Contacttest renamed", "is_pinned": True,
                                                                   "filters": {"countries": ["NL"]}}).status_code == 200
        f = next(x for x in auth_client.get("/api/saved-filters").json() if x["id"] == fid)
        assert (f["name"], f["is_pinned"], f["filters"]) == ("Contacttest renamed", True, {"countries": ["NL"]})
    finally:
        auth_client.delete(f"/api/saved-filters/{fid}")
