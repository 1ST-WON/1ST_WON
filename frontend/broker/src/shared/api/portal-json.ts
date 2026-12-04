export function encodePortalJson(value: unknown) {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "bigint" ? { $bigint: item.toString() } : item,
  );
}

export function decodePortalJson(text: string) {
  return JSON.parse(text, (_key, item: unknown) => {
    if (
      typeof item === "object" &&
      item !== null &&
      "$bigint" in item &&
      Object.keys(item).length === 1 &&
      typeof item.$bigint === "string" &&
      /^-?\d+$/.test(item.$bigint)
    )
      return BigInt(item.$bigint);
    return item;
  });
}
