from  dataclasses import dataclass

from app.categorization.matcher import CompiledRule, categorize, load_user_rules
from sqlalchemy  import select
from sqlalchemy.orm import Session

from app.models import Movement, Statement
from app.parsers.base import MovementType, ParsedStatement, StatementError
from app.parsers.registry import find_parser

class DuplicateStatementError(StatementError):
    def __init__(self, existing_id: int, deleted: bool = False) -> None:
        if deleted:
            message = (
                "Esta cartola está en «Cartolas borradas». "
                "Restáurala, o bórrala definitivamente para volver a importarla."
            )
        else:
            message = f"Esta cartola ya fue importada (id: {existing_id})."
        super().__init__(message)
        self.existing_id = existing_id
        self.deleted = deleted

@dataclass(frozen=True)
class ImportResult:
    statement: Statement
    warnings: list[str]

def find_balance_mismatches(parsed: ParsedStatement) -> list[str]:
    """Lista los warnings de los diferentes movimientos de la cartola"""
    warnings: list[str] = []
    expected = parsed.opening_balance
    for position, movement in enumerate(parsed.movements, start=1):
        if movement.type == MovementType.ABONO:
            expected += movement.amount
        else:
            expected -= movement.amount
        if expected != movement.balance:
            warnings.append(
                f"Fila {position}: el saldo debería ser {expected} y la  cartola dice {movement.balance}"
            )
            expected = movement.balance
    if expected != parsed.closing_balance:
        warnings.append(
            f"El saldo final debería ser {expected} y la cartola dice {parsed.closing_balance}"
        )
    return warnings

def find_existing(session: Session, parsed: ParsedStatement) -> Statement | None:
    return session.scalar(
        select(Statement).where(
            Statement.bank == parsed.bank,
            Statement.account_number == parsed.account_number,
            Statement.statement_number == parsed.statement_number,
            Statement.period_start == parsed.period_start
        )
    )

def import_statement(session: Session, data: bytes, base_rules: list[CompiledRule]) -> ImportResult:
    parsed = find_parser(data).parse(data)

    existing = find_existing(session, parsed)
    if existing is not None:
        # También cuenta una cartola borrada: sigue guardada hasta que se borre definitivamente.
        raise DuplicateStatementError(existing.id, deleted=existing.deleted_at is not None)

    statement = Statement(
        bank=parsed.bank,
        product=parsed.product,
        account_number=parsed.account_number,
        statement_number=parsed.statement_number,
        period_start=parsed.period_start,
        period_end=parsed.period_end,
        opening_balance=parsed.opening_balance,
        closing_balance=parsed.closing_balance,
        movements=[
            Movement(
                position=position,
                date=movement.date,
                description=movement.description,
                type=movement.type.value,
                amount=movement.amount,
                balance=movement.balance,
            )
            for position, movement in enumerate(parsed.movements, start=1)
        ],
    )
    
    rules = load_user_rules(session) + base_rules
    for movement in statement.movements:
        categorize(movement, rules)

    session.add(statement)
    session.commit()
    return ImportResult(statement=statement, warnings=find_balance_mismatches(parsed=parsed))