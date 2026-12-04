import type { StatusTone } from "@/shared/ui/StatusText";
export interface MenuItem {
  id: string;
  title: string;
  href?: string;
}

export interface NavMenu {
  label: string;
  /** 이 경로로 시작하는 화면에서는 해당 메뉴를 활성으로 표시한다. */
  basePaths: string[];
  items: MenuItem[];
}

// href가 없는 항목은 아직 화면이 없는 메뉴다. 누르면 이동하지 않고 제자리에 머문다.
export const navMenus: NavMenu[] = [
  {
    label: "업무관리",
    basePaths: [
      "/companies",
      "/applications",
      "/issuance-requests",
      "/contracts",
    ],
    items: [
      { id: "SEC-003", title: "기업 등록 승인", href: "/companies" },
      { id: "SEC-006·008", title: "사업 심사 관리", href: "/applications" },
      { id: "SEC-009", title: "발행 신청 관리", href: "/issuance-requests" },
      { id: "SEC-010", title: "투자계약 관리", href: "/contracts" },
    ],
  },
  {
    label: "상품관리",
    basePaths: ["/products", "/offerings"],
    items: [
      { id: "SEC-011", title: "발행·공모 조건 관리", href: "/products" },
      { id: "SEC-013", title: "공모상품 공개 관리", href: "/offerings" },
    ],
  },
  {
    label: "발행·공시",
    basePaths: ["/filings", "/registrations", "/token-issuance"],
    items: [
      { id: "SEC-012", title: "증권신고 관리", href: "/filings" },
      { id: "SEC-017", title: "전자등록 관리", href: "/registrations" },
      { id: "SEC-018", title: "토큰 발행 관리", href: "/token-issuance" },
    ],
  },
  {
    label: "청약·배정",
    basePaths: [
      "/subscriptions",
      "/allocations",
      "/payment-refunds",
      "/payouts",
    ],
    items: [
      {
        id: "SEC-014",
        title: "청약 현황 및 마감 관리",
        href: "/subscriptions",
      },
      { id: "SEC-014", title: "배정 관리", href: "/allocations" },
      { id: "SEC-016", title: "납입·환불 관리", href: "/payment-refunds" },
      { id: "SEC-019", title: "조달금 지급 관리", href: "/payouts" },
    ],
  },
  {
    label: "거래·정산",
    basePaths: [
      "/trading",
      "/listings",
      "/orders",
      "/trade-payments",
      "/rights-transfers",
    ],
    items: [
      { id: "SEC-021", title: "거래지원 및 종목 관리", href: "/listings" },
      { id: "SEC-022", title: "주문·체결 관리", href: "/orders" },
      {
        id: "SEC-023",
        title: "거래대금·수수료 결제 관리",
        href: "/trade-payments",
      },
      {
        id: "SEC-024",
        title: "권리이전 및 거래 대사",
        href: "/rights-transfers",
      },
    ],
  },
  {
    label: "권리·사업관리",
    basePaths: [
      "/securities",
      "/performances",
      "/distribution-payouts",
      "/distribution-settlements",
      "/closures",
    ],
    items: [
      { id: "SEC-025", title: "발행증권 및 권리자 관리", href: "/securities" },
      {
        id: "SEC-027",
        title: "사업 실적 및 분배금 산정",
        href: "/performances",
      },
      {
        id: "SEC-028",
        title: "분배금 지급 관리",
        href: "/distribution-payouts",
      },
      {
        id: "SEC-029",
        title: "이익분배 정산 내역",
        href: "/distribution-settlements",
      },
      {
        id: "SEC-030",
        title: "사업 종료 및 권리 소멸 관리",
        href: "/closures",
      },
    ],
  },
  {
    label: "토큰·체인",
    basePaths: [
      "/chain-securities",
      "/investor-onboarding",
      "/chain-operations",
    ],
    items: [
      {
        id: "API-042·043",
        title: "종목·컨트랙트 등록",
        href: "/chain-securities",
      },
      {
        id: "API-044·048·049",
        title: "투자자 검증·지갑·신원",
        href: "/investor-onboarding",
      },
      {
        id: "API-BC-010·011",
        title: "체인 작업 이력",
        href: "/chain-operations",
      },
    ],
  },
  {
    label: "원장관리",
    basePaths: ["/ledger-issues"],
    items: [
      {
        id: "SEC-031",
        title: "원장 실패·불일치 및 재처리 관리",
        href: "/ledger-issues",
      },
    ],
  },
];

