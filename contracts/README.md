# Sepolia 미서명 거래 준비

`ct:prepare`는 공개 배포 입력 한 건을 검증하고 Owner가 검토할 미서명 거래 파일을 만듭니다. Keystore를 열거나 서명·제출하지 않습니다. 입력 파일 준비와 배포는 [컨트랙트 개발 규칙](AGENTS.md)을 따릅니다.

## Windows PowerShell 실행

저장소 루트의 전용 PowerShell 창에서 실행합니다. 입력·출력 디렉터리는 미리 준비합니다. 실제 RPC URL을 입력하기 전에 Node 진단 옵션을 제거합니다. URL은 해당 실행의 환경변수로만 공급하며, CLI는 `.env`를 읽지 않습니다.

```powershell
Remove-Item Env:NODE_DEBUG, Env:NODE_DEBUG_NATIVE, Env:NODE_OPTIONS -ErrorAction SilentlyContinue
$rpcInput = Read-Host 'Sepolia HTTPS RPC URL' -AsSecureString
try {
    $env:BLOCKCHAIN_RPC_URL = [System.Net.NetworkCredential]::new('', $rpcInput).Password
    pnpm ct:prepare suite --input .\inputs\suite.json --output .\unsigned\suite.json
}
finally {
    $rpcInput.Dispose()
    Remove-Item Env:BLOCKCHAIN_RPC_URL -ErrorAction SilentlyContinue
}
```

작업 이름은 `deploy`, `initialize`, `suite`, `business`, `agent` 중 하나입니다. 각 실행에 `--input <파일>`, `--output <파일>`을 한 번씩 지정합니다. 아래 다섯 예시는 각각의 명령 형식입니다. 실제 배포에서는 한 단계의 결과를 확인한 뒤 다음 행에 해당하는 작업을 실행합니다.

```powershell
pnpm ct:prepare deploy     --input .\inputs\factory.json --output .\unsigned\factory.json
pnpm ct:prepare initialize --input .\inputs\link.json    --output .\unsigned\link.json
pnpm ct:prepare suite      --input .\inputs\suite.json   --output .\unsigned\suite.json
pnpm ct:prepare business   --input .\inputs\issuance.json --output .\unsigned\issuance.json
pnpm ct:prepare agent      --input .\inputs\agent.json   --output .\unsigned\agent.json
```

## 작업별 입력 JSON

모든 예시의 주소와 트랜잭션 해시는 형식 설명을 위한 가상 값입니다. 실제 실행에서 승인된 공개 값으로 바꿉니다.

### deploy

```json
{
  "chainId": "11155111",
  "ownerAddress": "0x0000000000000000000000000000000000000001",
  "operatorAddress": "0x0000000000000000000000000000000000000002",
  "contractName": "TREXFactory",
  "implementationAuthorityAddress": "0x0000000000000000000000000000000000000003",
  "idFactoryAddress": "0x0000000000000000000000000000000000000004"
}
```

`ImplementationAuthority`에는 `implementationAddress`, `IdFactory`에는 `implementationAuthorityAddress`를 지정합니다. 구현체 6개와 `TREXImplementationAuthority`, `Identity`, `ClaimIssuer`는 공통 필드와 `contractName`만 사용합니다. ONCHAINID 관리 키는 `ownerAddress`를 사용합니다.

### initialize

```json
{
  "chainId": "11155111",
  "ownerAddress": "0x0000000000000000000000000000000000000001",
  "operatorAddress": "0x0000000000000000000000000000000000000002",
  "contractName": "IdFactory",
  "contractAddress": "0x0000000000000000000000000000000000000004",
  "functionName": "addTokenFactory",
  "args": ["0x0000000000000000000000000000000000000005"]
}
```

`TREXImplementationAuthority.setTREXFactory`는 동일한 형태로 해당 Authority 주소와 Factory 주소를 지정합니다. `addAndUseTREXVersion`은 `args`에 버전 객체 `{"major":4,"minor":1,"patch":3}`와 주소 객체를 순서대로 넣습니다. 주소 객체의 필드는 `tokenImplementation`, `ctrImplementation`, `irImplementation`, `irsImplementation`, `tirImplementation`, `mcImplementation`입니다.

### suite

```json
{
  "chainId": "11155111",
  "ownerAddress": "0x0000000000000000000000000000000000000001",
  "operatorAddress": "0x0000000000000000000000000000000000000002",
  "factoryAddress": "0x0000000000000000000000000000000000000005",
  "claimIssuerAddress": "0x0000000000000000000000000000000000000006",
  "salt": "watton-001",
  "name": "WattON Biz",
  "symbol": "WATT"
}
```

