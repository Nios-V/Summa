"""borrado logico de cartolas

Revision ID: d91f6c2a4e57
Revises: c3d8a51e7b20
Create Date: 2026-12-24 10:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision: str = "d91f6c2a4e57"
down_revision: Union[str, Sequence[str], None] = "c3d8a51e7b20"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("statements", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("statements", "deleted_at")
