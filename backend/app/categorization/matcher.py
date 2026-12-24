from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CategorizedBy, Movement, Rule, Statement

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


def all_rules(session: Session, base_rules: list[CompiledRule]) -> list[CompiledRule]:
    return load_user_rules(session) + base_rules


def categorize(movement: Movement, rules: list[CompiledRule]) -> None:
    if movement.categorized_by == CategorizedBy.MANUAL:
        return
    rule = pick_rule(movement.description, rules)
    movement.category_id = rule.category_id if rule else None
    movement.categorized_by = rule.source.value if rule else None


def recategorize_all(session: Session, rules: list[CompiledRule]) -> int:
    """Vuelve a aplicar las reglas a todo lo importado, salvo lo corregido a mano y las cartolas borradas.

    Devuelve cuántos movimientos cambiaron de categoría. Las cartolas borradas se recategorizan al restaurarlas.
    """
    # IS DISTINCT FROM también incluye los NULL; un "!=" normal los dejaría fuera.
    movements = session.scalars(
        select(Movement)
        .join(Movement.statement)
        .where(
            Statement.deleted_at.is_(None),
            Movement.categorized_by.is_distinct_from(CategorizedBy.MANUAL.value),
        )
    )
    changed = 0
    for movement in movements:
        before = movement.category_id
        categorize(movement, rules)
        changed += movement.category_id != before
    return changed