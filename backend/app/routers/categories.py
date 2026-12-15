from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.models import Category, CategoryType
from app.routers.deps import SessionDep
from app.schemas import CategoryCreate, CategoryOut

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
