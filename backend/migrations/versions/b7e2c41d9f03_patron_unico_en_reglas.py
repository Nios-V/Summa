"""patron unico en reglas

Revision ID: b7e2c41d9f03
Revises: 96591a609a9d
Create Date: 2026-12-15 09:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = "b7e2c41d9f03"
down_revision: Union[str, Sequence[str], None] = "96591a609a9d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_unique_constraint(op.f("uq_rules_pattern"), "rules", ["pattern"])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(op.f("uq_rules_pattern"), "rules", type_="unique")
