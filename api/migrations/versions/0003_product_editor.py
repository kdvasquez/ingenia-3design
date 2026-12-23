"""Product editor: products can be hidden, and uploaded product photos can be public.

Adds products.active (existing products stay visible) and uploads.public (existing uploads, which are
receipts and quote photos, stay private).
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    if "active" not in {c["name"] for c in inspector.get_columns("products")}:
        op.add_column("products", sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()))
    if "public" not in {c["name"] for c in inspector.get_columns("uploads")}:
        op.add_column("uploads", sa.Column("public", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("uploads", "public")
    op.drop_column("products", "active")
