"""gasto hormiga

Revision ID: c3d8a51e7b20
Revises: b7e2c41d9f03
Create Date: 2026-12-15 15:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision: str = "c3d8a51e7b20"
down_revision: Union[str, Sequence[str], None] = "b7e2c41d9f03"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # server_default para que las filas que ya existen queden en false sin romper el NOT NULL.
    op.add_column(
        "movements",
        sa.Column("is_small_expense", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    # Alembic no detecta los CHECK al autogenerar: este va a mano.
    op.create_check_constraint(
        op.f("ck_movements_small_expense_cargo"),
        "movements",
        "NOT is_small_expense OR type = 'cargo'",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(op.f("ck_movements_small_expense_cargo"), "movements", type_="check")
    op.drop_column("movements", "is_small_expense")
