#!/usr/bin/env bash
set -euo pipefail
test "$#" -eq 1
: "${ISSUER_STORAGE_BUCKET:?Set the bucket configured on Issuer}"
: "${BROKER_STORAGE_BUCKET:?Set the bucket configured on Broker}"

cd "$1"
export AWS_PAGER=""
aws_args=(--profile "${AWS_PROFILE:-default}" --region ap-northeast-2 --no-cli-pager)
aws "${aws_args[@]}" sts get-caller-identity --output table
printf 'Issuer bucket: %s\nBroker bucket: %s\n' "$ISSUER_STORAGE_BUCKET" "$BROKER_STORAGE_BUCKET"
IFS= read -r -p 'Type upload to send PDF files: ' confirmation
test "$confirmation" = upload

proof="$(mktemp)"
trap 'rm -f "$proof"' EXIT

upload_pdf() {
  local bucket=$1 key=$2
  if ! aws "${aws_args[@]}" s3api put-object --bucket "$bucket" --key "$key" \
    --content-type application/pdf --if-none-match '*' --body "$key" >/dev/null; then
    aws "${aws_args[@]}" s3api get-object --bucket "$bucket" --key "$key" "$proof" >/dev/null
    if ! cmp -s "$key" "$proof"; then
      printf 'Stored PDF differs from this package: s3://%s/%s\n' "$bucket" "$key" >&2
      return 1
    fi
  fi
  printf 'OK s3://%s/%s\n' "$bucket" "$key"
}

shopt -s nullglob
issuer_files=(demo/showcase/*/WO*/stage-1/business-plan-v4.pdf)
broker_files=(demo/showcase/*/WO*/stage-{2,3,4}/{filing-v3,disclosure-v3}.pdf)
[[ ${#issuer_files[@]} -eq 16 && ${#broker_files[@]} -eq 96 ]]
for file in "${issuer_files[@]}"; do upload_pdf "$ISSUER_STORAGE_BUCKET" "$file"; done
for file in "${broker_files[@]}"; do upload_pdf "$BROKER_STORAGE_BUCKET" "$file"; done