export const allMenuItems: MenuItem[] = navMenus.flatMap((menu) => menu.items);

export const currentUser = {
  name: "김우리",
  role: "심사 책임자",
};

export const TODO_TOTAL = 12;

export type SidebarIcon =
  "home" | "todo" | "approval" | "request" | "notice" | "info";

export interface SidebarItem {
  label: string;
  icon: SidebarIcon;
  href: string;
  badge?: number;
}

export const sidebarItems: SidebarItem[] = [
  { label: "홈", icon: "home", href: "/dashboard" },
  { label: "업무 To-Do", icon: "todo", href: "/todos", badge: TODO_TOTAL },
  {
    label: "결재함",
    icon: "approval",
    href: "/applications?status=PENDING_APPROVAL",
    badge: 4,
  },
  { label: "업무요청", icon: "request", href: "/issuance-requests" },
  { label: "공지사항", icon: "notice", href: "/notices" },
  { label: "시스템 안내", icon: "info", href: "/system-status" },
];

export const favoriteItems: MenuItem[] = [
  { id: "SEC-005", title: "신청 심사", href: "/applications" },
  { id: "SEC-012", title: "상품 등록", href: "/products" },
  { id: "SEC-018", title: "청약 현황 조회", href: "/subscriptions" },
  { id: "SEC-021", title: "배정 결과 확정", href: "/allocations" },
  { id: "SEC-030", title: "정산 처리", href: "/payment-refunds" },
];

export type SummaryIcon = "issue" | "review" | "subscribe" | "allocate";

export interface WorkSummaryItem {
  label: string;
  count: number;
  icon: SummaryIcon;
  href: string;
}

export const workSummary: WorkSummaryItem[] = [
  {
    label: "신규 발행 요청",
    count: 5,
    icon: "issue",
    href: "/issuance-requests",
  },
  {
    label: "심사 대기",
    count: 7,
    icon: "review",
    href: "/applications?stage=RECEIVED",
  },
  { label: "청약 진행", count: 3, icon: "subscribe", href: "/subscriptions" },
  { label: "배정/정산 처리", count: 4, icon: "allocate", href: "/allocations" },
];

export interface ApprovalTile {
  label: string;
  count: number;
  tone: "blue" | "violet" | "red";
  icon: "document" | "refresh" | "alert";
  href: string;
}

export const approvalTiles: ApprovalTile[] = [
  {
    label: "결재 대기",
    count: 4,
    tone: "blue",
    icon: "document",
    href: "/applications?status=PENDING_APPROVAL",
  },
  {
    label: "요청 처리",
    count: 12,
    tone: "violet",
    icon: "refresh",
    href: "/issuance-requests",
  },
  {
    label: "반려",
    count: 1,
    tone: "red",
    icon: "alert",
    href: "/applications?status=REJECTED",
  },
];

export interface TodoItem {
  key: string;
  urgent: boolean;
  requirementId: string;
  title: string;
  due: string;
  /** 이 업무를 처리하는 화면 */
  href: string;
}

// 시연용 업무 목록. 업무 현황에는 앞의 4건만 보이고, 전체는 업무 To-Do 화면에서 본다.
export const todos: TodoItem[] = [
  {
    key: "t1",
    urgent: true,
    requirementId: "SEC-012",
    title: "상품 설정 검토 요청 (IP 토큰증권)",
    due: "오늘 14:00",
    href: "/filings",
  },
  {
    key: "t2",
    urgent: false,
    requirementId: "SEC-018",
    title: "청약 현황 확인 및 보고",
    due: "오늘 16:00",
    href: "/subscriptions",
  },
  {
    key: "t3",
    urgent: false,
    requirementId: "SEC-021",
    title: "배정 결과 확정 및 MTS 반영",
    due: "내일 10:00",
    href: "/allocations",
  },
  {
    key: "t4",
    urgent: false,
    requirementId: "SEC-030",
    title: "정산 처리 (수익배분)",
    due: "내일 15:00",
    href: "/payment-refunds",
  },
  {
    key: "t5",
    urgent: true,
    requirementId: "SEC-006",
    title: "사업 심사 결재 요청 4건 확인",
    due: "오늘 17:00",
    href: "/applications?status=PENDING_APPROVAL",
  },
  {
    key: "t6",
    urgent: false,
    requirementId: "SEC-009",
    title: "신규 발행 신청 접수 처리",
    due: "오늘 18:00",
    href: "/issuance-requests",
  },
  {
    key: "t7",
    urgent: false,
    requirementId: "SEC-010",
    title: "투자계약 기업 검토 결과 확인",
    due: "내일 09:30",
    href: "/contracts",
  },
  {
    key: "t8",
    urgent: false,
    requirementId: "SEC-017",
    title: "전자등록 결과 수신 확인",
    due: "내일 11:00",
    href: "/registrations",
  },
  {
    key: "t9",
    urgent: false,
    requirementId: "SEC-018",
    title: "토큰 발행 대사 결과 점검",
    due: "내일 13:30",
    href: "/token-issuance",
  },
  {
    key: "t10",
    urgent: false,
    requirementId: "SEC-022",
    title: "미체결 주문 현황 점검",
    due: "12.02 10:00",
    href: "/orders",
  },
  {
    key: "t11",
    urgent: false,
    requirementId: "SEC-027",
    title: "사업 실적 검토 및 분배금 산정",
    due: "12.02 15:00",
    href: "/performances",
  },
  {
    key: "t12",
    urgent: false,
    requirementId: "SEC-031",
    title: "원장 실패·불일치 건 재처리 확인",
    due: "12.03 10:00",
    href: "/ledger-issues",
  },
];

