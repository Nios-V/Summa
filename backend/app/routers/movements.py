from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.categorization.matcher import all_rules, categorize
from app.models import CategorizedBy, Category, Movement, Statement
from app.parsers.base import MovementType
from app.routers.deps import BaseRulesDep, SessionDep
from app.schemas import MovementOut, MovementUpdate

router = APIRouter(prefix="/api/movements", tags=["movimientos"])


def get_movement_or_404(session: Session, movement_id: int) -> Movement:
    movement = session.get(Movement, movement_id)
    # Un movimiento de una cartola borrada no se puede editar: primero hay que restaurarla.
    if movement is None or movement.statement.deleted_at is not None:
        raise HTTPException(404, f"No existe el movimiento {movement_id}.")
    return movement


@router.get("")
def list_movements(
    session: SessionDep,
    statement_id: int | None = None,
    uncategorized: bool = False,
) -> list[MovementOut]:
    query = (
        select(Movement)
        .join(Movement.statement)
        .where(Statement.deleted_at.is_(None))
        .order_by(Movement.statement_id, Movement.position)
    )
    if statement_id is not None:
        query = query.where(Movement.statement_id == statement_id)
    if uncategorized:
        query = query.where(Movement.category_id.is_(None))
    return [MovementOut.model_validate(movement) for movement in session.scalars(query)]


@router.patch("/{movement_id}")
def update_movement(movement_id: int, body: MovementUpdate, session: SessionDep) -> MovementOut:
    """Corrección manual de un movimiento: su categoría (ninguna regla la vuelve a tocar), la nota o la marca de gasto hormiga."""
    movement = get_movement_or_404(session, movement_id)

    # model_fields_set distingue "no mandé el campo" de "lo mandé vacío".
    if "category_id" in body.model_fields_set:
        if body.category_id is None:
            raise HTTPException(
                422, "Para volver a la categoría automática usa DELETE /api/movements/{id}/category."
            )
        if session.get(Category, body.category_id) is None:
            raise HTTPException(422, f"No existe la categoría {body.category_id}.")
        movement.category_id = body.category_id
        movement.categorized_by = CategorizedBy.MANUAL.value

    if "note" in body.model_fields_set:
        movement.note = body.note

    if body.is_small_expense is not None:
        if body.is_small_expense and movement.type != MovementType.CARGO:
            raise HTTPException(422, "Solo un cargo puede ser gasto hormiga.")
        movement.is_small_expense = body.is_small_expense

    session.commit()
    return MovementOut.model_validate(movement)


@router.delete("/{movement_id}/category")
def reset_movement_category(
    movement_id: int,
    session: SessionDep,
    base_rules: BaseRulesDep,
) -> MovementOut:
    """Deshace la corrección manual: las reglas vuelven a decidir la categoría."""
    movement = get_movement_or_404(session, movement_id)
    movement.categorized_by = None
    categorize(movement, all_rules(session, base_rules))
    session.commit()
    return MovementOut.model_validate(movement)
