"""data-quality review, import blocklist, account-wide UI preferences

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-29 10:00:00
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("companies", sa.Column("quality_status", sa.String(length=16), nullable=True))
    op.add_column("companies", sa.Column("quality_reasons", postgresql.ARRAY(sa.String(length=32)), nullable=False,
                                         server_default="{}"))
    op.create_index(op.f("ix_companies_quality_status"), "companies", ["quality_status"], unique=False)
    op.create_table(
        "import_blocklist",
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.Column("source_key", sa.String(length=200), nullable=False),
        sa.Column("name", sa.String(length=300), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("source", "source_key", name=op.f("pk_import_blocklist")),
    )
    op.add_column("user_preferences", sa.Column("ui", postgresql.JSONB(astext_type=sa.Text()), nullable=False,
                                                server_default="{}"))


def downgrade() -> None:
    op.drop_column("user_preferences", "ui")
    op.drop_table("import_blocklist")
    op.drop_index(op.f("ix_companies_quality_status"), table_name="companies")
    op.drop_column("companies", "quality_reasons")
    op.drop_column("companies", "quality_status")
