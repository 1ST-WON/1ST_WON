import argparse
import getpass
import json
import subprocess
from urllib.parse import urlsplit
from uuid import uuid4


DEMO_PIN = "2468"
DEMO_ACCOUNTS = {
    "user01": "7a73012f-78af-5c14-7456-520749684ab5",
    "woori01": "8c2a3d5f-9074-b795-b1b2-769223bb75ef",
}


def request(base_url, path, *, body=None, token=None, key=None):
    config = [
        "url = " + json.dumps(base_url + path),
        'header = "Content-Type: application/json"',
    ]
    if body is not None:
        config.append("data-binary = " + json.dumps(json.dumps(body)))
    if token is not None:
        config.append("header = " + json.dumps("Authorization: Bearer " + token))
    if key is not None:
        config.append("header = " + json.dumps("Idempotency-Key: " + key))

    response = subprocess.run(
        ["curl", "--disable", "--silent", "--show-error", "--max-time", "12",
         "--config", "-", "--write-out", "\n%{http_code}"],
        input="\n".join(config) + "\n",
        capture_output=True,
        text=True,
        check=False,
    )
    if response.returncode:
        raise RuntimeError(f"연결에 실패했습니다. curl 종료 코드 {response.returncode}")
    content, status = response.stdout.rsplit("\n", 1)
    try:
        data = json.loads(content) if content else {}
    except ValueError:
        data = {}
    return int(status), data


def run_account(base_url, login_id, account_id, verify_only):
    password = getpass.getpass(f"{login_id}의 MTS 로그인 비밀번호: ")
    status, data = request(
        base_url, "/api/v1/mts/auth/login", body={"loginId": login_id, "password": password},
    )
    token = data.get("accessToken")
    if status != 200 or not token:
        raise RuntimeError(f"로그인 실패 (HTTP {status}, {data.get('code', '-')})")

    status, data = request(base_url, "/api/v1/accounts", token=token)
    if status != 200:
        raise RuntimeError(f"계좌 조회 실패 (HTTP {status}, {data.get('code', '-')})")
    if data.get("accountId") != account_id:
        raise RuntimeError("응답의 계좌 ID가 지정된 시연 계좌와 일치하지 않습니다.")

    pin = {"accountPin": DEMO_PIN}
    account_path = f"/api/v1/accounts/{account_id}"
    if data.get("pinRegistered") is False:
        if verify_only:
            raise RuntimeError("시연 PIN이 아직 등록되지 않았습니다.")
        status, data = request(
            base_url, f"{account_path}/pin-registrations",
            body=pin, token=token, key=str(uuid4()),
        )
        if status != 204 and data.get("code") != "PIN-002":
            raise RuntimeError(f"PIN 등록 실패 (HTTP {status}, {data.get('code', '-')})")
    elif data.get("pinRegistered") is not True:
        raise RuntimeError("계좌의 PIN 등록 여부를 확인할 수 없습니다.")

    status, data = request(base_url, f"{account_path}/pin-verifications", body=pin, token=token)
    if status != 204:
        raise RuntimeError(f"PIN 확인 실패 (HTTP {status}, {data.get('code', '-')})")
    print(f"{login_id}: PIN 확인 완료")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="https://1stwon.info/mts")
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    base_url = args.base_url.rstrip("/")
    target = urlsplit(base_url)
    allowed = (
        base_url == "https://1stwon.info/mts"
        or target.scheme == "http"
        and target.hostname in {"localhost", "127.0.0.1"}
        and target.path == "/mts"
        and not (target.username or target.password or target.query or target.fragment)
    )
    if not allowed:
        parser.error("배포된 1stwon.info MTS 또는 로컬 개발 MTS만 사용할 수 있습니다.")

    failed = False
    for login_id, account_id in DEMO_ACCOUNTS.items():
        try:
            run_account(base_url, login_id, account_id, args.verify_only)
        except RuntimeError as error:
            print(f"{login_id}: {error}")
            failed = True
    raise SystemExit(int(failed))


if __name__ == "__main__":
    main()
