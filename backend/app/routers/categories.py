from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Category, CategoryType, Movement, Rule, Statement
from app.routers.deps import SessionDep
from app.schemas import CategoryCreate, CategoryOut, CategoryUpdate

router = APIRouter(prefix="/api/categories", tags=["categorías"])


@router.get("")
def list_categories(session: SessionDep) -> list[CategoryOut]:
    categories = session.scalars(
        select(Category).order_by(Category.parent_id.nulls_first(), Category.name)
    )
    return [CategoryOut.model_validate(category) for category in categories]


@router.post("", status_code=201)
def create_category(body: CategoryCreate, session: SessionDep) -> CategoryOut:
    if body.parent_id is None:
        if body.type is None:
            raise HTTPException(422, "Una categoría principal necesita un tipo.")
        category_type = body.type
    else:
        if body.type is not None:
            raise HTTPException(422, "Una subcategoría no lleva tipo: hereda el de su categoría padre.")
        parent = session.get(Category, body.parent_id)
        if parent is None:
            raise HTTPException(422, f"No existe la categoría padre {body.parent_id}.")
        if parent.parent_id is not None:
            raise HTTPException(422, "Solo hay dos niveles: no se puede crear una subcategoría dentro de otra.")
        category_type = CategoryType(parent.type)

    existing = session.scalar(
        select(Category).where(Category.name == body.name, Category.parent_id == body.parent_id)
    )
    if existing is not None:
        raise HTTPException(409, f"Ya existe la categoría {body.name!r} (id {existing.id}).")

    category = Category(
        name=body.name,
        type=category_type.value,
        parent_id=body.parent_id,
        is_default=False,
    )
    session.add(category)
    session.commit()
    return CategoryOut.model_validate(category)


def get_own_category_or_404(session: Session, category_id: int) -> Category:
    """Solo las categorías del usuario se editan o borran.

    Las base se sincronizan por nombre al arrancar: si se renombraran, la app las volvería a crear.
    """
    category = session.get(Category, category_id)
    if category is None:
        raise HTTPException(404, f"No existe la categoría {category_id}.")
    if category.is_default:
        raise HTTPException(409, f"«{category.name}» es una categoría base: no se puede editar ni borrar.")
    return category


def plural(count: int, singular: str, plural_form: str) -> str:
    return f"{count} {singular if count == 1 else plural_form}"


@router.patch("/{category_id}")
def update_category(category_id: int, body: CategoryUpdate, session: SessionDep) -> CategoryOut:
    """Renombra una categoría propia o la mueve: dentro de otra principal o como principal."""
    category = get_own_category_or_404(session, category_id)
    fields = body.model_fields_set

    if "name" in fields and body.name is None:
        raise HTTPException(422, "El nombre no puede quedar vacío.")
    name = body.name if body.name is not None else category.name
    parent_id = body.parent_id if "parent_id" in fields else category.parent_id

    if parent_id is not None and parent_id != category.parent_id:
        if parent_id == category.id:
            raise HTTPException(422, "Una categoría no puede ir dentro de sí misma.")
        parent = session.get(Category, parent_id)
        if parent is None:
            raise HTTPException(422, f"No existe la categoría padre {parent_id}.")
        if parent.parent_id is not None:
            raise HTTPException(422, "Solo hay dos niveles: no se puede mover dentro de una subcategoría.")
        has_children = session.scalar(select(func.count()).where(Category.parent_id == category.id))
        if has_children:
            raise HTTPException(422, f"«{category.name}» tiene subcategorías: no puede pasar a ser una subcategoría.")
        # Al moverse dentro de otra categoría, hereda su tipo. Al volver a principal, conserva el que tenía.
        category.type = parent.type

    duplicate = session.scalar(
        select(Category).where(Category.name == name, Category.parent_id == parent_id, Category.id != category.id)
    )
    if duplicate is not None:
        raise HTTPException(409, f"Ya existe la categoría {name!r} en ese lugar (id {duplicate.id}).")

    category.name = name
    category.parent_id = parent_id
    session.commit()
    return CategoryOut.model_validate(category)


@router.delete("/{category_id}", status_code=204)
def delete_category(category_id: int, session: SessionDep) -> None:
    """Borra una categoría propia que nadie usa: sin subcategorías, movimientos ni reglas."""
    category = get_own_category_or_404(session, category_id)

    children = session.scalar(select(func.count()).where(Category.parent_id == category.id)) or 0
    rules = session.scalar(select(func.count()).where(Rule.category_id == category.id)) or 0
    # Cuentan también los movimientos de cartolas borradas: siguen guardados y se pueden restaurar.
    movements, in_deleted = session.execute(
        select(func.count(), func.count(Statement.deleted_at))
        .select_from(Movement)
        .join(Movement.statement)
        .where(Movement.category_id == category.id)
    ).one()

    blockers = []
    if children:
        blockers.append(plural(children, "subcategoría", "subcategorías"))
    if movements:
        text = plural(movements, "movimiento", "movimientos")
        if in_deleted:
            text += f" ({in_deleted} en cartolas borradas)"
        blockers.append(text)
    if rules:
        blockers.append(plural(rules, "regla", "reglas"))
    if blockers:
        raise HTTPException(
            409,
            f"No se puede borrar «{category.name}»: tiene {', '.join(blockers)}. "
            "Muévelos a otra categoría o bórralos primero.",
        )

    session.delete(category)
    session.commit()
