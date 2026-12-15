from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.categorization.matcher import CompiledRule
from app.db import get_session


def get_base_rules(request: Request) -> list[CompiledRule]:
    return request.app.state.base_rules


SessionDep = Annotated[Session, Depends(get_session)]
BaseRulesDep = Annotated[list[CompiledRule], Depends(get_base_rules)]
