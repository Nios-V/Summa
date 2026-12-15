from datetime import date

from pydantic import BaseModel, ConfigDict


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


class ImportResponse(BaseModel):
    statement: StatementOut
    movement_count: int
    uncategorized_count: int
    warnings: list[str]