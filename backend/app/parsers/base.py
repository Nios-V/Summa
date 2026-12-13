from dataclasses import dataclass
from datetime import date
from enum import StrEnum
from typing import Protocol


class MovementType(StrEnum):
    CARGO = "cargo"
    ABONO = "abono"


@dataclass(frozen=True)
class ParsedMovement:
    date: date
    description: str
    type: MovementType
    amount: int
    balance: int


@dataclass(frozen=True)
class ParsedStatement:
    bank: str
    product: str
    account_number: str
    statement_number: int
    period_start: date
    period_end: date
    opening_balance: int
    closing_balance: int
    movements: list[ParsedMovement]


class StatementParser(Protocol):
    bank: str
    product: str

    def detect(self, data: bytes) -> bool: ...

    def parse(self, data: bytes) -> ParsedStatement: ...


class StatementError(Exception):
    pass


class EncryptedPdfError(StatementError):
    pass


class UnsupportedStatementError(StatementError):
    pass

class InvalidStatementError(StatementError):
    pass