export interface ProductRow {
  name: string;
  stage: string;
  tone: StatusTone;
  schedule: string;
}

export const productRows: ProductRow[] = [
  {
    name: "한결첨단소재 방열소재",
    stage: "청약 진행",
    tone: "progress",
    schedule: "~ 11.25",
  },
  {
    name: "모아픽쳐스 애니메이션",
    stage: "심사 중",
    tone: "progress",
    schedule: "~ 11.29",
  },
  {
    name: "수소로에너지 연료전지",
    stage: "발행 준비",
    tone: "neutral",
    schedule: "~ 12.05",
  },
];

export const NOTICE_TAGS = ["안내", "점검"] as const;
export type NoticeTag = (typeof NOTICE_TAGS)[number];

export interface Notice {
  id: string;
  tag: NoticeTag;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  writer: string;
  /** 본문(문단 단위). 시연용 문구다. */
  body: string[];
}

// 시연용 공지. 업무 현황에는 최신 4건이 보이고, 전체는 공지사항 화면에서 본다.
export const notices: Notice[] = [
  {
    id: "n8",
    tag: "안내",
    title: "이익 분배·분배금 지급 업무 처리 안내",
    date: "2026-11-28",
    writer: "운영팀",
    body: [
      "이익 분배는 사업당 1회만 확정할 수 있습니다. 사업 실적을 확정한 뒤 분배를 확정해 주세요.",
      "분배금 지급 중 일부가 실패한 경우에는 분배금 지급 관리 화면에서 실패 건만 다시 처리할 수 있습니다. 이미 지급된 건은 다시 지급되지 않습니다.",
    ],
  },
  {
    id: "n7",
    tag: "안내",
    title: "청약·배정 프로세스 개선(11/23 적용)",
    date: "2026-11-20",
    writer: "운영팀",
    body: [
      "청약 마감 후 배정 계산과 배정 확정이 한 화면에서 이어지도록 개선했습니다.",
      "초과 청약 시 균등 배분 후 남는 좌수는 접수 시각과 번호 순서로 배정됩니다.",
    ],
  },
  {
    id: "n6",
    tag: "안내",
    title: "투자설명서 서식 업데이트",
    date: "2026-11-18",
    writer: "공시팀",
    body: [
      "투자설명서 공개 정보 서식이 변경되었습니다. 11월 18일 이후 작성하는 공개 정보부터 새 서식을 사용해 주세요.",
    ],
  },
  {
    id: "n5",
    tag: "점검",
    title: "시스템 정기점검 안내 (11/23 01:00~05:00)",
    date: "2026-11-15",
    writer: "시스템운영팀",
    body: [
      "11월 23일 01:00부터 05:00까지 정기점검이 진행됩니다.",
      "점검 시간에는 MTS 연동과 정산 배치가 일시 중단되며, 점검이 끝나면 자동으로 재개됩니다.",
    ],
  },
  {
    id: "n4",
    tag: "안내",
    title: "거래지원 승인 단계 폐지 및 거래 제한·해제 안내",
    date: "2026-11-12",
    writer: "운영팀",
    body: [
      "발행이 확정되고 원장 대사가 끝나면 종목이 자동으로 거래 가능 상태가 됩니다.",
      "직원은 거래지원 및 종목 관리 화면에서 거래를 제한하거나 제한을 해제할 수 있습니다.",
    ],
  },
  {
    id: "n3",
    tag: "안내",
    title: "사업 심사 가치평가 재요청 절차 안내",
    date: "2026-11-09",
    writer: "심사팀",
    body: [
      "가치평가가 반려되거나 실패한 경우 새 평가 회차로 다시 요청할 수 있습니다. 이전 회차의 기록은 삭제되지 않고 보존됩니다.",
    ],
  },
  {
    id: "n2",
    tag: "점검",
    title: "원장 연동 점검 안내 (11/08 02:00~03:00)",
    date: "2026-11-06",
    writer: "시스템운영팀",
    body: [
      "원장 연동 점검으로 11월 8일 02:00부터 1시간 동안 토큰 발행·권리이전 요청이 지연될 수 있습니다.",
    ],
  },
  {
    id: "n1",
    tag: "안내",
    title: "업무 포털 이용 안내",
    date: "2026-11-02",
    writer: "운영팀",
    body: [
      "업무 포털의 메뉴와 화면 구성을 안내합니다. 궁금한 점은 운영팀으로 문의해 주세요.",
    ],
  },
];

