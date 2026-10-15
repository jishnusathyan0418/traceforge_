.PHONY: up down logs test backend frontend migrate

up:
	docker compose up --build

down:
	docker compose down

logs:
	docker compose logs -f

test:
	cd backend && pytest -q

migrate:
	cd backend && alembic upgrade head

backend:
	cd backend && uvicorn app.main:app --reload

frontend:
	cd frontend && npm run dev
