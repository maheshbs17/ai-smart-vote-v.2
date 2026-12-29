"""Add one-time official role authorization codes.

Revision ID: 20261201_0008
Revises: 20261201_0007
Create Date: 2026-12-29
"""

import sqlalchemy as sa
from alembic import op

revision = "20261201_0008"
down_revision = "20261201_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "official_role_authorization_codes",
        sa.Column("id", sa.String(), nullable=False),
        sa.Column("code_hash", sa.String(length=64), nullable=False),
        sa.Column("role", sa.String(length=50), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("issued_by", sa.String(), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("used_by", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["issued_by"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["used_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code_hash"),
    )
    op.create_index("ix_official_role_authorization_codes_code_hash", "official_role_authorization_codes", ["code_hash"])
    op.create_index("ix_official_role_authorization_codes_role", "official_role_authorization_codes", ["role"])
    op.create_index("ix_official_role_authorization_codes_issued_by", "official_role_authorization_codes", ["issued_by"])
    op.execute('ALTER TABLE public."official_role_authorization_codes" ENABLE ROW LEVEL SECURITY')
    op.execute('REVOKE ALL ON TABLE public."official_role_authorization_codes" FROM PUBLIC, anon, authenticated')


def downgrade() -> None:
    op.execute('ALTER TABLE public."official_role_authorization_codes" DISABLE ROW LEVEL SECURITY')
    op.drop_index("ix_official_role_authorization_codes_issued_by", table_name="official_role_authorization_codes")
    op.drop_index("ix_official_role_authorization_codes_role", table_name="official_role_authorization_codes")
    op.drop_index("ix_official_role_authorization_codes_code_hash", table_name="official_role_authorization_codes")
    op.drop_table("official_role_authorization_codes")
