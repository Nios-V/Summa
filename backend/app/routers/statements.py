from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, UploadFile, Request
from sqlalchemy import select
from sqlalchemy.orm  import Session

from app.db import get_session
from app.models import Statement
from app.parsers.base import (
    EncryptedPdfError,
    InvalidStatementError,
    StatementError,
    UnsupportedStatementError
)
from app.routers.deps import SessionDep
from app.schemas import ImportResponse, StatementOut, StatementSummary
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


@router.get("")
def list_statements(session: SessionDep) -> list[StatementOut]:
    statements = session.scalars(select(Statement).order_by(Statement.period_start.desc()))
    return [StatementOut.model_validate(statement) for statement in statements]


@router.get("/{statement_id}/summary")
def get_statement_summary(statement_id: int, session: SessionDep) -> StatementSummary:
    statement = session.get(Statement, statement_id)
    if statement is None:
        raise HTTPException(404, f"No existe la cartola {statement_id}.")
    return build_statement_summary(session, statement)
