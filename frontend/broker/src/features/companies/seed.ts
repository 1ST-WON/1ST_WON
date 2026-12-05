import {
  EVIDENCE_DEFINITIONS,
  VERIFY_CHECKS,
  type CompanyRegistration,
  type CompanyStatus,
  type VerifyCheckId,
} from "./types";

interface SeedInput {
  seq: number;
  appliedAt: string;
  status: CompanyStatus;
  name: string;
  ceo: string;
  businessNumber: string;
  industry: string;
  mainBusiness: string;
  foundedOn: string;
  address: string;
  manager: {
    name: string;
    position: string;
    /** 지정하지 않으면 시연용 주소를 만든다 */ email?: string;
  };
  /** 기업 소개(시연용 가상 데이터) */
  intro: {
    summary: string;
    products: string[];
    customers: string;
    strengths: string[];
  };
  /** 제출하지 않은 증빙 id */
  missing?: string[];
  /** 확인이 끝난 검토 항목 */
  verified?: VerifyCheckId[];
  assignee?: string;
  decision?: { at: string; note?: string };
  memo?: string;
}

const REVIEWER = "김우리";
const ALL_VERIFIED = VERIFY_CHECKS.map((check) => check.id);
const BASIC_VERIFIED: VerifyCheckId[] = [
  "biz-number",
  "ceo-name",
  "address",
  "authority",
];

function build(input: SeedInput): CompanyRegistration {
  const verified = new Set(input.verified ?? []);
  const checks = Object.fromEntries(
    VERIFY_CHECKS.map((check) => [check.id, verified.has(check.id)]),
  ) as Record<VerifyCheckId, boolean>;

  const history: CompanyRegistration["history"] = [
    { at: input.appliedAt, actor: input.name, action: "등록 신청 접수" },
  ];
  if (input.assignee) {
    history.push({
      at: new Date(Date.parse(input.appliedAt) + 36 * 60_000).toISOString(),
      actor: input.assignee,
      action: "검토 시작",
    });
  }
  if (input.status === "SUPPLEMENT") {
    history.push({
      at: new Date(Date.parse(input.appliedAt) + 5 * 3_600_000).toISOString(),
      actor: input.assignee ?? REVIEWER,
      action: "보완 요청",
      note: input.memo,
    });
  }
  if (input.decision) {
    history.push({
      at: input.decision.at,
      actor: REVIEWER,
      action: input.status === "APPROVED" ? "승인" : "반려",
      note: input.decision.note,
    });
  }

  return {
    id: `ER-2026-${String(input.seq).padStart(4, "0")}`,
    name: input.name,
    ceo: input.ceo,
    businessNumber: input.businessNumber,
    industry: input.industry,
    foundedOn: input.foundedOn,
    address: input.address,
    appliedAt: input.appliedAt,
    status: input.status,
    assignee: input.assignee,
    manager: {
      name: input.manager.name,
      position: input.manager.position,
      phone: `02-${3000 + ((input.seq * 137) % 6000)}-${1000 + ((input.seq * 311) % 9000)}`,
      email:
        input.manager.email ??
        `manager${input.seq}@${input.businessNumber.replaceAll("-", "")}.example.com`,
    },
    intro: {
      summary: input.intro.summary,
      mainBusiness: input.mainBusiness,
      products: input.intro.products,
      customers: input.intro.customers,
      strengths: input.intro.strengths,
      revenue: `2025년 기준 ${(800 + ((input.seq * 421) % 3600)).toLocaleString("ko-KR")}억원`,
      headcount: `${60 + ((input.seq * 37) % 420)}명`,
    },
    evidences: EVIDENCE_DEFINITIONS.filter(
      (item) => !input.missing?.includes(item.id),
    ).map((item) => ({
      id: item.id,
      name: item.name,
      fileName: `${item.name.replaceAll(" ", "")}_${input.name}.pdf`,
      size: item.size,
      submittedAt: input.appliedAt,
    })),
    checks,
    memo: input.memo ?? "",
    history,
  };
}

