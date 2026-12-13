# Summa

Sube la cartola mensual de tu banco y Summa te muestra en qué gastaste, por categoría, con montos y porcentajes.

> En construcción. El diseño está en [SPEC.md](SPEC.md).

## Levantarlo

Requiere Docker.

```bash
docker compose up --build
```

- App: http://localhost:8080
- API (documentación interactiva): http://localhost:8000/docs

## Estructura

```
backend/    API en FastAPI (Python)
frontend/   Interfaz en React + TypeScript (Vite)
docker-compose.yml   Postgres + backend + frontend
```

## Desarrollo local sin Docker

```bash
# Backend
cd backend
python -m venv .venv
.venv/Scripts/activate   # en macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
uvicorn app.main:app --reload

# Frontend (otra terminal)
cd frontend
npm install
npm run dev
```
