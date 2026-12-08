export const wattOn = {
  mockId: "WO101",
  name: "WattON Biz 1.0",
  issuer: "㈜왓온",
  subscriptionLimit: BigInt(3000),
  offeringId:
    import.meta.env.VITE_MTS_WATTON_OFFERING_ID ||
    "92000000-0000-4000-8000-000000000009",
  securityId:
    import.meta.env.VITE_MTS_WATTON_SECURITY_ID ||
    "92000000-0000-4000-8000-000000000010",
} as const;
