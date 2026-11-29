"""Data-quality review of imported companies.

Imports can produce records that are not worth working on: names that are only
symbols or digits ("?", "123"), or businesses without any way to reach them online.
Such records are put on *hold*: they are hidden from every list, filter, dashboard and
the pipeline until the administrator decides:

* **approve** – the company joins the normal list and is never held again;
* **reject** – the company is deleted permanently and its source record is added to
  the import blocklist, so re-importing the same OpenStreetMap data does not bring it
  back.

The rules are deterministic and every held record shows its reasons.
"""

from __future__ import annotations

import unicodedata
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from leadradar.core.activity import record_activity
from leadradar.db.models import Company, CompanySource, ImportBlock, SocialProfile

REASONS = ("invalid_name", "no_contact_channel")
MANUAL_SOURCES = ("manual", "quick_audit")
PLACEHOLDER_NAMES = {"?", "??", "-", "--", ".", "n/a", "na", "none", "null", "unknown", "test", "xxx", "x", "noname",
                     "no name", "isimsiz", "bilinmiyor", "yok"}


def letter_count(text: str) -> int:
    return sum(1 for ch in text if unicodedata.category(ch).startswith("L"))


def name_is_invalid(name: str | None) -> bool:
    n = (name or "").strip()
    if not n or n.lower() in PLACEHOLDER_NAMES:
        return True
    alnum = sum(1 for ch in n if ch.isalnum())
    return letter_count(n) == 0 or alnum < 2  # only digits/punctuation, or a single character ("3M" is fine)


def evaluate(name: str | None, website: str | None, email: str | None, socials: int) -> list[str]:
    reasons = []
    if name_is_invalid(name):
        reasons.append("invalid_name")
    if not website and not email and not socials:
        reasons.append("no_contact_channel")
    return reasons


def _eligible(c: Company) -> bool:
    """Records the administrator has already worked with are never held."""
    return (c.quality_status != "approved" and c.deleted_at is None and c.merged_into_id is None
            and c.crm_status == "new" and not c.do_not_contact and c.analysis_status == "not_analyzed")


def apply_quality(db: Session, company: Company) -> None:
    if not _eligible(company):
        if company.quality_status == "hold":
            company.quality_status, company.quality_reasons = "ok", []
        return
    socials = db.scalar(select(func.count()).select_from(SocialProfile).where(SocialProfile.company_id == company.id)) or 0
    reasons = evaluate(company.name, company.website_url, company.email, socials)
    company.quality_status = "hold" if reasons else "ok"
    company.quality_reasons = reasons


def scan(db: Session, *, batch: int = 2000, progress: Any = None) -> dict[str, int]:
    """(Re)evaluate every company that has not been approved."""
    stats = {"checked": 0, "held": 0}
    last: uuid.UUID | None = None
    while True:
        q = select(Company).where(Company.quality_status.is_distinct_from("approved"), Company.deleted_at.is_(None),
                                  Company.merged_into_id.is_(None)).order_by(Company.id).limit(batch)
        if last is not None:
            q = q.where(Company.id > last)
        rows = db.scalars(q).all()
        if not rows:
            break
        ids = [c.id for c in rows]
        social = dict(db.execute(select(SocialProfile.company_id, func.count())
                                 .where(SocialProfile.company_id.in_(ids))
                                 .group_by(SocialProfile.company_id)).all())
        # Only imported records are reviewed; companies added by hand are never held.
        imported = set(db.scalars(select(CompanySource.company_id).where(
            CompanySource.company_id.in_(ids), CompanySource.source.notin_(MANUAL_SOURCES))))
        for c in rows:
            if _eligible(c) and c.id in imported:
                reasons = evaluate(c.name, c.website_url, c.email, social.get(c.id, 0))
                c.quality_status, c.quality_reasons = ("hold" if reasons else "ok"), reasons
            elif c.quality_status == "hold":
                c.quality_status, c.quality_reasons = "ok", []
            stats["held"] += c.quality_status == "hold"
        stats["checked"] += len(rows)
        last = rows[-1].id
        db.flush()
        db.commit()
        if progress:
            progress(stats["checked"])
    return stats


def approve(db: Session, ids: list[uuid.UUID] | None, reason: str | None, user_id: uuid.UUID | None) -> int:
    q = update(Company).where(Company.quality_status == "hold")
    if ids is not None:
        q = q.where(Company.id.in_(ids))
    if reason:
        q = q.where(Company.quality_reasons.contains([reason]))
    n = db.execute(q.values(quality_status="approved", quality_reasons=[])).rowcount or 0
    record_activity(db, "data", "quality_approved", user_id=user_id, details={"count": n, "reason": reason})
    return n


def reject(db: Session, ids: list[uuid.UUID] | None, reason: str | None, user_id: uuid.UUID | None,
           *, limit: int = 5000) -> int:
    """Delete held companies permanently and block their source records from future imports."""
    q = select(Company).where(Company.quality_status == "hold")
    if ids is not None:
        q = q.where(Company.id.in_(ids))
    if reason:
        q = q.where(Company.quality_reasons.contains([reason]))
    rows = db.scalars(q.limit(limit)).all()
    if not rows:
        return 0
    t = datetime.now(UTC)
    names = {c.id: c.name for c in rows}
    for s in db.scalars(select(CompanySource).where(CompanySource.company_id.in_(list(names)))):
        if s.source != "manual" and db.get(ImportBlock, (s.source, s.source_key)) is None:
            db.add(ImportBlock(source=s.source, source_key=s.source_key, name=names[s.company_id][:300], created_at=t))
    db.flush()
    for c in rows:
        db.delete(c)
    db.flush()
    record_activity(db, "data", "quality_rejected", user_id=user_id, details={"count": len(rows), "reason": reason})
    return len(rows)


def is_blocked(db: Session, source: str, source_key: str) -> bool:
    return db.get(ImportBlock, (source, source_key)) is not None
