"""Data-quality review, dashboard by country, account UI preferences, settings hosts,
duplicate clusters, import status after clearing history, Apify status."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select, update

pytestmark = pytest.mark.integration


def test_quality_rules_unit():
    from leadradar.modules.crm.quality import evaluate, name_is_invalid

    assert name_is_invalid("?") and name_is_invalid("123") and name_is_invalid("A") and name_is_invalid(" n/a ")
    assert not name_is_invalid("Ağaç Ev") and not name_is_invalid("مطعم") and not name_is_invalid("3M")
    assert evaluate("?", None, None, 0) == ["invalid_name", "no_contact_channel"]
    assert evaluate("Good Name", "https://x.com", None, 0) == []
    assert evaluate("Good Name", None, None, 1) == []


def _osm(db, name, key, **kw):
    from leadradar.modules.crm.companies import RecordInput, upsert_record

    rec = RecordInput(source="osm", source_key=key, name=name, country_iso2=kw.pop("country", "NL"),
                      industry_keys=["restaurants"], classification="confident", **kw)
    out = upsert_record(db, rec, {})
    db.commit()
    return out


def test_quality_hold_approve_reject_and_blocklist(auth_client, db):
    from leadradar.db.models import Company, ImportBlock

    tag = uuid.uuid4().hex[:6]
    bad = _osm(db, "?", f"node/q{tag}1", phone="+31201234567").company
    weak = _osm(db, f"Qualitytest Weak {tag}", f"node/q{tag}2").company
    good = _osm(db, f"Qualitytest Good {tag}", f"node/q{tag}3", website=f"https://good{tag}.nl").company
    bad_id, weak_id = bad.id, weak.id
    assert bad.quality_status == "hold" and bad.quality_reasons == ["invalid_name", "no_contact_channel"]
    assert weak.quality_reasons == ["no_contact_channel"] and good.quality_status == "ok"
    names = [i["name"] for i in auth_client.post("/api/companies/query", json={"filter": {"q": "qualitytest"}, "page_size": 200}).json()["items"]]
    assert f"Qualitytest Good {tag}" in names and f"Qualitytest Weak {tag}" not in names
    items = auth_client.get("/api/companies/quality/items?reason=no_contact_channel&page_size=200").json()
    assert {str(bad.id), str(weak.id)} <= {i["id"] for i in items["items"]} and items["counts"]["invalid_name"] >= 1
    assert auth_client.post("/api/companies/quality/approve", json={"ids": [str(weak_id)]}).json()["approved"] == 1
    db.expire_all()
    assert db.get(Company, weak_id).quality_status == "approved"
    _osm(db, f"Qualitytest Weak {tag}", f"node/q{tag}2")  # re-import never holds an approved company again
    db.expire_all()
    assert db.get(Company, weak_id).quality_status == "approved"
    assert auth_client.post("/api/companies/quality/reject", json={"ids": [str(bad_id)]}).json()["rejected"] == 1
    db.expire_all()
    assert db.get(Company, bad_id) is None and db.get(ImportBlock, ("osm", f"node/q{tag}1")) is not None
    assert _osm(db, "?", f"node/q{tag}1", phone="+31201234567").action == "blocked"
    assert auth_client.post("/api/companies/quality/reject", json={"all": True}).json()["job_id"]
    db.execute(update(__import__("leadradar.db.models", fromlist=["Job"]).Job)
               .where(__import__("leadradar.db.models", fromlist=["Job"]).Job.type == "quality_reject").values(status="cancelled"))
    db.commit()


def test_quality_scan_job(db):
    from leadradar.db.models import Company
    from leadradar.modules.crm.quality import scan

    c = _osm(db, "Scantest Plain", f"node/s{uuid.uuid4().hex[:6]}").company
    db.execute(update(Company).where(Company.id == c.id).values(quality_status=None, quality_reasons=[]))
    db.commit()
    assert scan(db)["checked"] >= 1
    db.expire_all()
    assert db.get(Company, c.id).quality_status == "hold"


def test_manual_companies_are_never_held(auth_client, db):
    from leadradar.db.models import Company
    from leadradar.modules.crm.quality import scan

    cid = auth_client.post("/api/companies", json={"name": "Manualtest NoSite", "country": "NL"}).json()["id"]
    scan(db)
    db.expire_all()
    assert db.get(Company, uuid.UUID(cid)).quality_status != "hold"


def test_dashboard_by_country(auth_client, db):
    _osm(db, "Dashtest One", f"node/d{uuid.uuid4().hex[:6]}", country="BE", website="https://dashtest-one.be")
    d = auth_client.get("/api/dashboard").json()
    rows = d["by_country"]["total_companies"]
    assert sum(r["count"] for r in rows) == d["metrics"]["total_companies"]
    assert any(r["country"] == "BE" for r in rows)
    assert set(d["by_country"]) >= {"qualified_leads", "high_priority", "requires_review", "completed_audits"}
    assert "quality_hold" in d["metrics"]


def test_ui_preferences_are_account_wide(auth_client):
    auth_client.put("/api/auth/preferences", json={"ui": {"pipeline.view": "table", "x": 1}})
    auth_client.put("/api/auth/preferences", json={"ui": {"x": None, "discovery.enabledOnly": True}})
    ui = auth_client.get("/api/auth/state").json()["user"]["ui"]
    assert ui == {"pipeline.view": "table", "discovery.enabledOnly": True}


def test_settings_hosts_are_lenient_and_lockout_safe(auth_client):
    r = auth_client.put("/api/settings", json={"values": {"report.public_origin": "reports.example.com/"}})
    assert r.status_code == 200 and r.json()["report.public_origin"]["value"] == "https://reports.example.com"
    r = auth_client.put("/api/settings", json={"values": {"security.allowed_hosts": ["https://example.com/"]}})
    assert r.status_code == 400 and r.json()["detail"].startswith("allowed_hosts_missing_current:")
    r = auth_client.put("/api/settings", json={"values": {"security.allowed_hosts": ["https://testserver/", "example.com"]}})
    assert r.status_code == 200 and r.json()["security.allowed_hosts"]["value"] == ["testserver", "example.com"]
    r = auth_client.put("/api/settings", json={"values": {"security.allowed_hosts": ["bad host!"]}})
    assert r.status_code == 400 and "invalid_host:bad host!" in r.json()["detail"]
    auth_client.put("/api/settings", json={"values": {"security.allowed_hosts": [], "report.public_origin": None}})


def test_duplicate_groups_cluster_and_merge(auth_client, db):
    from leadradar.db.models import Company, DuplicateCandidate

    tag = uuid.uuid4().hex[:6]
    cs = [_osm(db, f"Dupgroup {tag}", f"node/g{tag}{i}", website=f"https://dupgroup{tag}.nl",
               latitude=52.0 + i, longitude=4.0).company for i in range(3)]
    ids = sorted([c.id for c in cs], key=str)
    for a, b in ((ids[0], ids[1]), (ids[1], ids[2]), (ids[0], ids[2])):
        if not db.scalar(select(DuplicateCandidate.id).where(DuplicateCandidate.company_a_id == a, DuplicateCandidate.company_b_id == b)):
            db.add(DuplicateCandidate(company_a_id=a, company_b_id=b, score=0.8, reasons=["same_domain"]))
    db.commit()
    group = next(g for g in auth_client.get("/api/companies/duplicates/groups").json()
                 if {c["id"] for c in g["companies"]} == {str(i) for i in ids})
    assert len(group["candidate_ids"]) == 3
    r = auth_client.post("/api/companies/duplicates/groups/merge", json={"target_id": str(ids[0]), "source_ids": [str(ids[1]), str(ids[2])]})
    assert r.json()["merged"] == 2
    db.expire_all()
    assert db.get(Company, ids[1]).merged_into_id == ids[0]
    assert all(g["id"] != group["id"] for g in auth_client.get("/api/companies/duplicates/groups").json())


def test_import_status_after_history_cleared(auth_client, db):
    from leadradar.db.models import Job

    db.execute(update(Job).where(Job.payload["country"].astext == "IS").values(status="cancelled"))
    db.commit()
    auth_client.post("/api/jobs/delete", json={})
    auth_client.patch("/api/countries/IS", json={"enabled": True})
    st = {c["iso2"]: c for c in auth_client.get("/api/countries").json()}["IS"]
    assert st["import_status"] in ("never", "imported") and st["progress"] is None


def test_apify_status_and_storage(auth_client):
    s = auth_client.get("/api/apify/status").json()
    assert set(s) == {"enabled", "token_set", "budgets_set", "actors"}
    st = auth_client.get("/api/discovery/storage").json()
    assert set(st) >= {"files", "bytes", "workers"}
