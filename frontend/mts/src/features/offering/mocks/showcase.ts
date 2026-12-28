import catalog from "./showcase.tsv?raw";
import companyCatalog from "./showcase-companies.tsv?raw";
import { showcaseProfiles } from "./showcaseProfiles";

const offeringCompanies = new Map(
  companyCatalog
    .trim()
    .split("\n")
    .slice(1)
    .map((row) => row.split("\t"))
    .map(([stage, code, rehearsal, judging]) => [
      `${stage}:${code}`,
      { rehearsal, judging },
    ]),
);

const products = new Map(
  catalog
    .trim()
    .split("\n")
    .slice(1)
    .map((row) => {
      const [
        code,
        company,
        title,
        category,
        summary,
        purpose,
        revenue,
        ,
        ,
        ,
        ,
        share,
        image,
      ] = row.split("\t");
      return [
        code,
        { company, title, category, summary, purpose, revenue, share, image },
      ];
    }),
);

const headlines: Record<string, string> = {
  "101": "가게의 전력 사용을\n더 똑똑하게 관리해요",
  "202": "버려지는 공장 열을\n다시 공정에 써요",
  "303": "신선식품의 온도를\n배송 끝까지 지켜요",
  "404": "컨테이너에서\n잎채소를 키워요",
  "505": "작은 가게의 냉난방을\n영업시간에 맞춰요",
  "606": "세탁에 쓰고 남은 열을\n다음 세척에 활용해요",
  "707": "돌아온 포장재를\n다음 배송에 써요",
  "808": "묘목에 필요한 환경을\n센서로 맞춰요",
};

export function showcaseOffering(id: string) {
  const match = /^ad(21|22)0001-0000-4000-8000-000000002(\d{3})$/.exec(id);
  if (!match) return undefined;
  const [, namespace, code] = match;
  return showcaseProduct(namespace, "2", code);
}

export function showcaseSecurity(id: string) {
  const match = /^ad(21|22)0002-0000-4000-8000-00000000([34])(\d{3})$/.exec(id);
  if (!match) return undefined;
  const [, namespace, stage, code] = match;
  return showcaseProduct(namespace, stage, code);
}

function showcaseProduct(namespace: string, stage: string, code: string) {
  const product = products.get(code);
  const names = offeringCompanies.get(`${stage}:${code}`);
  const profile = showcaseProfiles[code];
  if (!product || !names || !profile) return undefined;
  return {
    ...product,
    stage,
    namespace,
    profile,
    headline: headlines[code],
    company: namespace === "21" ? names.rehearsal : names.judging,
  };
}
