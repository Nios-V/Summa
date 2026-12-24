from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    MetaData,
    UniqueConstraint,
    false,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.parsers.base import MovementType

class CategoryType(StrEnum):
    GASTO = "gasto"
    INGRESO = "ingreso"
    AHORRO = "ahorro"
    TRANSFERENCIA_INTERNA = "transferencia_interna"

class CategorizedBy(StrEnum):
    MANUAL = "manual"
    REGLA_USUARIO = "regla_usuario"
    REGLA_BASE = "regla_base"

def check_in(column: str, enum: type[StrEnum]) -> str:
    values = ", ".join(f"'{member.value}'" for member in enum)
    return f"{column} IN ({values})"

class Base(DeclarativeBase):

    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(column_0_label)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
            "pk": "pk_%(table_name)s",
        }
    )

class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (
        # Sin NULLS NOT DISTINCT, Postgres permitiría dos categorías principales con el mismo nombre.
        UniqueConstraint("parent_id", "name", postgresql_nulls_not_distinct=True),
        CheckConstraint(check_in("type", CategoryType), name="type"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    type: Mapped[str]
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"))
    is_default: Mapped[bool] = mapped_column(default=False)


class Statement(Base):
    __tablename__ = "statements"
    __table_args__ = (
        UniqueConstraint("bank", "account_number", "statement_number", "period_start"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    bank: Mapped[str]
    product: Mapped[str]
    account_number: Mapped[str]
    statement_number: Mapped[int]
    period_start: Mapped[date]
    period_end: Mapped[date]
    opening_balance: Mapped[int] = mapped_column(BigInteger)
    closing_balance: Mapped[int] = mapped_column(BigInteger)
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    # Borrado lógico: con fecha, la cartola está en "Cartolas borradas" y sus movimientos no se muestran ni se suman.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    movements: Mapped[list["Movement"]] = relationship(
        back_populates="statement",
        cascade="all, delete-orphan",
        order_by="Movement.position",
    )


class Movement(Base):
    __tablename__ = "movements"
    __table_args__ = (
        UniqueConstraint("statement_id", "position"),
        CheckConstraint(check_in("type", MovementType), name="type"),
        CheckConstraint("amount > 0", name="amount_positive"),
        CheckConstraint(check_in("categorized_by", CategorizedBy), name="categorized_by"),
        # Un gasto hormiga es una compra chica: un abono no puede serlo.
        CheckConstraint(f"NOT is_small_expense OR type = '{MovementType.CARGO.value}'", name="small_expense_cargo"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    statement_id: Mapped[int] = mapped_column(ForeignKey("statements.id", ondelete="CASCADE"))
    position: Mapped[int]
    date: Mapped[date]
    description: Mapped[str]
    type: Mapped[str]
    amount: Mapped[int] = mapped_column(BigInteger)
    balance: Mapped[int] = mapped_column(BigInteger)
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"))
    categorized_by: Mapped[str | None]
    note: Mapped[str | None]
    # Gasto hormiga: marca que pone solo el usuario, aparte de la categoría. Las reglas no la tocan.
    is_small_expense: Mapped[bool] = mapped_column(default=False, server_default=false())

    statement: Mapped[Statement] = relationship(back_populates="movements")


class Rule(Base):
    __tablename__ = "rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    pattern: Mapped[str] = mapped_column(unique=True)  # Se guarda en mayúsculas.
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())