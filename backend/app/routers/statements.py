from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, UploadFile, Request
from sqlalchemy import func, select
from sqlalchemy.orm  import Session

from app.categorization.matcher import all_rules, categorize
from app.db import get_session
from app.models import CategorizedBy, Movement, Statement
from app.parsers.base import (
    EncryptedPdfError,
    InvalidStatementError,
    StatementError,
    UnsupportedStatementError
)
from app.routers.deps import BaseRulesDep, SessionDep
from app.schemas import ImportResponse, StatementListItem, StatementOut, StatementSummary
from app.services.importer import DuplicateStatementError, import_statement
from app.services.summary import build_statement_summary

router = APIRouter(prefix="/api/statements", tags=["cartolas"])

ERROR_STATUS: dict[type[StatementError], int] = {
    EncryptedPdfError: 400,
    UnsupportedStatementError: 415,
    InvalidStatementError: 422,
    DuplicateStatementError: 409
}

@router.post("", status_code=201)
def upload_statement(file: UploadFile, request: Request, session: Annotated[Session, Depends(get_session)]) -> ImportResponse:
    data =  file.file.read()

    try:
        result = import_statement(session, data, request.app.state.base_rules)
    except StatementError as error:
        status_code = ERROR_STATUS.get(type(error), 400)
        raise HTTPException(status_code=status_code, detail=str(error)) from error

    return ImportResponse(
        statement=StatementOut.model_validate(result.statement),
        movement_count=len(result.statement.movements),
        uncategorized_count=sum(1 for m in result.statement.movements if m.category_id is None),
        warnings=result.warnings
    )


def get_statement_or_404(session: Session, statement_id: int, *, deleted: bool = False) -> Statement:
    """Busca una cartola activa o, con deleted=True, una que esté en "Cartolas borradas"."""
    statement = session.get(Statement, statement_id)
    if statement is None or (statement.deleted_at is not None) != deleted:
        detail = (
            f"La cartola {statement_id} no está en «Cartolas borradas»."
            if deleted
            else f"No existe la cartola {statement_id}."
        )
        raise HTTPException(404, detail)
    return statement


def to_list_item(statement: Statement, movement_count: int) -> StatementListItem:
    return StatementListItem(
        **StatementOut.model_validate(statement).model_dump(),
        movement_count=movement_count,
        deleted_at=statement.deleted_at,
    )


@router.get("")
def list_statements(session: SessionDep, deleted: bool = False) -> list[StatementListItem]:
    """Las cartolas activas o, con deleted=true, las que están en "Cartolas borradas"."""
    is_deleted = Statement.deleted_at.is_not(None) if deleted else Statement.deleted_at.is_(None)
    counts = select(Movement.statement_id, func.count().label("movement_count")).group_by(Movement.statement_id).subquery()
    rows = session.execute(
        select(Statement, func.coalesce(counts.c.movement_count, 0))
        .outerjoin(counts, counts.c.statement_id == Statement.id)
        .where(is_deleted)
        .order_by(Statement.period_start.desc())
    )
    return [to_list_item(statement, count) for statement, count in rows]


@router.get("/{statement_id}/summary")
def get_statement_summary(statement_id: int, session: SessionDep) -> StatementSummary:
    return build_statement_summary(session, get_statement_or_404(session, statement_id))


@router.delete("/{statement_id}")
def delete_statement(statement_id: int, session: SessionDep) -> StatementListItem:
    """Borrado lógico: la cartola pasa a "Cartolas borradas" con sus notas y correcciones intactas."""
    statement = get_statement_or_404(session, statement_id)
    statement.deleted_at = datetime.now(UTC)
    session.commit()
    return to_list_item(statement, len(statement.movements))


@router.post("/{statement_id}/restore")
def restore_statement(statement_id: int, session: SessionDep, base_rules: BaseRulesDep) -> StatementListItem:
    statement = get_statement_or_404(session, statement_id, deleted=True)
    statement.deleted_at = None
    # Mientras estuvo borrada pudieron cambiar las reglas: se le aplican las de hoy, salvo a lo corregido a mano.
    rules = all_rules(session, base_rules)
    for movement in statement.movements:
        if movement.categorized_by != CategorizedBy.MANUAL.value:
            categorize(movement, rules)
    session.commit()
    return to_list_item(statement, len(statement.movements))


@router.delete("/{statement_id}/permanent", status_code=204)
def purge_statement(statement_id: int, session: SessionDep) -> None:
    """Borrado definitivo, solo desde "Cartolas borradas": se van la cartola y todos sus movimientos."""
    statement = get_statement_or_404(session, statement_id, deleted=True)
    session.delete(statement)
    session.commit()
