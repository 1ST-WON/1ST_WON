#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
  --check) seed_check=true ;;
  --apply) seed_check=false ;;
  *) printf 'Usage: bash %s --check|--apply <package directory>\n' "$0" >&2; exit 2 ;;
esac
test "$#" -eq 2
: "${PGHOST:?Set PGHOST to the RDS DNS endpoint}"
: "${PGUSER:?Set PGUSER to the database administrator}"
: "${PGSSLROOTCERT:?Set PGSSLROOTCERT to the absolute path of the RDS CA bundle}"
[[ "$PGHOST" =~ ^[a-zA-Z0-9.-]+\.ap-northeast-2\.rds\.amazonaws\.com$ ]]
[[ -r "$PGSSLROOTCERT" && "$PGSSLROOTCERT" = /* ]]
if [[ -n ${PGHOSTADDR:-} || -n ${PGSERVICE:-} || -n ${PGPASSWORD:-} ]]; then
  printf 'Unset PGHOSTADDR, PGSERVICE and PGPASSWORD before running.\n' >&2
  exit 2
fi
export PGDATABASE=woncoin PGPORT=5432 PGSSLMODE=verify-full PGCONNECT_TIMEOUT=8
seed_dir="$(cd "$(dirname "$0")" && pwd)"
cd "$2"
for file in showcase.tsv showcase-companies.tsv project_profiles.tsv evidence.tsv; do
  test -s "$file"
done
command -v psql >/dev/null
command -v htpasswd >/dev/null

if [[ "$seed_check" = false ]]; then
  IFS= read -r -p "Type $PGHOST/woncoin to apply the showcase seed: " target
  test "$target" = "$PGHOST/woncoin"
fi

IFS= read -rs -p '기존 로컬 시연용 웹 로그인 비밀번호: ' demo_password
printf '\n'
test -n "$demo_password"
password_entry="$(printf '%s\n' "$demo_password" | htpasswd -niBC 10 showcase)"
unset demo_password
export SHOWCASE_PASSWORD_HASH="${password_entry#*:}"
unset password_entry
psql -X -W -v ON_ERROR_STOP=1 -v rds_seed=true -v "seed_check=$seed_check" \
  -c '\getenv password_hash SHOWCASE_PASSWORD_HASH' -f "$seed_dir/seed.sql"
