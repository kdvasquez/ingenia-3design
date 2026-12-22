"""Keep receipts and quote photos in the database instead of on disk.

Free hosts (e.g. Render's free web service) erase the disk on every restart, so files there get lost.
This creates the `uploads` table and copies in any images still on disk (UPLOAD_DIR, default ./uploads)
that orders or quotes point to. Files that are missing are skipped. The files on disk are not deleted.
"""

import os
from datetime import datetime, timezone
from pathlib import Path

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if "uploads" not in sa.inspect(bind).get_table_names():
        op.create_table(
            "uploads",
            sa.Column("name", sa.String(40), primary_key=True),
            sa.Column("created", sa.DateTime(), nullable=False),
            sa.Column("data", sa.LargeBinary(), nullable=False),
        )
    folder = Path(os.getenv("UPLOAD_DIR", "./uploads"))
    if not folder.is_dir():
        return
    names = {v for (v,) in bind.execute(sa.text("SELECT voucher FROM orders WHERE voucher IS NOT NULL")) if v}
    for (files,) in bind.execute(sa.text("SELECT files FROM quotes")):
        names.update(n for n in (files or "").split(",") if n)
    have = {n for (n,) in bind.execute(sa.text("SELECT name FROM uploads"))}
    uploads = sa.table(
        "uploads", sa.column("name", sa.String), sa.column("created", sa.DateTime), sa.column("data", sa.LargeBinary)
    )
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for name in sorted(names - have):
        path = folder / name
        if "/" not in name and path.is_file():
            op.bulk_insert(uploads, [{"name": name, "created": now, "data": path.read_bytes()}])


def downgrade() -> None:
    op.drop_table("uploads")