### business

```json
{
  "chainId": "11155111",
  "ownerAddress": "0x0000000000000000000000000000000000000001",
  "operatorAddress": "0x0000000000000000000000000000000000000002",
  "factoryAddress": "0x0000000000000000000000000000000000000005",
  "tokenAddress": "0x0000000000000000000000000000000000000007",
  "salt": "watton-001",
  "contractName": "InitialIssuance"
}
```

`contractName`은 `InitialIssuance`, `TradeSettlement`, `FinalRedemption` 중 하나입니다.

### agent

```json
{
  "chainId": "11155111",
  "ownerAddress": "0x0000000000000000000000000000000000000001",
  "operatorAddress": "0x0000000000000000000000000000000000000002",
  "factoryAddress": "0x0000000000000000000000000000000000000005",
  "tokenAddress": "0x0000000000000000000000000000000000000007",
  "salt": "watton-001",
  "contractName": "InitialIssuance",
  "contractAddress": "0x0000000000000000000000000000000000000008",
  "deploymentTxHash": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}
```

`agent`는 `InitialIssuance`와 `FinalRedemption`을 지원합니다. 권한이 이미 설정돼 있으면 `already-configured`를 표시하고 출력 파일을 만들지 않습니다.

## 미서명 파일 검토와 nonce 관리

- Owner는 생성한 파일의 체인 ID, 수신 주소 또는 생성 거래 여부, calldata, nonce, 가스 한도와 수수료를 검토합니다. 기존 `ct:sign`을 실행하기 전에 서명 환경의 `BLOCKCHAIN_OWNER_ADDRESS`가 준비 입력의 `ownerAddress`와 같은지 확인합니다. `deploy`와 `business`의 `to`는 `null`이고 서명 시 `--deploy`를 사용합니다. `initialize`, `suite`, `agent`는 `to`에 대상 주소가 있으며 서명 시 이 옵션을 생략합니다.
- Owner 주소별로 **준비 → 검토 → 수동 서명 → 수동 제출 → 확정 확인**을 한 건씩 진행합니다. 새 파일을 만들려면 준비 중과 공개 직전의 `pending`, `latest`, `finalized` nonce가 일치해야 합니다.
- 아직 제출하지 않은 초안과 서명 파일은 RPC에 나타나지 않습니다. 같은 Owner로 새 초안을 준비하기 전에 기존 초안을 폐기하고, 관련 서명 파일도 제출에 재사용되지 않도록 정리합니다. 제출 결과가 불명확하면 기존 해시와 nonce를 먼저 확인합니다.
- CLI는 기존 출력 파일을 보존합니다. 출력 디렉터리는 같은 디렉터리에서 하드 링크를 지원하는 로컬 파일시스템을 사용합니다. 미서명 JSON은 준비 결과이며, 배포 완료 기록에는 실제 확정 영수증이 필요합니다.

## 확정 배포 증빙

`ct:evidence`는 승인된 공개 입력과 실제 제출 해시를 대조합니다. 준비 JSON이나 미확정 해시는 완료 증빙이 되지 않습니다. 아래 명령의 파일은 예시입니다. 실제 배포 및 수동 제출 완료 후 사용합니다.

```powershell
pnpm ct:evidence collect --input .\inputs\collect.json --journal .\evidence\journal.json
pnpm ct:evidence status --journal .\evidence\journal.json
pnpm ct:evidence finalize --input .\inputs\finalize.json --journal .\evidence\journal.json --output .\deployments\sepolia.json
pnpm ct:evidence broker-request --manifest .\deployments\sepolia.json --security-key watton-001 --output .\evidence\broker-registration.json
```

`collect`와 `finalize`는 미서명 준비 절차와 같은 전용 PowerShell에서 Node 진단 옵션을 해제한 다음 실행 셸에만 `BLOCKCHAIN_RPC_URL`을 공급합니다. `status`와 `broker-request`는 로컬 파일만 읽으므로 RPC 설정 없이 실행합니다.

`collect`는 다음 형태의 공개 입력을 받습니다. 아래 주소와 해시는 필드 형식을 보여주는 예시입니다.

```json
{
  "chainId": "11155111",
  "infrastructureId": "sepolia-poc",
  "operationId": "trex-factory-deploy",
  "dependsOn": ["trex-version-activate", "id-factory-deploy"],
  "txHash": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "request": {
    "kind": "deploy",
    "ownerAddress": "0x0000000000000000000000000000000000000001",
    "operatorAddress": "0x0000000000000000000000000000000000000002",
    "contractName": "TREXFactory",
    "implementationAuthorityAddress": "0x0000000000000000000000000000000000000003",
    "idFactoryAddress": "0x0000000000000000000000000000000000000004"
  }
}
```

