import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  getPublication,
  publicationKey,
} from "@/features/offering-documents/api";
import {
  OfferingFields,
  panelClass,
} from "@/features/offering-documents/components";
import { PageHeader } from "@/shared/ui/PageHeader";
import { time, units, won } from "./model";

const titles = {
  terms: "발행 조건",
  limit: "청약한도",
  structure: "공동사업 구조",
};

export function OfferingTermsDetail({ mode }: { mode: keyof typeof titles }) {
  const { id = "" } = useParams();
  const detail = useQuery({
    queryKey: [...publicationKey, "detail", id],
    queryFn: ({ signal }) => getPublication(id, signal),
    enabled: Boolean(id),
  });
  const data = detail.data;
  const title = titles[mode];
  const rows: Array<[string, string]> = data
    ? ({
        terms: [
          ["총 모집 좌수", units(data.targetQuantity)],
          ["1좌 금액", won(data.unitPrice)],
          ["공모 모집금액", won(data.offeringAmount)],
          ["청약 시작", time(data.opensAt)],
          ["청약 마감", time(data.closesAt)],
        ],
        limit: [
          ["개인 청약한도", units(data.subscriptionLimit)],
          [
            "증거금률",
            data.marginRateBps == null ? "" : `${data.marginRateBps / 100}%`,
          ],
        ],
        structure: [
          ["기업명", data.companyName ?? ""],
          ["공동사업 구조", ""],
          ["투자자 권리", ""],
        ],
      }[mode] as Array<[string, string]>)
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: "발행·공모 조건 관리", href: "/products" },
          { label: title },
        ]}
      />
      {detail.isPending && <p role="status">공모 정보를 불러오는 중입니다.</p>}
      {detail.error && <p role="alert">{detail.error.message}</p>}
      {data && !detail.error && (
        <section className={panelClass}>
          <h2 className="text-title font-bold">{data.title}</h2>
          <nav className="flex flex-wrap gap-5">
            <Link
              className="text-brand underline"
              to={`/products/${encodeURIComponent(id)}`}
            >
              발행 조건
            </Link>
            <Link
              className="text-brand underline"
              to={`/products/${encodeURIComponent(id)}/limit`}
            >
              청약한도
            </Link>
            <Link
              className="text-brand underline"
              to={`/products/${encodeURIComponent(id)}/structure`}
            >
              공동사업 구조
            </Link>
          </nav>
          <OfferingFields rows={rows} />
        </section>
      )}
    </div>
  );
}
