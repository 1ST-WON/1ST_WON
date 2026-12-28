export const publicShowcasePin = "2468";

const showcaseAccounts = new Set([
  "7a73012f-78af-5c14-7456-520749684ab5",
  "8c2a3d5f-9074-b795-b1b2-769223bb75ef",
]);

export function isShowcaseAccount(accountId?: string) {
  return accountId !== undefined && showcaseAccounts.has(accountId);
}