export interface PortalNotification {
  id: string;
  title: string;
  /** 알림 아래에 보이는 한 줄 설명 */
  detail: string;
  /** 시연용 시각 표시 */
  time: string;
  /** 알림을 누르면 이동하는 화면 */
  href: string;
}

// 시연용 알림. 읽음 상태는 이 브라우저에만 저장된다.
export const notifications: PortalNotification[] = [
  {
    id: "a1",
    title: "결재 요청 4건이 도착했습니다",
    detail: "사업 심사 승인 결재를 확인해 주세요.",
    time: "10분 전",
    href: "/applications?status=PENDING_APPROVAL",
  },
  {
    id: "a2",
    title: "신규 발행 신청이 접수되었습니다",
    detail: "발행 신청 5건이 처리를 기다리고 있습니다.",
    time: "35분 전",
    href: "/issuance-requests",
  },
  {
    id: "a3",
    title: "청약 마감이 임박했습니다",
    detail: "한결첨단소재 방열소재 청약이 오늘 마감됩니다.",
    time: "1시간 전",
    href: "/subscriptions",
  },
  {
    id: "a4",
    title: "분배금 지급 일부가 실패했습니다",
    detail: "실패 건은 분배금 지급 관리에서 다시 처리할 수 있습니다.",
    time: "2시간 전",
    href: "/distribution-payouts",
  },
  {
    id: "a5",
    title: "원장 불일치 건이 발견되었습니다",
    detail: "원장 실패·불일치 및 재처리 관리에서 확인해 주세요.",
    time: "어제",
    href: "/ledger-issues",
  },
  {
    id: "a6",
    title: "새 공지가 등록되었습니다",
    detail: "이익 분배·분배금 지급 업무 처리 안내",
    time: "어제",
    href: "/notices?id=n8",
  },
];

export const keyMetrics = {
  activeProducts: "12",
  subscriptionAmountWon: "12830000000",
  subscriptionCount: "9842",
  tradeCount: "5327",
};

export interface ServiceStatus {
  name: string;
  healthy: boolean;
  /** 시연용 상세 값 */
  detail: string;
  latencyMs: number;
  lastCheckedAt: string;
}

export const serviceStatuses: ServiceStatus[] = [
  {
    name: "MTS 연동",
    healthy: true,
    detail: "투자자 앱(MTS)과 주문·청약 요청을 주고받는 연결",
    latencyMs: 42,
    lastCheckedAt: "2026-11-30 17:58",
  },
  {
    name: "청약 API",
    healthy: true,
    detail: "청약 신청·마감·배정 처리",
    latencyMs: 58,
    lastCheckedAt: "2026-11-30 17:58",
  },
  {
    name: "거래 API",
    healthy: true,
    detail: "주문 접수와 체결 데이터 수신",
    latencyMs: 36,
    lastCheckedAt: "2026-11-30 17:58",
  },
  {
    name: "정산 배치",
    healthy: true,
    detail: "체결 결제와 분배금 지급 배치 작업",
    latencyMs: 120,
    lastCheckedAt: "2026-11-30 17:55",
  },
];
