"""chain branches (parent company), failed audits for unreachable websites

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-06 10:00:00
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("companies", sa.Column("parent_company_id", sa.UUID(), nullable=True))
    op.create_foreign_key(op.f("fk_companies_parent_company_id_companies"), "companies", "companies",
                          ["parent_company_id"], ["id"], ondelete="SET NULL")
    op.create_index(op.f("ix_companies_parent_company_id"), "companies", ["parent_company_id"], unique=False)
    # Audits of websites that did not respond were sent to the review queue although nothing could be
    # checked. They become failed audits; the company shows "failed" instead of "action required".
    op.execute("""
        UPDATE website_audits a SET status = 'failed', error = 'site_unreachable'
        WHERE a.status = 'action_required'
          AND EXISTS (SELECT 1 FROM audit_findings f WHERE f.audit_id = a.id AND f.rule_key = 'site.reachable'
                      AND f.result IN ('failed', 'blocked'))
          AND NOT EXISTS (SELECT 1 FROM audit_findings f WHERE f.audit_id = a.id AND f.rule_key = 'site.reachable'
                          AND f.result = 'passed')
    """)
    op.execute("""
        UPDATE companies c SET analysis_status = 'failed'
        WHERE c.analysis_status = 'action_required'
          AND NOT EXISTS (SELECT 1 FROM website_audits a WHERE a.company_id = c.id AND a.status = 'action_required')
          AND EXISTS (SELECT 1 FROM website_audits a WHERE a.company_id = c.id AND a.status = 'failed'
                      AND a.error = 'site_unreachable')
    """)
    op.execute("""
        UPDATE jobs j SET status = 'failed', error = 'site_unreachable', finished_at = COALESCE(j.finished_at, now())
        WHERE j.status = 'waiting_review'
          AND EXISTS (SELECT 1 FROM website_audits a WHERE a.job_id = j.id AND a.status = 'failed')
    """)


def downgrade() -> None:
    op.drop_index(op.f("ix_companies_parent_company_id"), table_name="companies")
    op.drop_constraint(op.f("fk_companies_parent_company_id_companies"), "companies", type_="foreignkey")
    op.drop_column("companies", "parent_company_id")
