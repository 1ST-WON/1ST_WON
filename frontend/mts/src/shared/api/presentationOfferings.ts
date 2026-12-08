export const presentationTours = ["11", "12"].map((namespace) => ({
  offeringId: `ad${namespace}0001-0000-4000-8000-000000000101`,
  tradeSecurityId: `ad${namespace}0002-0000-4000-8000-000000000202`,
  payoutRoundId: `ad${namespace}0007-0000-4000-8000-000000000404`,
}));

const localOfferings = [
  {
    mockId: "WO101",
    name: "WattON Biz 1.0",
    issuer: "㈜왓온",
    offeringId: "ad010000-0000-4000-8000-000000000101",
    securityId: null,
    subscriptionLimit: BigInt(500),
    action: "subscribe",
  },
  {
    mockId: "WO101",
    name: "WattON Biz 1.0",
    issuer: "㈜왓온",
    offeringId: "ad010000-0000-4000-8000-000000000102",
    securityId: null,
    subscriptionLimit: BigInt(500),
    action: "subscribe",
  },
  {
    mockId: "WO202",
    name: "폐열 회수 모듈 2호",
    issuer: "㈜해온열에너지",
    offeringId: "ad010000-0000-4000-8000-000000000202",
    securityId: "ad020000-0000-4000-8000-000000000202",
    subscriptionLimit: BigInt(750),
    action: "trade",
  },
  {
    mockId: "WO404",
    name: "AI 스마트팜 컨테이너 1호",
    issuer: "㈜푸른결",
    offeringId: "ad010000-0000-4000-8000-000000000404",
    securityId: "ad020000-0000-4000-8000-000000000404",
    subscriptionLimit: BigInt(500),
    action: "distribution",
  },
] as const;

export const presentationOfferings = [
  ...localOfferings,
  ...presentationTours.flatMap(({ offeringId }) => {
    const namespace = offeringId.slice(2, 4);
    return [localOfferings[0], localOfferings[2], localOfferings[3]].map(
      (item) => ({
        ...item,
        offeringId: `ad${namespace}0001-0000-4000-8000-000000000${item.mockId.slice(2)}`,
        securityId: item.securityId
          ? `ad${namespace}0002-0000-4000-8000-000000000${item.mockId.slice(2)}`
          : null,
      }),
    );
  }),
];

export const presentationEnabled =
  import.meta.env.VITE_MTS_JUDGE_DEMO === "true";

export function presentationSecurity(id: string) {
  return presentationOfferings.find((item) => item.securityId === id);
}
