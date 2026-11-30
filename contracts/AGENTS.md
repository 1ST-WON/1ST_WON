# contracts/AGENTS.md (Solidity · Hardhat · Sepolia)

루트 AGENTS.md를 먼저 따른다. 배포된 컨트랙트는 고칠 수 없다.

## 토큰: ERC-3643(T-REX) 공식 라이브러리
- @erc3643org/erc-3643 을 4.1.3으로 고정한다. 라이브러리 코드를 복사·수정하지 않는다.
- 토큰·Identity Registry·Compliance를 직접 구현하지 않는다.
- 새 종목은 공식 TREX Factory로만 만든다. decimals는 0.
- `TREXImplementationAuthority` 최초 구축 시 공식 구현체 등록 및 활성화를 위해 `addAndUseTREXVersion()`을 한 번만 호출할 수 있다.
- 최초 초기화 이후에는 새 버전 등록, 활성 버전 변경, Implementation Authority 교체 및 ONCHAINID 구현체 변경을 포함한 업그레이드를 금지한다.
- 우리 코드에 프록시(UUPS 등)를 만들지 않는다.

## 권한 (ADR-88)
- PoC에서도 Owner와 Operator는 서로 다른 키를 사용한다. 하나의 키에 두 역할을 주지 않는다.
  - Owner: TREX Factory로 종목 생성, 설정 변경, addAgent·removeAgent.
  - Operator: 업무 컨트랙트 호출, Identity Registry 투자자 등록. 투자자 등록을 위해 해당 Identity Registry의 Agent 권한을 별도로 부여한다.
- Operator에게 Token의 Owner 권한을 부여하지 않는다.
- Token의 Agent 권한은 승인된 업무 컨트랙트 주소에만 준다. Owner·Operator 주소에 Token Agent를 주는 코드를 쓰지 않는다.
- 발행·이전·동결·멈춤·소각은 업무 컨트랙트를 거친다. Token을 직접 호출해 우회하는 코드를 쓰지 않는다.
- 최종 소각 시 보유 주소가 동결되었거나 동결 수량이 남아 있으면 전체 소각을 보류한다. 동결 사유를 해소한 뒤 재시도하며, 소각으로 동결을 자동 해제하지 않는다.
- 매매 체결은 투자자 approve를 바탕으로 업무 컨트랙트가 transferFrom을 호출한다. forcedTransfer는 쓰지 않는다.
- 업무 컨트랙트는 호출자 권한, 최초 발행 1회, 확정 발행량, 체결 작업 키 중복, 종목 상태를 검증한다.

## 체인에 쓰는 것 (루트 절대 규칙 2의 구체화)
- 클레임 토픽은 "본인확인 통과" 하나, 클레임 data는 비운다.
- Identity Registry 국가 코드는 0.
- 이벤트·revert 메시지에 사람 정보를 넣지 않는다.
- 컴플라이언스 모듈은 추가하지 않는다. 추가는 ADR이 필요하다.

## 컴파일러
- 모든 Solidity 파일: pragma solidity 0.8.17; (정확한 버전, ^ 금지. 공식 라이브러리와 같은 버전)
- evmVersion은 hardhat.config.ts의 london을 그대로 둔다. 다른 컴파일러 버전을 추가하지 않는다.
- optimizer를 활성화하고 runs는 200으로 고정한다.

## 네트워크 및 배포
- 개발과 테스트에는 Hardhat 로컬 네트워크를 사용한다. 외부 테스트넷은 Ethereum Sepolia(chain ID 11155111)를 사용한다. 메인넷 배포는 금지한다.
- Hardhat 로컬 네트워크 외(Sepolia 포함)에 배포하는 명령을 실행하지 않는다. Sepolia 최초 배포는 Owner 담당자가 직접 한다(ADR-88).
- .secrets/ 의 키스토어를 읽거나 출력하지 않는다. 지정 담당자가 역할(Owner/Operator)을 선택해 `ct:account`를 실행한다.
- broker 자동 서명 연동 전에는 지정 담당자가 요청된 역할을 선택해 `ct:sign`으로 수동 서명한다. 연동 후에는 broker가 Operator 서명을 수행하고, Owner 서명은 지정 담당자가 계속 수동으로 수행한다.
- Owner와 Operator의 개인키는 각각 별도의 암호화된 Ethereum V3 keystore에 보관한다. 개인키·키스토어·비밀번호를 Git에 커밋하지 않는다.
- 서명 전에 요청된 역할의 공개 주소와 서명 계정 주소가 일치하는지 확인한다. nonce는 서명 주소별로 관리한다.
- 서명할 때 직접 생성 거래(--deploy)와 기존 컨트랙트 함수 호출 거래를 구분한다. TREX Factory로 종목을 생성하는 거래는 기존 Factory 함수 호출이다.
- BLOCKCHAIN_RPC_URL에는 API 키가 들어 있다. 코드·로그에 쓰지 않는다.
- deployments/{network}.json은 승인된 배포 절차에서 실제 결과로 생성하며 수기로 수정하지 않는다.
- deployments/sepolia.json 은 배포한 Owner 담당자가 결과(주소·블록·커밋·역할별 공개 주소)로 PR에 올린다. AI가 내용을 지어내지 않는다.
- ABI는 contracts/abi/ 로 추출해 커밋한다. artifacts/ 는 커밋하지 않는다.

## 코드·테스트
- 외부 함수에 영어 NatSpec.
- 필수 테스트: 미등록·도장 없는 주소로 이전 거부, 동결 수량 초과 거부,
  Agent가 아닌 계정의 강제 이전 거부, 팩토리로 만든 종목의 decimals = 0.
- 권한 분리 테스트: Owner와 Operator 주소가 다르고, 승인된 업무 컨트랙트가 Token Agent이며, Operator는 Identity Registry Agent이고 Token Owner·Agent 권한이 없음을 확인한다.
- Operator의 Token Agent 권한 부여 요청 거부, 승인된 업무 컨트랙트를 통한 최초 발행 성공, 거래 정지 상태의 일반 이전 거부를 확인한다.
- 업무 컨트랙트 필수 테스트: Operator의 Owner 전용 함수·Token 직접 발행·소각 거절,
  무권한 계정의 업무 컨트랙트 호출 거절, 최초 발행 2회째 거절, 같은 체결 작업 키 재사용 거절.
- solhint, Slither를 통과해야 한다. 업무 컨트랙트는 우리가 쓴 코드라 PR 승인 2명이 필요하다.
