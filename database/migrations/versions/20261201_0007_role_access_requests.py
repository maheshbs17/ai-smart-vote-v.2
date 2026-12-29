"""Add pending privileged-role requests.

Revision ID: 20261201_0007
Revises: 20261201_0006
Create Date: 2026-12-28 13:27:00
"""

import sqlalchemy as sa
from alembic import op

revision = "20261201_0007"
down_revision = "20261201_0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("display_name", sa.String(length=150), nullable=True))
    op.create_table(
        "role_access_requests",
        sa.Column("id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("full_name", sa.String(length=150), nullable=False),
        sa.Column("requested_role", sa.String(length=50), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("reviewed_by", sa.String(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="ck_role_access_requests_status",
        ),
        sa.ForeignKeyConstraint(["reviewed_by"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_role_access_requests_user_id"),
    )
    op.create_index("ix_role_access_requests_user_id", "role_access_requests", ["user_id"])
    op.create_index("ix_role_access_requests_status", "role_access_requests", ["status"])
    op.execute('ALTER TABLE public."role_access_requests" ENABLE ROW LEVEL SECURITY')
    op.execute('REVOKE ALL ON TABLE public."role_access_requests" FROM PUBLIC, anon, authenticated')


def downgrade() -> None:
    op.execute('ALTER TABLE public."role_access_requests" DISABLE ROW LEVEL SECURITY')
    op.drop_index("ix_role_access_requests_status", table_name="role_access_requests")
    op.drop_index("ix_role_access_requests_user_id", table_name="role_access_requests")
    op.drop_table("role_access_requests")
    op.drop_column("users", "display_name")
