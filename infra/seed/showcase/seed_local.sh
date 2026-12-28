#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 ]]; then
  printf 'Usage: bash %s <generated media directory>\n' "$0" >&2
  exit 2
fi
media_dir="$(cd "$1" && pwd)"
seed_dir="$(cd "$(dirname "$0")" && pwd)"
container="${COMPOSE_PROJECT_NAME:-wonshowcase}-postgres-1"

test -s "$media_dir/showcase.tsv"
test -s "$media_dir/evidence.tsv"
cmp "$media_dir/project_profiles.tsv" "$seed_dir/project_profiles.tsv"
cmp "$media_dir/showcase.tsv" "$seed_dir/../../../frontend/mts/src/features/offering/mocks/showcase.tsv"
docker exec "$container" sh -ec 'test "$POSTGRES_DB" = won_showcase_local'
docker exec "$container" mkdir -p /tmp/1st-won-showcase
cmp "$media_dir/showcase-companies.tsv" "$seed_dir/../../../frontend/mts/src/features/offering/mocks/showcase-companies.tsv"
docker cp "$media_dir/showcase-companies.tsv" "$container:/tmp/1st-won-showcase/showcase-companies.tsv"
docker cp "$seed_dir/project_profiles.sql" "$container:/tmp/1st-won-showcase/project_profiles.sql"
docker cp "$media_dir/project_profiles.tsv" "$container:/tmp/1st-won-showcase/project_profiles.tsv"
docker cp "$seed_dir/seed.sql" "$container:/tmp/1st-won-showcase/seed.sql"
docker cp "$media_dir/showcase.tsv" "$container:/tmp/1st-won-showcase/showcase.tsv"
docker cp "$media_dir/evidence.tsv" "$container:/tmp/1st-won-showcase/evidence.tsv"

hash_input() {
  printf '%s\n' "$1" | htpasswd -niBC 10 showcase | cut -d: -f2
}
IFS= read -rs -p '시연 웹 로그인 비밀번호: ' demo_password
printf '\n'
if [[ -z $demo_password ]]; then
  printf '%s\n' '비밀번호를 입력하세요.' >&2
  exit 2
fi
password_hash="$(hash_input "$demo_password")"
unset demo_password

docker exec -w /tmp/1st-won-showcase "$container" sh -ec '
  exec psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 \
    -v password_hash="$1" -f seed.sql
' _ "$password_hash"
