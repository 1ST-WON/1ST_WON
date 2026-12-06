import { PATENT_COMMERCIALIZATION_CATEGORY } from "./stage";
import { formatWon } from "@/shared/lib/money";
import { CHECKLIST_DEFINITIONS, IP_APPROVAL_ITEM_ID } from "./checklist";
import type {
  Application,
  ApplicationDocument,
  ApplicationStatus,
  ChecklistItem,
  DocumentStatus,
  IpValuation,
  IpValuationStatus,
} from "./types";

interface SeedInput {
  seq: number;
  submittedAt: string;
  status: ApplicationStatus;
  assignee: string;
  company: Application["company"];
  title: string;
  category: "특허/IP 사업화" | "신제품 양산" | "콘텐츠 제작";
  summary: string;
  targetAmountWon: string;
  /** 지정하지 않으면 희망 조달금액의 4배로 둔다 */
  projectCostWon?: string;
  unitPriceWon: string;
  documentStatuses: DocumentStatus[];
  checklistDone: number;
  ipValuation: IpValuationStatus;
  ipAmountWon?: string;
  extraHistory?: Application["history"];
}

const CORE_DOCUMENT_BY_CATEGORY: Record<SeedInput["category"], string> = {
  [PATENT_COMMERCIALIZATION_CATEGORY]: "특허 등록원부",
  "신제품 양산": "제품 설계·양산 계획서",
  "콘텐츠 제작": "콘텐츠 제작 기획서",
};

function projectCostOf(input: SeedInput): string {
  return (
    input.projectCostWon ??
    (BigInt(input.targetAmountWon) * BigInt(4)).toString()
  );
}

function buildDocuments(input: SeedInput): ApplicationDocument[] {
  const { company, submittedAt, targetAmountWon, category, title } = input;
  const definitions: Array<
    Omit<ApplicationDocument, "status" | "submittedAt">
  > = [
    {
      id: "business-plan",
      name: "사업계획서",
      ocr: [
        { label: "사업명", value: title },
        {
          label: "총사업비",
          value: formatWon(projectCostOf(input)),
        },
        { label: "희망 조달금액", value: formatWon(targetAmountWon) },
        { label: "사업 기간", value: "18개월" },
      ],
    },
    {
      id: "core",
      name: CORE_DOCUMENT_BY_CATEGORY[category],
      ocr:
        category === "특허/IP 사업화"
          ? [
              { label: "특허번호", value: `10-${2400000 + input.seq * 731}` },
              { label: "발명의 명칭", value: title.replace(/ 사업화$/, "") },
              { label: "권리자", value: company.name },
            ]
          : [
              { label: "문서 제목", value: title },
              { label: "작성 기관", value: company.name },
              { label: "작성일", value: "2026-10-30" },
            ],
    },
    {
      id: "financials",
      name: "최근 3개년 재무제표",
      ocr: [
        { label: "회사명", value: company.name },
        { label: "사업자등록번호", value: company.businessNumber },
        { label: "결산 연도", value: "2023 ~ 2025" },
      ],
    },
    {
      id: "registry",
      name: "법인 등기사항증명서",
      ocr: [
        { label: "상호", value: company.name },
        { label: "대표이사", value: company.ceo },
        { label: "설립일", value: company.foundedOn },
      ],
    },
  ];

  return definitions.map((definition, index) => ({
    ...definition,
    submittedAt,
    status: input.documentStatuses[index] ?? "UNCHECKED",
  }));
}

const SEED_OPINIONS: Record<string, string> = {
  "asset-ownership":
    "등록원부상 권리자가 신청 기업과 일치하고 존속기간이 충분합니다.",
  "asset-encumbrance": "등기·심판 이력 조회 결과 권리 제한 사유가 없습니다.",
  "cashflow-source": "제품 판매 매출을 배분 재원으로 하는 구조가 명확합니다.",
  "cashflow-projection":
    "최근 3개년 매출 추이 대비 추정치가 합리적인 범위입니다.",
  "joint-structure":
    "기업이 사업을 수행하고 투자자에게 손익이 귀속되는 구조입니다.",
  "joint-distribution":
    "기업·투자자 몫 배분 비율과 정산 주기가 계약서에 명시되어 있습니다.",
  "ip-valuation-fit": "희망 조달금액이 평가금액 대비 과도하지 않은 수준입니다.",
};

