#!/bin/sh
# 여러 번 실행해도 결과가 같아야 한다. pnpm storage:up 마다 다시 돈다. 앱 키는 출력하지 않는다.
set -eu

: "${MINIO_ROOT_USER:?}"
: "${MINIO_ROOT_PASSWORD:?}"
: "${ISSUER_STORAGE_BUCKET:?}"
: "${ISSUER_STORAGE_ACCESS_KEY:?}"
: "${ISSUER_STORAGE_SECRET_KEY:?}"

export HOME=/tmp
mc alias set local "${MINIO_ENDPOINT:-http://minio:9000}" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null

configure_bucket() {
  bucket="$1"
  access_key="$2"
  secret_key="$3"
  policy="${bucket}-readwrite"
  policy_file=/tmp/policy.json
mc mb --ignore-existing "local/${bucket}"
mc anonymous set none "local/${bucket}"

# 앱 계정은 이 버킷의 객체 읽기·쓰기·삭제만 한다. 버킷 생성·정책 변경 권한은 주지 않는다.
cat > "$policy_file" <<JSON
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::${bucket}/*"]
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetBucketLocation", "s3:ListBucket"],
      "Resource": ["arn:aws:s3:::${bucket}"]
    }
  ]
}
JSON
mc admin policy create local "$policy" "$policy_file"
mc admin user add local "$access_key" "$secret_key" >/dev/null

# 고정한 mc 버전에서는 이미 붙은 정책을 다시 붙여도 성공한다.
mc admin policy attach local "$policy" --user "$access_key" >/dev/null

echo "MinIO 초기화 완료: bucket=${bucket} policy=${policy}"
}

configure_bucket "$ISSUER_STORAGE_BUCKET" "$ISSUER_STORAGE_ACCESS_KEY" "$ISSUER_STORAGE_SECRET_KEY"
if [ -n "${BROKER_STORAGE_ACCESS_KEY:-}${BROKER_STORAGE_SECRET_KEY:-}" ]; then
  : "${BROKER_STORAGE_ACCESS_KEY:?}" "${BROKER_STORAGE_SECRET_KEY:?}"
  if [ "$BROKER_STORAGE_ACCESS_KEY" = "$ISSUER_STORAGE_ACCESS_KEY" ] || [ "$BROKER_STORAGE_BUCKET" = "$ISSUER_STORAGE_BUCKET" ]; then
    echo "Broker storage requires a separate bucket and access key." >&2
    exit 1
  fi
  configure_bucket "$BROKER_STORAGE_BUCKET" "$BROKER_STORAGE_ACCESS_KEY" "$BROKER_STORAGE_SECRET_KEY"
fi
