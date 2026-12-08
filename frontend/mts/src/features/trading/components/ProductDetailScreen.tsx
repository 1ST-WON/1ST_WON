import { useState } from "react";
import { useTokenList } from "../hooks/useTokenList";
import { mockProduct } from "../mocks/productQuotes";
import type { Period } from "../mocks/productQuotes";
import IssuerDetail from "./IssuerDetail";

export default function ProductDetailScreen({ id }: { id: string }) {
  const { asOf, favorites, toggleFavorite, backToList, orderDemo, notify } =
    useTokenList();
  const [period, setPeriod] = useState<Period>("1일");
  const product = mockProduct(id, period, asOf);

  if (!product) {
    return (
      <main className="products-page">
        <p role="alert">상품을 찾을 수 없어요.</p>
        <button className="small-action" onClick={backToList}>
          상품 목록
        </button>
      </main>
    );
  }

  return (
    <>
      <IssuerDetail
        product={product}
        period={period}
        onPeriod={setPeriod}
        onBack={backToList}
        onOrder={() =>
          notify("거래 가능 종목 목록에서 실제 주문을 접수할 수 있어요.")
        }
        ordersDisabled={orderDemo.account.extinguished.has(id)}
        favorite={favorites.includes(id)}
        onFavorite={() => toggleFavorite(id)}
      />
    </>
  );
}