function hoursAfter(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() + hours * 3_600_000)
    .toISOString()
    .replace(".000Z", "Z");
}

function buildChecklist(input: SeedInput): ChecklistItem[] {
  return CHECKLIST_DEFINITIONS.map((definition, index) => {
    const item: ChecklistItem = { ...definition, result: null, opinion: "" };
    if (index >= input.checklistDone) return item;

    const updated = {
      updatedBy: input.assignee,
      updatedAt: hoursAfter(input.submittedAt, 24 + index),
    };
    if (definition.id === IP_APPROVAL_ITEM_ID) {
      const approved = input.ipValuation === "APPROVED";
      return {
        ...item,
        ...updated,
        result: approved ? "MET" : "NOT_MET",
        opinion: approved
          ? "심사 책임자 승인을 확인했습니다."
          : "평가 결과가 아직 승인되지 않았습니다.",
      };
    }
    return {
      ...item,
      ...updated,
      result: "MET",
      opinion: SEED_OPINIONS[definition.id] ?? "",
    };
  });
}

function buildIpValuation(input: SeedInput): IpValuation {
  if (input.ipValuation === "NOT_REGISTERED")
    return { status: "NOT_REGISTERED" };

  const registeredAt = hoursAfter(input.submittedAt, 30);
  const requestedAt = hoursAfter(input.submittedAt, 26);
  return {
    status: input.ipValuation,
    round: 1,
    process: [
      { at: requestedAt, step: "REQUESTED" as const },
      { at: requestedAt, step: "PROCESSING" as const },
      { at: registeredAt, step: "COMPLETED" as const, note: "결과 수신" },
    ],
    evaluator: "한국IP평가원",
    evaluatedOn: "2026-10-28",
    amountWon: input.ipAmountWon,
    method: "INCOME",
    memo: "기술 기여도와 잔존 경제적 수명을 반영한 수익접근법 평가",
    evidence: {
      name: `IP가치평가서_${input.company.name}.pdf`,
      sizeBytes: String(1_850_000 + input.seq * 12_345),
      uploadedAt: registeredAt,
    },
    requestedBy: input.assignee,
    requestedAt: hoursAfter(input.submittedAt, 26),
    registeredBy: "한국IP평가원",
    registeredAt,
    ...(input.ipValuation === "APPROVED"
      ? { reviewedBy: "김우리", reviewedAt: hoursAfter(input.submittedAt, 48) }
      : {}),
  };
}

function toApplication(input: SeedInput): Application {
  const history: Application["history"] = [
    { at: input.submittedAt, actor: input.company.name, action: "신청 접수" },
    ...(input.extraHistory ?? []),
  ];

  const documents = buildDocuments(input);

  return {
    id: `APP-2611-${String(input.seq).padStart(4, "0")}`,
    submittedAt: input.submittedAt,
    status: input.status,
    assignee: input.assignee,
    company: input.company,
    project: {
      title: input.title,
      category: input.category,
      summary: input.summary,
    },
    approvedAmountWon:
      input.status === "APPROVED" ? input.targetAmountWon : undefined,
    approvalReason:
      input.status === "APPROVED"
        ? "서류·요건 검토와 IP 가치평가 결과를 확인해 승인"
        : undefined,
    approvedValuationRound: input.status === "APPROVED" ? 1 : undefined,
    submissionVersion: 1,
    submissions: [
      {
        version: 1,
        submittedAt: input.submittedAt,
        kind: "최초 제출" as const,
        documents: documents.map((doc) => ({
          id: doc.id,
          name: doc.name,
          submittedAt: doc.submittedAt,
          status: doc.status,
        })),
      },
    ],
    offer: {
      // 시연 기준: 총사업비는 희망 조달금액의 4배(1억 원 조달 → 총사업비 4억 원)로 둔다.
      projectCostWon: projectCostOf(input),
      targetAmountWon: input.targetAmountWon,
      unitPriceWon: input.unitPriceWon,
      // 12/2 시연 정책: 최소 성립 비율은 100%로 고정한다.
      minSuccessRatePercent: "100",
    },
    checklist: buildChecklist(input),
    ipValuation: buildIpValuation(input),
    documents,
    history,
  };
}

const ALL_CONFIRMED: DocumentStatus[] = [
  "CONFIRMED",
  "CONFIRMED",
  "CONFIRMED",
  "CONFIRMED",
];

