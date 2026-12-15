from collections import defaultdict
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Category, CategoryType, Movement, Statement
from app.parsers.base import MovementType
from app.schemas import (
    CategorySpend,
    SmallExpenses,
    SpendingSummary,
    StatementOut,
    StatementSummary,
    UncategorizedSpend,
)


@dataclass(frozen=True)
class GroupTotal:
    """Una fila del GROUP BY: suma de los movimientos de una categoría, un tipo y una marca de gasto hormiga."""

    category_id: int | None
    movement_type: MovementType
    amount: int
    count: int
    small_expense: bool = False


@dataclass(frozen=True)
class CategoryInfo:
    id: int
    name: str
    type: CategoryType
    parent_id: int | None


def percent(amount: int, total: int) -> float:
    return round(100 * amount / total, 1) if total else 0.0


def signed_amount(group: GroupTotal, category_type: CategoryType) -> int:
    """El gasto y el ahorro crecen con los cargos; el ingreso, con los abonos.

    El movimiento contrario resta: un reembolso (abono) categorizado como gasto baja ese gasto.
    """
    grows_with = MovementType.ABONO if category_type == CategoryType.INGRESO else MovementType.CARGO
    return group.amount if group.movement_type == grows_with else -group.amount


def summarize(groups: list[GroupTotal], categories: dict[int, CategoryInfo]) -> SpendingSummary:
    net: dict[int, int] = defaultdict(int)
    uncategorized_spent = uncategorized_count = uncategorized_income = 0
    small_spent = small_count = 0

    for group in groups:
        # Los gastos hormiga se cuentan solo si suman al gasto total: sin clasificar o en una categoría de gasto.
        counts_as_spending = group.category_id is None or categories[group.category_id].type == CategoryType.GASTO
        if group.small_expense and group.movement_type == MovementType.CARGO and counts_as_spending:
            small_spent += group.amount
            small_count += group.count

        if group.category_id is None:
            if group.movement_type == MovementType.CARGO:
                uncategorized_spent += group.amount
                uncategorized_count += group.count
            else:
                uncategorized_income += group.amount
            continue
        category = categories[group.category_id]
        net[category.id] += signed_amount(group, category.type)

    def total_of(category_type: CategoryType) -> int:
        return sum(amount for id_, amount in net.items() if categories[id_].type == category_type)

    total_spent = total_of(CategoryType.GASTO) + uncategorized_spent

    # Árbol del gasto: desde cada categoría con movimientos se sube hasta su raíz,
    # para que un padre aparezca aunque solo sus subcategorías tengan movimientos.
    children: dict[int, set[int]] = defaultdict(set)
    roots: set[int] = set()
    for id_ in net:
        if categories[id_].type != CategoryType.GASTO:
            continue
        current = id_
        while (parent_id := categories[current].parent_id) is not None:
            children[parent_id].add(current)
            current = parent_id
        roots.add(current)

    def build(id_: int) -> CategorySpend:
        subcategories = sort_by_amount([build(child) for child in children[id_]])
        amount = net.get(id_, 0) + sum(sub.amount for sub in subcategories)
        return CategorySpend(
            category_id=id_,
            name=categories[id_].name,
            amount=amount,
            percent=percent(amount, total_spent),
            subcategories=subcategories,
        )

    return SpendingSummary(
        total_spent=total_spent,
        total_income=total_of(CategoryType.INGRESO),
        total_saved=total_of(CategoryType.AHORRO),
        uncategorized_income=uncategorized_income,
        categories=sort_by_amount([build(root) for root in roots]),
        uncategorized=UncategorizedSpend(
            amount=uncategorized_spent,
            percent=percent(uncategorized_spent, total_spent),
            count=uncategorized_count,
        ),
        small_expenses=SmallExpenses(
            amount=small_spent,
            percent=percent(small_spent, total_spent),
            count=small_count,
        ),
    )


def sort_by_amount(items: list[CategorySpend]) -> list[CategorySpend]:
    """De mayor a menor, sin las categorías que quedaron en cero (por ejemplo, una compra reembolsada entera)."""
    return sorted((item for item in items if item.amount != 0), key=lambda item: item.amount, reverse=True)


def load_groups(session: Session, statement_id: int) -> list[GroupTotal]:
    rows = session.execute(
        select(
            Movement.category_id,
            Movement.type,
            Movement.is_small_expense,
            func.sum(Movement.amount),
            func.count(),
        )
        .where(Movement.statement_id == statement_id)
        .group_by(Movement.category_id, Movement.type, Movement.is_small_expense)
    )
    # En Postgres, SUM de un BIGINT devuelve NUMERIC (Decimal en Python): por eso el int().
    return [
        GroupTotal(category_id, MovementType(movement_type), int(total), count, small_expense)
        for category_id, movement_type, small_expense, total, count in rows
    ]


def load_categories(session: Session) -> dict[int, CategoryInfo]:
    return {
        category.id: CategoryInfo(category.id, category.name, CategoryType(category.type), category.parent_id)
        for category in session.scalars(select(Category))
    }


def build_statement_summary(session: Session, statement: Statement) -> StatementSummary:
    summary = summarize(load_groups(session, statement.id), load_categories(session))
    return StatementSummary(statement=StatementOut.model_validate(statement), **summary.model_dump())