export function createSeedCompanies(): CompanyRegistration[] {
  return [
    build({
      seq: 158,
      appliedAt: "2026-12-03T01:30:00.000Z",
      status: "REVIEWING",
      assignee: REVIEWER,
      name: "하늘결엔터테인먼트(주)",
      ceo: "이하늘",
      businessNumber: "117-86-40852",
      industry: "음악·엔터테인먼트",
      mainBusiness: "신인 아티스트 기획·음반 제작, 음원·음반 유통",
      foundedOn: "2022-05-09",
      address: "서울특별시 마포구 양화로 45, 8층",
      manager: {
        name: "이하늘",
        position: "제작사업팀 팀장",
        email: "manager15233@gmail.com",
      },
      intro: {
        summary:
          "하늘결엔터테인먼트(주)는 신인 아티스트를 발굴해 앨범 기획·녹음·제작부터 음원·실물 앨범 유통까지 수행하는 음악 제작사입니다. 이번에 신인 아티스트 '하늘결'의 데뷔 미니앨범(타이틀곡 포함 5곡, 콘셉트 '새벽 푸른빛') 제작 프로젝트로 STO 발행을 신청합니다. 총사업비 1.5억 원 중 1억 원을 투자금으로 조달하고 나머지 5천만 원은 자기자본으로 충당하며, 사업 기간은 2027-01-15~2027-08-31입니다. 앨범 발매 후 음원·음반 판매와 공연·콘텐츠 수익을 사업 성과로 정산하고 투자자 이익 배분율은 40%입니다. 예상 매출 2.4억 원, 예상 비용 1.9억 원은 추정치이며 실제 성과는 달라질 수 있습니다.",
        products: [
          "신인 아티스트 '하늘결' 데뷔 미니앨범(5곡) 제작·유통",
          "음원 유통 및 실물 앨범 판매",
          "공연·콘텐츠 제작",
        ],
        customers: "음원 스트리밍 플랫폼, 음반 유통사, 공연·콘텐츠 제휴사",
        strengths: [
          "자금 사용 계획: 녹음·믹싱·마스터링 3,000만 원, 뮤직비디오·콘셉트 촬영 4,000만 원, 실물 앨범 제작·디자인 2,000만 원, 예비비 1,000만 원",
          "자기자본 5천만 원: 마케팅·홍보 3,500만 원, 유통·플랫폼 수수료 및 기타 1,500만 원",
          "희망 최소 성립 비율 100%",
        ],
      },
    }),
    build({
      seq: 157,
      appliedAt: "2026-11-23T05:12:00.000Z",
      status: "PENDING",
      name: "한빛바이오(주)",
      ceo: "박지훈",
      businessNumber: "214-86-55321",
      industry: "바이오·헬스케어",
      mainBusiness: "진단키트 개발, 바이오 소재 공급",
      foundedOn: "2017-04-11",
      address: "서울특별시 송파구 올림픽로 300",
      manager: {
        name: "박지훈",
        position: "경영지원팀 팀장",
        email: "manager157@gmail.com",
      },
      intro: {
        summary:
          "한빛바이오(주)는 2017년 설립된 체외진단 전문 기업입니다. 채취 후 20분 안에 결과를 확인하는 신속 진단키트와, 키트의 핵심 원료인 항체·효소를 자체 설비에서 직접 개발·생산합니다. 국내 병원 납품과 해외 유통을 함께 운영하며, 신규 생산라인 증설 자금을 STO로 조달하려는 목적으로 등록을 신청했습니다.",
        products: [
          "감염병 신속 진단키트(항원·항체)",
          "진단용 항체·효소 등 바이오 소재",
          "연구기관용 분석 시약",
        ],
        customers: "국내 종합병원·검진센터, 동남아·중동 지역 의료기기 유통사",
        strengths: [
          "체외진단의료기기 허가 6건 보유",
          "핵심 원료 자체 생산으로 원가 경쟁력 확보",
          "GMP 기준 생산라인 운영",
        ],
      },
    }),
    build({
      seq: 156,
      appliedAt: "2026-11-22T05:37:00.000Z",
      status: "REVIEWING",
      assignee: REVIEWER,
      name: "세연에너지(주)",
      ceo: "김세연",
      businessNumber: "120-87-45678",
      industry: "전기, 가스, 증기 및 공기조절 공급업",
      mainBusiness: "재생에너지 발전사업, EPC, 자산운영(OM), 에너지 컨설팅",
      foundedOn: "2018-03-15",
      address: "서울특별시 강남구 테헤란로 432, 15층",
      manager: { name: "최민수", position: "팀장" },
      verified: [...BASIC_VERIFIED],
      memo: "제출서류 모두 확인하였으며, 사업자정보 및 대표자, 주소 일치 확인되었습니다.\n공개 가능 항목(IR/공시) 범위에 대해 내부 유관부서와 추가 확인 후 승인 진행 요청드립니다.",
      intro: {
        summary:
          "세연에너지(주)는 태양광·풍력 발전소의 개발부터 시공(EPC), 준공 후 운영·관리(OM)까지 한 번에 수행하는 신재생에너지 기업입니다. 직접 개발한 발전소의 전력 판매 수익과 외부 발전소 운영 수수료가 주요 수입원이며, 안정적인 장기 계약 매출을 기반으로 추가 발전소 확보 자금을 조달하려 합니다.",
        products: [
          "태양광·풍력 발전사업 개발",
          "발전소 설계·조달·시공(EPC)",
          "발전소 운영·유지보수(OM) 및 에너지 컨설팅",
        ],
        customers:
          "한국전력 및 민간 전력 구매자(PPA), 지방자치단체, 중견 제조기업",
        strengths: [
          "누적 운영 발전 용량 120MW",
          "20년 장기 전력 구매계약(PPA) 비중 70% 이상",
          "자체 OM 인력으로 가동률 98% 유지",
        ],
      },
    }),
    build({
      seq: 155,
      appliedAt: "2026-11-21T07:20:00.000Z",
      status: "SUPPLEMENT",
      assignee: REVIEWER,
      name: "드림테크놀로지(주)",
      ceo: "이서연",
      businessNumber: "312-81-98765",
      industry: "소프트웨어",
      mainBusiness: "기업용 SaaS 개발, 데이터 플랫폼",
      foundedOn: "2021-08-02",
      address: "경기도 성남시 분당구 판교역로 235",
      manager: { name: "이서연", position: "재무팀 과장" },
      missing: ["manager-proof"],
      verified: ["biz-number", "ceo-name"],
      memo: "담당자 재직증명서가 제출되지 않았습니다. 제출 후 재검토합니다.",
      intro: {
        summary:
          "드림테크놀로지(주)는 중견·중소기업의 업무를 자동화하는 구독형(SaaS) 소프트웨어를 만드는 기업입니다. 전자결재·인사·재무 모듈을 한 플랫폼으로 묶어 월 구독료로 제공하고, 고객사의 업무 데이터를 분석하는 리포트 서비스를 부가 상품으로 판매합니다. 구독 고객 확대를 위한 영업·개발 인력 투자금을 조달하려 합니다.",
        products: [
          "업무 자동화 SaaS(전자결재·인사·재무)",
          "데이터 분석 리포트 서비스",
          "API 연동·맞춤 개발",
        ],
        customers: "직원 100~1,000명 규모의 중견·중소기업 230여 곳",
        strengths: [
          "구독 갱신율 92%",
          "월 반복 매출(MRR) 꾸준한 성장",
          "주요 ERP와의 기본 연동 지원",
        ],
      },
    }),
    build({
      seq: 154,
      appliedAt: "2026-11-20T02:50:00.000Z",
      status: "REVIEWING",
      assignee: REVIEWER,
      name: "신한바이오로직스(주)",
      ceo: "김태민",
      businessNumber: "220-88-33441",
      industry: "바이오·헬스케어",
      mainBusiness: "바이오의약품 위탁생산",
      foundedOn: "2016-09-05",
      address: "인천광역시 연수구 송도과학로 32",
      manager: { name: "김태민", position: "사업기획팀 차장" },
      verified: ["biz-number", "ceo-name"],
      intro: {
        summary:
          "신한바이오로직스(주)는 바이오의약품을 대신 생산해 주는 위탁생산(CMO) 기업입니다. 항체의약품 세포주 개발부터 임상시료 생산, 상업 생산까지 의뢰사의 단계에 맞춰 수행하며, 의뢰사와 맺은 장기 공급계약에서 안정적인 매출이 발생합니다. 생산 규모를 늘리는 배양 설비 투자에 쓸 자금을 조달하려 합니다.",
        products: [
          "항체의약품 위탁생산(CMO)",
          "세포주 개발·공정 개발(CDO)",
          "임상시료 생산 및 품질 분석",
        ],
        customers: "국내외 바이오 신약 개발사 18곳, 글로벌 제약사 2곳",
        strengths: [
          "10,000L급 배양 설비 보유",
          "의뢰사 평균 계약기간 5년",
          "해외 규제기관 실사 통과 이력",
        ],
      },
    }),
    build({
      seq: 153,
      appliedAt: "2026-11-19T04:05:00.000Z",
      status: "PENDING",
      name: "그린인프라(주)",
      ceo: "정유진",
      businessNumber: "107-86-77890",
      industry: "건설·인프라",
      mainBusiness: "친환경 인프라 시공, 시설 운영",
      foundedOn: "2015-02-20",
      address: "서울특별시 영등포구 국제금융로 10",
      manager: { name: "정유진", position: "경영지원팀 과장" },
      intro: {
        summary:
          "그린인프라(주)는 하수·폐기물 처리시설과 도시 녹지 인프라를 시공하고, 준공 후 시설을 위탁 운영하는 친환경 인프라 기업입니다. 공공기관 발주 공사와 운영 위탁 계약에서 매출이 발생하며, 신규 위탁 운영 시설 확보에 필요한 초기 투자금을 조달하려 합니다.",
        products: [
          "하수·폐기물 처리시설 시공",
          "도시 녹지·빗물 관리 인프라 구축",
          "시설 위탁 운영·관리",
        ],
        customers: "지방자치단체, 한국환경공단 등 공공기관, 민간 개발사업자",
        strengths: [
          "공공 발주 시공 실적 60건 이상",
          "위탁 운영 시설 계약 갱신율 90%",
          "환경 분야 전문 기술인력 보유",
        ],
      },
    }),
    build({
      seq: 152,
      appliedAt: "2026-11-18T06:30:00.000Z",
      status: "REJECTED",
      assignee: REVIEWER,
      name: "에이치케이솔루션(주)",
      ceo: "오상민",
      businessNumber: "135-81-24680",
      industry: "정보서비스",
      mainBusiness: "데이터 중개, 분석 컨설팅",
      foundedOn: "2019-10-21",
      address: "서울특별시 마포구 월드컵북로 396",
      manager: { name: "오상민", position: "대리" },
      missing: ["manager-proof", "corp-registry"],
      verified: ["biz-number"],
      decision: {
        at: "2026-11-19T06:30:00.000Z",
        note: "법인등기부등본과 담당자 재직증명서가 제출되지 않아 소속·제출 권한을 확인할 수 없습니다.",
      },
      intro: {
        summary:
          "에이치케이솔루션(주)는 기업이 보유한 데이터를 필요한 수요처와 연결하는 데이터 중개 기업이자, 데이터 분석 컨설팅을 제공하는 정보서비스 기업입니다. 중개 수수료와 분석 프로젝트 용역비가 주요 수입이며, 데이터 거래 플랫폼 고도화 자금을 조달하려 합니다.",
        products: [
          "데이터 거래 중개 플랫폼",
          "마케팅·고객 분석 컨설팅",
          "맞춤형 데이터셋 구축",
        ],
        customers: "유통·금융·제조 분야 기업 40여 곳",
        strengths: [
          "비식별 처리 기술 자체 보유",
          "업종별 분석 템플릿 축적",
          "데이터 제공 기업 150곳 이상 확보",
        ],
      },
    }),
    build({
      seq: 151,
      appliedAt: "2026-11-17T01:40:00.000Z",
      status: "APPROVED",
      assignee: REVIEWER,
      name: "비전모빌리티(주)",
      ceo: "한지성",
      businessNumber: "261-88-11223",
      industry: "모빌리티",
      mainBusiness: "전기차 충전 인프라, 차량 공유",
      foundedOn: "2020-03-09",
      address: "부산광역시 해운대구 센텀중앙로 79",
      manager: { name: "한지성", position: "팀장" },
      verified: ALL_VERIFIED,
      decision: { at: "2026-11-18T03:10:00.000Z" },
      intro: {
        summary:
          "비전모빌리티(주)는 전기차 충전소를 설치·운영하고 전기차 공유 서비스를 제공하는 모빌리티 기업입니다. 충전 요금 수익과 차량 공유 이용료가 주요 수입이며, 아파트 단지·상업시설과의 장기 설치 계약을 기반으로 충전기 보급을 늘려가고 있습니다.",
        products: [
          "전기차 충전소 설치·운영",
          "전기차 공유(카셰어링) 서비스",
          "충전 관제 플랫폼 구독",
        ],
        customers:
          "공동주택 단지, 상업시설·주차장 운영사, 개인 이용자 3만여 명",
        strengths: [
          "충전기 1,800기 운영",
          "부산·경남권 충전 점유율 상위",
          "자체 충전 관제 소프트웨어",
        ],
      },
    }),
    build({
      seq: 150,
      appliedAt: "2026-11-16T03:15:00.000Z",
      status: "APPROVED",
      assignee: REVIEWER,
      name: "한결첨단소재(주)",
      ceo: "윤재혁",
      businessNumber: "609-81-44120",
      industry: "첨단 소재",
      mainBusiness: "방열소재 개발·양산",
      foundedOn: "2016-09-05",
      address: "울산광역시 남구 산업로 120",
      manager: { name: "구본혁", position: "부장" },
      verified: ALL_VERIFIED,
      decision: { at: "2026-11-17T02:00:00.000Z" },
      intro: {
        summary:
          "한결첨단소재(주)는 전자기기와 전기차 배터리에서 발생하는 열을 낮추는 방열소재를 개발·양산하는 기업입니다. 방열 시트와 방열 접착제를 전자부품·배터리 제조사에 공급하며, 양산 설비 확대로 늘어나는 주문에 대응하기 위한 자금을 조달하려 합니다.",
        products: [
          "고방열 시트·필름",
          "방열 접착제·그리스",
          "배터리 모듈용 방열 패드",
        ],
        customers: "국내 배터리·전자부품 제조사, 완성차 1차 협력사",
        strengths: [
          "방열 관련 특허 14건 보유",
          "울산 자체 양산공장 운영",
          "주요 고객사 품질 인증 완료",
        ],
      },
    }),
    build({
      seq: 149,
      appliedAt: "2026-11-13T05:45:00.000Z",
      status: "APPROVED",
      assignee: REVIEWER,
      name: "모아픽쳐스(주)",
      ceo: "오세린",
      businessNumber: "105-87-20991",
      industry: "콘텐츠·미디어",
      mainBusiness: "애니메이션 제작, IP 라이선싱",
      foundedOn: "2019-06-17",
      address: "서울특별시 성동구 왕십리로 115",
      manager: { name: "하윤서", position: "팀장" },
      verified: ALL_VERIFIED,
      decision: { at: "2026-11-14T02:00:00.000Z" },
      intro: {
        summary:
          "모아픽쳐스(주)는 TV·OTT용 애니메이션을 기획·제작하고, 캐릭터 지식재산권(IP)을 상품·게임 업체에 사용허락해 수익을 내는 콘텐츠 기업입니다. 작품 방영·배급 수익과 캐릭터 라이선스 수익이 함께 발생하며, 후속 시리즈 제작비를 조달하려 합니다.",
        products: [
          "TV·OTT 애니메이션 시리즈 제작",
          "캐릭터 IP 라이선싱",
          "굿즈·MD 기획",
        ],
        customers: "국내외 OTT·방송사, 완구·문구 제조사, 모바일 게임사",
        strengths: [
          "대표작 누적 조회수 5억 회",
          "자체 제작 스튜디오 보유",
          "해외 배급 계약 12개국",
        ],
      },
    }),
    build({
      seq: 148,
      appliedAt: "2026-11-12T07:00:00.000Z",
      status: "PENDING",
      name: "수소로에너지(주)",
      ceo: "강도윤",
      businessNumber: "502-86-31007",
      industry: "신재생 에너지",
      mainBusiness: "연료전지 개발, 수소 설비 공급",
      foundedOn: "2018-11-28",
      address: "대구광역시 달서구 성서공단로 11",
      manager: { name: "엄도현", position: "차장" },
      intro: {
        summary:
          "수소로에너지(주)는 수소를 이용해 전기를 만드는 연료전지 스택과, 건물·산업단지용 수소 설비를 개발해 공급하는 기업입니다. 설비 판매 수익과 설치 후 유지보수 계약이 주요 수입이며, 양산 라인 구축과 실증 프로젝트 확대에 필요한 자금을 조달하려 합니다.",
        products: [
          "고분자전해질 연료전지 스택",
          "건물용 수소 연료전지 발전 설비",
          "수소 설비 유지보수 서비스",
        ],
        customers: "에너지 공기업, 산업단지 입주기업, 지방자치단체 실증사업",
        strengths: [
          "연료전지 핵심 특허 9건",
          "정부 수소 실증사업 3건 수행",
          "스택 내구성 4만 시간 시험 통과",
        ],
      },
    }),
    build({
      seq: 147,
      appliedAt: "2026-11-11T08:20:00.000Z",
      status: "REVIEWING",
      assignee: REVIEWER,
      name: "누리로보틱스(주)",
      ceo: "문현우",
      businessNumber: "220-88-90213",
      industry: "로봇",
      mainBusiness: "협동로봇 제조, 자동화 솔루션",
      foundedOn: "2020-03-09",
      address: "경기도 안산시 단원구 산업로 55",
      manager: { name: "문현우", position: "경영지원팀장" },
      verified: ["biz-number"],
      intro: {
        summary:
          "누리로보틱스(주)는 사람과 같은 공간에서 안전하게 일하는 협동로봇을 제조하고, 이를 활용한 공장 자동화 솔루션을 공급하는 기업입니다. 로봇 본체 판매와 도입 컨설팅·유지보수 계약에서 매출이 발생하며, 중소 제조 현장 보급 확대를 위한 생산·영업 자금을 조달하려 합니다.",
        products: [
          "협동로봇(가반중량 5~20kg)",
          "조립·적재 자동화 솔루션",
          "로봇 도입 컨설팅·유지보수",
        ],
        customers: "자동차 부품·전자·식품 제조 중소·중견기업 90여 곳",
        strengths: [
          "자체 설계 감속기·제어기 적용",
          "충돌 감지 안전 인증 획득",
          "도입 후 평균 생산성 25% 향상 사례",
        ],
      },
    }),
    build({
      seq: 146,
      appliedAt: "2026-11-10T02:25:00.000Z",
      status: "PENDING",
      name: "팜온(주)",
      ceo: "류태민",
      businessNumber: "416-86-12409",
      industry: "스마트팜",
      mainBusiness: "스마트팜 설비, 작물 재배 운영",
      foundedOn: "2019-10-21",
      address: "전라북도 전주시 덕진구 기린대로 451",
      manager: { name: "마예린", position: "과장" },
      intro: {
        summary:
          "팜온(주)는 온도·습도·양분을 자동으로 조절하는 스마트팜 설비를 공급하고, 직접 운영하는 수직농장에서 잎채소를 재배해 판매하는 기업입니다. 설비 판매 수익과 농산물 판매 수익을 함께 올리며, 신규 수직농장 증설 자금을 조달하려 합니다.",
        products: [
          "스마트팜 재배 제어 설비",
          "수직농장 잎채소·허브류",
          "재배 환경 관제 소프트웨어",
        ],
        customers:
          "대형 유통업체, 외식 프랜차이즈, 설비를 도입하는 농가·농업법인",
        strengths: [
          "일정한 품질의 연중 생산",
          "병해충 약품 없는 재배 공정",
          "생산 데이터 기반 자동 제어 기술",
        ],
      },
    }),
  ];
}
