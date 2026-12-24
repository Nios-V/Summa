from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.models import CategoryType

NonEmptyText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class StatementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    bank: str
    product: str
    statement_number: int
    period_start: date
    period_end: date
    opening_balance: int
    closing_balance: int


class StatementListItem(StatementOut):
    movement_count: int
    deleted_at: datetime | None


class ImportResponse(BaseModel):
    statement: StatementOut
    movement_count: int
    uncategorized_count: int
    warnings: list[str]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: CategoryType
    parent_id: int | None
    is_default: bool


class CategoryCreate(BaseModel):
    name: NonEmptyText
    parent_id: int | None = None
    type: CategoryType | None = None  # Solo para categorías principales: las subcategorías lo heredan.


class CategoryUpdate(BaseModel):
    name: NonEmptyText | None = None
    parent_id: int | None = None  # null la deja como categoría principal; si no se manda, no se mueve.


class MovementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    statement_id: int
    position: int
    date: date
    description: str
    type: str
    amount: int
    balance: int
    category_id: int | None
    categorized_by: str | None
    note: str | None
    is_small_expense: bool


class MovementUpdate(BaseModel):
    category_id: int | None = None
    note: str | None = None
    is_small_expense: bool | None = None


class RuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    pattern: str
    category_id: int
    created_at: datetime


class RuleCreate(BaseModel):
    pattern: NonEmptyText
    category_id: int
    movement_id: int | None = None  # El movimiento desde el que se crea la regla, si lo hay.


class RuleCreated(BaseModel):
    rule: RuleOut
    updated_movements: int


class RulesRecalculated(BaseModel):
    updated_movements: int


class CategorySpend(BaseModel):
    category_id: int
    name: str
    amount: int  # Incluye lo de sus subcategorías.
    percent: float  # Sobre el gasto total, no sobre la categoría padre.
    subcategories: list["CategorySpend"] = []


class UncategorizedSpend(BaseModel):
    amount: int
    percent: float
    count: int


class SmallExpenses(BaseModel):
    """Gastos hormiga: ya están sumados en sus categorías; esto es una vista aparte, no se suma de nuevo."""

    amount: int
    percent: float  # Sobre el gasto total.
    count: int


class SpendingSummary(BaseModel):
    total_spent: int  # Incluye los cargos sin clasificar.
    total_income: int
    total_saved: int
    uncategorized_income: int  # Abonos sin clasificar: se informan aparte, no suman al ingreso.
    categories: list[CategorySpend]
    uncategorized: UncategorizedSpend
    small_expenses: SmallExpenses


class StatementSummary(SpendingSummary):
    statement: StatementOut
