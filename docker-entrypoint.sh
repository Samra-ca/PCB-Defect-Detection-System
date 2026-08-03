#!/bin/sh
set -e

# Apply pending schema migrations before serving traffic.
alembic upgrade head

exec uvicorn api.app:app --app-dir backend --host 0.0.0.0 --port 8000
