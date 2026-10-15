#!/usr/bin/env bash
set -euo pipefail

echo "Starting TraceForge with Docker Compose..."
docker compose up --build -d
echo
echo "TraceForge is starting."
echo "Web:  http://localhost:8080"
echo "API:  http://localhost:8000"
echo "Docs: http://localhost:8000/docs"
echo
echo "Use: docker compose logs -f"
