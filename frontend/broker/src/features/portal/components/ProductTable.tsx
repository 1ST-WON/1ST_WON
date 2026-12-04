import { Card, MoreLink } from "@/shared/ui/Card";
import { StatusText } from "@/shared/ui/StatusText";
import { productRows } from "../data";

export function ProductTable() {
  return (
    <Card title="진행 중인 상품" action={<MoreLink href="/products" />}>
      <table className="w-full text-body">
        <thead>
          <tr className="bg-[#f1f4f9] text-small text-muted">
            <th
              scope="col"
              className="rounded-l-lg px-3 py-2 text-left font-medium"
            >
              상품명
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              진행 단계
            </th>
            <th
              scope="col"
              className="rounded-r-lg px-3 py-2 text-right font-medium"
            >
              일정
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {productRows.map((row) => (
            <tr key={row.name}>
              <td className="px-3 py-3 font-medium">{row.name}</td>
              <td className="px-3 py-3">
                <StatusText tone={row.tone}>{row.stage}</StatusText>
              </td>
              <td className="px-3 py-3 text-right tabular-nums text-foreground/80">
                {row.schedule}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
