from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.categorization.matcher import all_rules, recategorize_all
from app.models import Category, Movement, Rule
from app.routers.deps import BaseRulesDep, SessionDep
from app.schemas import RuleCreate, RuleCreated, RuleOut, RulesRecalculated

router = APIRouter(prefix="/api/rules", tags=["reglas"])


@router.get("")
def list_rules(session: SessionDep) -> list[RuleOut]:
    rules = session.scalars(select(Rule).order_by(Rule.pattern))
    return [RuleOut.model_validate(rule) for rule in rules]


@router.post("", status_code=201)
def create_rule(body: RuleCreate, session: SessionDep, base_rules: BaseRulesDep) -> RuleCreated:
    pattern = body.pattern.upper()

    if session.get(Category, body.category_id) is None:
        raise HTTPException(422, f"No existe la categoría {body.category_id}.")

    existing = session.scalar(select(Rule).where(Rule.pattern == pattern))
    if existing is not None:
        raise HTTPException(
            409, f"Ya existe una regla para {pattern!r} (id {existing.id}). Bórrala antes de crear otra."
        )

    if body.movement_id is not None:
        movement = session.get(Movement, body.movement_id)
        if movement is None or movement.statement.deleted_at is not None:
            raise HTTPException(422, f"No existe el movimiento {body.movement_id}.")
        if pattern not in movement.description.upper():
            raise HTTPException(
                422,
                f"{pattern!r} no aparece en la descripción del movimiento "
                f"({movement.description!r}), así que la regla no lo categorizaría.",
            )
        # La regla nace desde este movimiento: si estaba corregido a mano, ahora lo decide la regla.
        movement.categorized_by = None

    rule = Rule(pattern=pattern, category_id=body.category_id)
    session.add(rule)
    session.flush()
    updated = recategorize_all(session, all_rules(session, base_rules))
    session.commit()
    return RuleCreated(rule=RuleOut.model_validate(rule), updated_movements=updated)


@router.delete("/{rule_id}")
def delete_rule(rule_id: int, session: SessionDep, base_rules: BaseRulesDep) -> RulesRecalculated:
    rule = session.get(Rule, rule_id)
    if rule is None:
        raise HTTPException(404, f"No existe la regla {rule_id}.")
    session.delete(rule)
    session.flush()
    updated = recategorize_all(session, all_rules(session, base_rules))
    session.commit()
    return RulesRecalculated(updated_movements=updated)
