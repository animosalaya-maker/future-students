#!/bin/sh
# Runs once when the Postgres volume is first created (docker-entrypoint-initdb.d).
# The API must NOT connect as a superuser: superusers skip row-level security (institution isolation).
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<SQL
CREATE ROLE edu LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE PASSWORD '${APP_DB_PASSWORD}';
CREATE DATABASE edu OWNER edu;
SQL
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname edu -c "CREATE EXTENSION IF NOT EXISTS citext;"
