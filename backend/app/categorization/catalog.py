from dataclasses import dataclass
from pathlib import Path

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.categorization.matcher import CompiledRule
from app.models import CategorizedBy, Category, CategoryType

CATALOG_PATH = Path(__file__).with_name("categorias_base.yaml")


@dataclass(frozen=True)
class BaseCategory:
    name: str
    type: CategoryType
    rules: list[str]
    children: list["BaseCategory"]


def load_catalog(path: Path = CATALOG_PATH) -> list[BaseCategory]:
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    return [_parse(item, parent_type=None) for item in raw["categorias"]]


def _parse(item: dict, parent_type: CategoryType | None) -> BaseCategory:
    if parent_type is not None and "tipo" in item:
        raise ValueError(f"La subcategoría {item['nombre']!r} no lleva tipo: hereda el de su categoría padre.")
    category_type = parent_type or CategoryType(item["tipo"])
    return BaseCategory(
        name=item["nombre"],
        type=category_type,
        rules=item.get("reglas", []),
        children=[_parse(child, category_type) for child in item.get("subcategorias", [])],
    )


def sync_base_categories(session: Session, catalog: list[BaseCategory]) -> list[CompiledRule]:
    """Crea o actualiza las categorías base y devuelve sus reglas listas para usar."""
    rules: list[CompiledRule] = []

    def sync(base: BaseCategory, parent_id: int | None) -> None:
        category = _upsert(session, base, parent_id)
        rules.extend(
            CompiledRule(pattern.upper(), category.id, CategorizedBy.REGLA_BASE)
            for pattern in base.rules
        )
        for child in base.children:
            sync(child, category.id)

    for base in catalog:
        sync(base, parent_id=None)
    session.commit()
    return rules


def _upsert(session: Session, base: BaseCategory, parent_id: int | None) -> Category:
    category = session.scalar(
        select(Category).where(Category.name == base.name, Category.parent_id == parent_id)
    )
    if category is None:
        category = Category(name=base.name, type=base.type.value, parent_id=parent_id, is_default=True)
        session.add(category)
        session.flush()  # Para que Postgres le asigne el id.
    else:
        category.type = base.type.value
    return category