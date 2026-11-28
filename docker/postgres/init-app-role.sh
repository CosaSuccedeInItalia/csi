#!/bin/sh
# Eseguito da /bin/sh nel container Linux. Il checkout di questo file usa LF.
# Crea il ruolo applicativo csi_app, senza privilegi di superuser.
# Lo script gira una sola volta, al primo avvio del volume, come superuser
# dell'immagine (POSTGRES_USER). L'API e le migrazioni usano csi_app.
set -eu

if [ -z "${POSTGRES_PASSWORD:-}" ]; then
  echo "POSTGRES_PASSWORD is required to create csi_app" >&2
  exit 1
fi

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=app_password="$POSTGRES_PASSWORD" <<'SQL'
SELECT format(
  'CREATE ROLE csi_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT',
  :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'csi_app')
\gexec
ALTER SCHEMA public OWNER TO csi_app;
-- Prerequisiti del modello dati, predisposti dal proprietario del database.
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;
CREATE SCHEMA IF NOT EXISTS staging AUTHORIZATION csi_app;
SQL
