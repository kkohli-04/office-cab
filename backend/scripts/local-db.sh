#!/usr/bin/env bash
# Start a throwaway local PostgreSQL 16 for development/tests (needs the postgresql-16 binaries).
# Usage: scripts/local-db.sh [start|stop]
set -euo pipefail
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
PGDATA=${PGDATA:-/var/lib/postgresql/bloopdata}
PORT=${DB_PORT:-54329}
RUNAS=${RUNAS:-postgres}
as() { if [ "$(id -un)" = "$RUNAS" ]; then bash -c "$1"; else su "$RUNAS" -c "$1"; fi; }
if [ "${1:-start}" = "stop" ]; then as "$PGBIN/pg_ctl -D $PGDATA stop -m fast"; exit 0; fi
if [ ! -f "$PGDATA/PG_VERSION" ]; then
  mkdir -p "$PGDATA"; chown "$RUNAS" "$PGDATA"; chmod 700 "$PGDATA"
  PW=$(mktemp); echo "${PG_SUPER_PW:-devpass}" > "$PW"; chown "$RUNAS" "$PW"
  as "$PGBIN/initdb -D $PGDATA -U postgres --auth-host=scram-sha-256 --auth-local=trust --pwfile=$PW -E UTF8 --locale=C.UTF-8 >/dev/null"
  rm -f "$PW"
fi
as "$PGBIN/pg_ctl -D $PGDATA -o '-p $PORT -k /tmp' -l $PGDATA/log.txt -w start" || true
export PGPASSWORD=${PG_SUPER_PW:-devpass}
psql -h 127.0.0.1 -p "$PORT" -U postgres -tAc "SELECT 1 FROM pg_roles WHERE rolname='bloop'" | grep -q 1 || psql -h 127.0.0.1 -p "$PORT" -U postgres -c "CREATE ROLE bloop LOGIN PASSWORD '${DB_PASSWORD:-bloop_dev_pw}'"
for d in bloop bloop_test; do psql -h 127.0.0.1 -p "$PORT" -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$d'" | grep -q 1 || psql -h 127.0.0.1 -p "$PORT" -U postgres -c "CREATE DATABASE $d OWNER bloop"; done
echo "PostgreSQL ready on 127.0.0.1:$PORT (databases: bloop, bloop_test)"
