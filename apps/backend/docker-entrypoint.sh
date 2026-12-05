#!/bin/sh
# Avvia il processo del servizio dopo le eventuali migrazioni.
set -eu

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "Applying Prisma migrations"
  ./node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma
fi

if [ "${1:-api}" = "worker" ]; then
  echo "Starting worker"
  exec node dist/worker.js "${2:-}"
fi

if [ "${1:-api}" = "import:comuni" ]; then
  echo "Importing ISTAT comuni"
  exec node dist/import-comuni.js
fi

echo "Starting API"
exec node dist/main.js
