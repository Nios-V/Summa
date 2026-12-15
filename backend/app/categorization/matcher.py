from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CategorizedBy, Movement, Rule

@dataclass(frozen=True)
class CompiledRule:
    pattern: str
    category_id: int
    source: CategorizedBy

def pick_rule(description: str, rules: list[CompiledRule]) -> CompiledRule  | None:
    text = description.upper()
    candidates = [rule for rule in rules if rule.pattern in text]
    if  not candidates:
        return None
    return max(candidates, key=lambda rule: (rule.source == CategorizedBy.REGLA_USUARIO, len(rule.pattern)))

def load_user_rules(session: Session) -> list[CompiledRule]:
    return [
        CompiledRule(rule.pattern.upper(), rule.category_id, CategorizedBy.REGLA_USUARIO)
        for rule in session.scalars(select(Rule))
    ]


def categorize(movement: Movement, rules: list[CompiledRule]) -> None:
    if movement.categorized_by == CategorizedBy.MANUAL:
        return
    rule = pick_rule(movement.description, rules)
    movement.category_id = rule.category_id if rule else None
    movement.categorized_by = rule.source.value if rule else None