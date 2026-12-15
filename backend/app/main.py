from fastapi import FastAPI, Response, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from app.categorization.catalog import  load_catalog, sync_base_categories
from app.db import engine, SessionLocal

from app.routers import categories, movements, rules, statements

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    with SessionLocal() as session:
        app.state.base_rules = sync_base_categories(session, load_catalog())
    yield


app = FastAPI(title="Summa API", lifespan=lifespan)

app.include_router(statements.router)
app.include_router(categories.router)
app.include_router(movements.router)
app.include_router(rules.router)


@app.get("/api/health")
def health(response: Response) -> dict[str, str]:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except SQLAlchemyError:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"status": "degraded", "database": "unreachable"}
    return {"status": "ok", "database": "ok"}
