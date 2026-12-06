export async function allPages<T>(
  load: (page: number) => Promise<{
    items: T[];
    totalCount: number;
    size: number;
  }>,
) {
  const first = await load(0);
  const items = [...first.items];
  for (let page = 1; page * first.size < first.totalCount; page++) {
    items.push(...(await load(page)).items);
  }
  return { items, totalCount: first.totalCount };
}