`request.kind`는 준비 명령의 작업명인 `deploy`, `initialize`, `suite`, `business`, `agent` 중 하나입니다. 해당 준비 JSON의 `chainId`를 최상위에 두고, 나머지 공개 입력을 `request`에 넣습니다. `suite`, `business`, `agent`는 최상위 `securityKey`도 지정합니다. 한 공용 인프라의 15개 작업은 같은 `infrastructureId`를, 한 종목의 6개 작업은 같은 `securityKey`를 사용합니다.

선행 증빙의 ID는 `dependsOn`에 명시합니다. TREX 버전 활성화에는 Authority와 구현체 6개, Factory 생성에는 버전 활성화와 IdFactory, Factory 연결 호출에는 호출 대상과 Factory가 필요합니다. Suite에는 두 Factory 연결 증빙과 ClaimIssuer, 업무 계약에는 Suite, Agent에는 Suite와 해당 업무 계약의 배포 증빙이 필요합니다. ONCHAINID Authority와 IdFactory의 직접 배포도 각각 선행 구현체나 Authority 증빙을 참조합니다. 작업 상태와 누락된 종류는 `status`로 확인합니다.

`finalize` 입력에는 아래 필드를 둡니다. 재사용한 공용 인프라의 배포 소스 커밋이 다르면 `infrastructureSourceCommit`도 지정합니다. 기존 매니페스트에 같은 인프라가 기록돼 있으면 그 커밋이 기본값입니다.

```json
{
  "chainId": "11155111",
  "sourceCommit": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "infrastructureId": "sepolia-poc",
  "securityKey": "watton-001"
}
```

중간 journal의 스키마는 `schemaVersion: 1`, `chainId`, `operations[]`입니다. 각 작업은 식별자·선행 작업, 공개 요청, 확정 해시·nonce·블록·발신자·대상, 생성 주소, 스냅샷과 코드 해시를 저장합니다. 직접 생성에는 실제 initcode 해시와 일치한 artifact 및 BuildInfo 입력·출력 해시를, 호출에는 calldata를 추가합니다.

최종 매니페스트의 스키마는 `schemaVersion: 1`, `chainId`, `infrastructures`, `securities`, `transactions`, `verification`입니다. 공용 기록과 기존 종목을 유지하며, 추가 종목의 확정 스냅샷에서 전체 필수 작업과 발행 전 초기 상태를 다시 확인합니다. 이미 최종화된 같은 종목은 동일 증빙이면 기존 기록을 반환합니다. `sourceCommit`은 운영자가 제공한 식별자입니다. 도구는 형식과 기존 기록과의 충돌을 검사하며, 배포에 쓰인 실제 initcode와 보존된 BuildInfo 해시를 별도로 대조합니다. 커밋과 산출물의 대응 관계를 증명할 빌드 산출물은 별도로 보존합니다.

`broker-request`는 SEC-043의 요청 본문만 내보냅니다. STEP 8에서 `securityId`를 API 경로에, `Idempotency-Key`를 헤더에 지정합니다. 등록 결과는 SEC-052에서 확인합니다.

### 중단 후 복구

- 제출된 거래의 확정 여부가 불명확하면 원래 해시와 nonce부터 확인합니다. 새 거래를 준비하거나 자동으로 다시 보내는 기능은 없습니다.
- 같은 작업과 해시는 다시 수집해도 기록이 늘어나지 않습니다. 해시나 주소가 다르면 중단하므로 기존 journal과 승인 입력을 대조합니다.
- `journal.json.lock` 또는 매니페스트의 `.lock`이 남으면 PID와 시작 시각을 확인합니다. 해당 작업이 살아 있거나 다른 담당자가 실행 중이면 기다립니다. 모든 실행이 종료된 것을 확인한 뒤 기존 완성 JSON을 백업하고 잠금 파일만 제거합니다. 남은 임시 파일은 같은 작업에서 생겼고 사용 중이지 않음을 확인한 뒤 정리하고, `status`로 복구된 기록을 확인합니다.
- 같은 디렉터리의 임시 파일에서 저장을 마친 뒤 원자적으로 공개합니다. 출력·기록은 원자적 교체와 하드 링크를 지원하는 로컬 파일시스템에 둡니다.