const seeds: SeedInput[] = [
  {
    seq: 1,
    submittedAt: "2026-11-02T01:20:00Z",
    status: "APPROVED",
    assignee: "박심사",
    company: {
      name: "하늘진바이오",
      ceo: "이서준",
      businessNumber: "214-81-10234",
      industry: "바이오·헬스케어",
      foundedOn: "2017-04-11",
    },
    title: "체외진단 키트 특허 사업화",
    category: "특허/IP 사업화",
    summary:
      "등록 특허 기반 신속 진단 키트의 국내 인허가 및 초기 양산 자금 조달",
    targetAmountWon: "100000000",
    unitPriceWon: "10000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "3400000000",
    extraHistory: [
      { at: "2026-11-05T02:10:00Z", actor: "박심사", action: "서류 검토 완료" },
      { at: "2026-11-06T05:30:00Z", actor: "박심사", action: "결재 요청" },
      { at: "2026-11-07T01:05:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 2,
    submittedAt: "2026-11-03T04:40:00Z",
    status: "REJECTED",
    assignee: "최검토",
    company: {
      name: "에이비전테크",
      ceo: "정민호",
      businessNumber: "120-86-55120",
      industry: "소프트웨어",
      foundedOn: "2021-08-02",
    },
    title: "산업용 AI 비전 검사 장비 양산",
    category: "신제품 양산",
    summary: "제조 라인용 AI 비전 검사 장비 1차 양산 및 판로 확보",
    targetAmountWon: "800000000",
    unitPriceWon: "10000",
    documentStatuses: ["CONFIRMED", "CONFIRMED", "NEEDS_FIX", "CONFIRMED"],
    checklistDone: 5,
    ipValuation: "NOT_REGISTERED",
    extraHistory: [
      {
        at: "2026-11-09T06:00:00Z",
        actor: "김우리",
        action: "반려",
        note: "최근 2개년 자본잠식으로 발행 요건 미충족",
      },
    ],
  },
  {
    seq: 3,
    submittedAt: "2026-11-06T00:15:00Z",
    status: "APPROVED",
    assignee: "최검토",
    company: {
      name: "그린테이블푸드",
      ceo: "한지은",
      businessNumber: "301-81-77341",
      industry: "식품 제조",
      foundedOn: "2015-02-20",
    },
    title: "비건 간편식 신제품 양산",
    category: "신제품 양산",
    summary: "식물성 단백질 간편식 생산 라인 증설 및 대형 유통 입점",
    targetAmountWon: "600000000",
    unitPriceWon: "10000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "900000000",
    extraHistory: [
      { at: "2026-11-10T02:00:00Z", actor: "최검토", action: "결재 요청" },
      { at: "2026-11-11T07:45:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 4,
    submittedAt: "2026-11-10T05:05:00Z",
    status: "SUPPLEMENT",
    assignee: "박심사",
    company: {
      name: "모아픽쳐스",
      ceo: "오세린",
      businessNumber: "105-87-20991",
      industry: "콘텐츠·미디어",
      foundedOn: "2019-06-17",
    },
    title: "웹툰 원작 애니메이션 제작",
    category: "콘텐츠 제작",
    summary: "누적 조회 1억 회 웹툰 IP 기반 12부작 애니메이션 제작비 조달",
    targetAmountWon: "1500000000",
    unitPriceWon: "50000",
    documentStatuses: ["CONFIRMED", "NEEDS_FIX", "CONFIRMED", "CONFIRMED"],
    checklistDone: 6,
    ipValuation: "IN_REVIEW",
    ipAmountWon: "2100000000",
    extraHistory: [
      {
        at: "2026-11-13T03:20:00Z",
        actor: "박심사",
        action: "보완 요청",
        note: "제작 기획서의 회차별 예산 내역이 누락되었습니다.",
      },
    ],
  },
  {
    seq: 5,
    submittedAt: "2026-11-12T02:30:00Z",
    status: "RECEIVED",
    assignee: "박심사",
    company: {
      name: "한결첨단소재",
      ceo: "윤재혁",
      businessNumber: "609-81-44120",
      industry: "첨단 소재",
      foundedOn: "2016-09-05",
    },
    title: "고방열 복합소재 특허 사업화",
    category: "특허/IP 사업화",
    summary: "전기차 배터리용 고방열 복합소재 특허 기술의 양산 설비 구축",
    targetAmountWon: "2000000000",
    unitPriceWon: "100000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "5800000000",
    extraHistory: [
      { at: "2026-11-18T01:40:00Z", actor: "박심사", action: "서류 검토 완료" },
      { at: "2026-11-23T00:50:00Z", actor: "박심사", action: "결재 요청" },
    ],
  },
  {
    seq: 6,
    submittedAt: "2026-11-14T06:10:00Z",
    status: "RECEIVED",
    assignee: "최검토",
    company: {
      name: "수소로에너지",
      ceo: "강도윤",
      businessNumber: "502-86-31007",
      industry: "신재생 에너지",
      foundedOn: "2018-11-28",
    },
    title: "소형 수소연료전지 신제품 양산",
    category: "신제품 양산",
    summary: "드론·물류 로봇용 소형 수소연료전지 양산 및 인증",
    targetAmountWon: "1000000000",
    unitPriceWon: "50000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "IN_REVIEW",
    ipAmountWon: "1700000000",
    extraHistory: [
      { at: "2026-11-21T08:15:00Z", actor: "최검토", action: "결재 요청" },
    ],
  },
  {
    seq: 7,
    submittedAt: "2026-11-16T01:00:00Z",
    status: "RECEIVED",
    assignee: "박심사",
    company: {
      name: "누리로보틱스",
      ceo: "문현우",
      businessNumber: "220-88-90213",
      industry: "로봇",
      foundedOn: "2020-03-09",
    },
    title: "협동로봇 감속기 특허 사업화",
    category: "특허/IP 사업화",
    summary: "고정밀 감속기 특허의 협동로봇 적용 및 OEM 공급",
    targetAmountWon: "1800000000",
    unitPriceWon: "100000",
    documentStatuses: ["CONFIRMED", "CONFIRMED", "UNCHECKED", "UNCHECKED"],
    checklistDone: 7,
    ipValuation: "APPROVED",
    ipAmountWon: "4200000000",
  },
  {
    seq: 8,
    submittedAt: "2026-11-17T04:25:00Z",
    status: "RECEIVED",
    assignee: "미지정",
    company: {
      name: "픽셀하우스",
      ceo: "서지아",
      businessNumber: "211-87-61530",
      industry: "게임·콘텐츠",
      foundedOn: "2018-01-15",
    },
    title: "인디 게임 IP 확장 콘텐츠 제작",
    category: "콘텐츠 제작",
    summary: "스팀 흥행 인디 게임 IP의 후속작 및 굿즈 제작",
    targetAmountWon: "500000000",
    unitPriceWon: "10000",
    documentStatuses: ["UNCHECKED", "UNCHECKED", "UNCHECKED", "UNCHECKED"],
    checklistDone: 0,
    ipValuation: "NOT_REGISTERED",
  },
  {
    seq: 9,
    submittedAt: "2026-11-18T07:50:00Z",
    status: "RECEIVED",
    assignee: "박심사",
    company: {
      name: "소노케어메디칼",
      ceo: "조은비",
      businessNumber: "134-81-08876",
      industry: "의료기기",
      foundedOn: "2014-07-01",
    },
    title: "휴대용 초음파 진단기 양산",
    category: "신제품 양산",
    summary: "1차 의료기관용 휴대용 초음파 진단기 대량 생산 체계 구축",
    targetAmountWon: "2500000000",
    unitPriceWon: "100000",
    documentStatuses: ["CONFIRMED", "UNCHECKED", "CONFIRMED", "UNCHECKED"],
    checklistDone: 5,
    ipValuation: "IN_REVIEW",
    ipAmountWon: "3100000000",
  },
  {
    seq: 10,
    submittedAt: "2026-11-19T02:05:00Z",
    status: "RECEIVED",
    assignee: "미지정",
    company: {
      name: "팜온",
      ceo: "류태민",
      businessNumber: "416-86-12409",
      industry: "스마트팜",
      foundedOn: "2019-10-21",
    },
    title: "수직농장 재배 제어 특허 사업화",
    category: "특허/IP 사업화",
    summary: "수직농장 자동 재배 제어 특허의 상용 설비 보급",
    targetAmountWon: "700000000",
    unitPriceWon: "10000",
    documentStatuses: ["UNCHECKED", "UNCHECKED", "UNCHECKED", "UNCHECKED"],
    checklistDone: 0,
    ipValuation: "NOT_REGISTERED",
  },
  {
    seq: 11,
    submittedAt: "2026-11-20T05:40:00Z",
    status: "SUPPLEMENT",
    assignee: "최검토",
    company: {
      name: "온스테이지뮤직",
      ceo: "백하린",
      businessNumber: "114-87-33902",
      industry: "음악·공연",
      foundedOn: "2016-05-30",
    },
    title: "K-팝 공연 실황 콘텐츠 제작",
    category: "콘텐츠 제작",
    summary: "해외 투어 실황 다큐멘터리 및 OTT 공급용 콘텐츠 제작",
    targetAmountWon: "900000000",
    unitPriceWon: "10000",
    documentStatuses: ["NEEDS_FIX", "CONFIRMED", "CONFIRMED", "CONFIRMED"],
    checklistDone: 6,
    ipValuation: "NOT_REGISTERED",
    extraHistory: [
      {
        at: "2026-11-21T02:30:00Z",
        actor: "최검토",
        action: "보완 요청",
        note: "사업계획서의 수익배분 산정 근거를 보완해 주세요.",
      },
    ],
  },
  {
    seq: 12,
    submittedAt: "2026-11-21T00:55:00Z",
    status: "RECEIVED",
    assignee: "박심사",
    company: {
      name: "스왑모빌리티",
      ceo: "신우진",
      businessNumber: "617-81-50073",
      industry: "모빌리티",
      foundedOn: "2021-02-08",
    },
    title: "전동 킥보드 배터리 교환 스테이션 양산",
    category: "신제품 양산",
    summary: "공유 모빌리티용 배터리 교환 스테이션 1,000기 생산",
    targetAmountWon: "1300000000",
    unitPriceWon: "50000",
    documentStatuses: ["CONFIRMED", "CONFIRMED", "CONFIRMED", "UNCHECKED"],
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "1600000000",
  },
  {
    seq: 13,
    submittedAt: "2026-11-22T23:30:00Z",
    status: "RECEIVED",
    assignee: "최검토",
    company: {
      name: "뉴로칩랩스",
      ceo: "임채원",
      businessNumber: "107-88-71254",
      industry: "반도체 설계",
      foundedOn: "2022-06-13",
    },
    title: "저전력 AI 칩 설계 특허 사업화",
    category: "특허/IP 사업화",
    summary: "엣지 디바이스용 저전력 AI 칩 설계 특허의 시제품 생산",
    targetAmountWon: "3000000000",
    unitPriceWon: "100000",
    documentStatuses: ["UNCHECKED", "UNCHECKED", "UNCHECKED", "UNCHECKED"],
    checklistDone: 3,
    ipValuation: "NOT_REGISTERED",
    ipAmountWon: "6500000000",
  },
  {
    seq: 14,
    submittedAt: "2026-11-04T02:10:00Z",
    status: "APPROVED",
    assignee: "박심사",
    company: {
      name: "비전모빌리티",
      ceo: "한지성",
      businessNumber: "261-88-11223",
      industry: "모빌리티",
      foundedOn: "2020-03-09",
    },
    title: "전기차 충전 관제 플랫폼 구축",
    category: "신제품 양산",
    summary: "충전소 통합 관제 소프트웨어와 단말기 1차 양산 및 공급",
    targetAmountWon: "3000000000",
    unitPriceWon: "100000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "7200000000",
    extraHistory: [
      { at: "2026-11-09T00:30:00Z", actor: "박심사", action: "결재 요청" },
      { at: "2026-11-09T05:00:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 15,
    submittedAt: "2026-11-05T04:30:00Z",
    status: "APPROVED",
    assignee: "최검토",
    company: {
      name: "모아픽쳐스",
      ceo: "오세린",
      businessNumber: "105-87-20991",
      industry: "콘텐츠·미디어",
      foundedOn: "2019-06-17",
    },
    title: "애니메이션 시즌2 제작",
    category: "콘텐츠 제작",
    summary: "방영 중인 애니메이션 시리즈의 시즌2 제작 및 해외 배급",
    targetAmountWon: "2000000000",
    unitPriceWon: "50000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "5600000000",
    extraHistory: [
      { at: "2026-11-10T00:30:00Z", actor: "최검토", action: "결재 요청" },
      { at: "2026-11-10T02:30:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 16,
    submittedAt: "2026-11-06T06:20:00Z",
    status: "APPROVED",
    assignee: "박심사",
    company: {
      name: "수소로에너지",
      ceo: "강도윤",
      businessNumber: "502-86-31007",
      industry: "신재생 에너지",
      foundedOn: "2018-11-28",
    },
    title: "연료전지 스택 양산 라인 증설",
    category: "신제품 양산",
    summary: "연료전지 스택 양산 라인 증설과 실증 설비 공급",
    targetAmountWon: "5000000000",
    unitPriceWon: "100000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "11000000000",
    extraHistory: [
      { at: "2026-11-11T00:30:00Z", actor: "박심사", action: "결재 요청" },
      { at: "2026-11-11T01:40:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 17,
    submittedAt: "2026-11-09T01:50:00Z",
    status: "APPROVED",
    assignee: "최검토",
    company: {
      name: "한결첨단소재",
      ceo: "윤재혁",
      businessNumber: "609-81-44120",
      industry: "첨단 소재",
      foundedOn: "2016-09-05",
    },
    title: "방열 접착제 신공정 특허 사업화",
    category: "특허/IP 사업화",
    summary: "등록 특허 기반 방열 접착제 신공정의 시제품 양산 및 시장 검증",
    targetAmountWon: "3000000000",
    unitPriceWon: "100000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "7500000000",
    extraHistory: [
      { at: "2026-11-13T00:30:00Z", actor: "최검토", action: "결재 요청" },
      { at: "2026-11-13T04:10:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 18,
    submittedAt: "2026-11-10T07:00:00Z",
    status: "APPROVED",
    assignee: "박심사",
    company: {
      name: "하늘진바이오",
      ceo: "이서준",
      businessNumber: "214-81-10234",
      industry: "바이오·헬스케어",
      foundedOn: "2017-04-11",
    },
    title: "감염병 항원 진단 시약 특허 사업화",
    category: "특허/IP 사업화",
    summary: "항원 진단 시약 특허의 인허가 및 초기 양산 자금 조달",
    targetAmountWon: "1500000000",
    unitPriceWon: "50000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "3900000000",
    extraHistory: [
      { at: "2026-11-16T00:30:00Z", actor: "박심사", action: "결재 요청" },
      { at: "2026-11-16T02:20:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 19,
    submittedAt: "2026-11-11T03:40:00Z",
    status: "APPROVED",
    assignee: "최검토",
    company: {
      name: "그린테이블푸드",
      ceo: "한지은",
      businessNumber: "301-81-77341",
      industry: "식품 제조",
      foundedOn: "2015-02-20",
    },
    title: "프리미엄 밀키트 신제품 양산",
    category: "신제품 양산",
    summary: "프리미엄 밀키트 라인업의 생산 설비 확충 및 판로 확보",
    targetAmountWon: "2500000000",
    unitPriceWon: "50000",
    documentStatuses: ALL_CONFIRMED,
    checklistDone: 8,
    ipValuation: "APPROVED",
    ipAmountWon: "5900000000",
    extraHistory: [
      { at: "2026-11-17T00:30:00Z", actor: "최검토", action: "결재 요청" },
      { at: "2026-11-17T06:00:00Z", actor: "김우리", action: "승인" },
    ],
  },
  {
    seq: 20,
    submittedAt: "2026-11-24T02:00:00Z",
    status: "RECEIVED",
    assignee: "박심사",
    company: {
      name: "블루모먼트엔터테인먼트",
      ceo: "서하윤",
      businessNumber: "211-88-04217",
      industry: "음악·공연",
      foundedOn: "2022-03-14",
    },
    title: "신인 아티스트 '하늘결' 데뷔 미니앨범 제작 프로젝트",
    category: "콘텐츠 제작",
    summary:
      "신인 아티스트 '하늘결'의 데뷔 미니앨범(타이틀곡 포함 5곡)을 기획·녹음·제작하고 음원과 실물 앨범을 유통합니다. 앨범 콘셉트는 '새벽 푸른빛'이며 발매 후 음원·음반 판매와 공연·콘텐츠 수익을 사업 성과로 정산합니다. 사업 기간은 2027-01-15부터 2027-08-31까지이고, 예상 매출은 추정치이며 실제 성과는 달라질 수 있습니다.",
    targetAmountWon: "100000000",
    projectCostWon: "150000000",
    unitPriceWon: "10000",
    documentStatuses: ["UNCHECKED", "UNCHECKED", "UNCHECKED", "UNCHECKED"],
    checklistDone: 0,
    ipValuation: "NOT_REGISTERED",
  },
];

export function createSeedApplications(): Application[] {
  return seeds.map(toApplication);
}
