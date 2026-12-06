import { useParams } from "react-router-dom";
import { TradableSecurityDetail } from "@/features/trading/components/TradableSecurities";
import ProductDetailScreen from "@/features/trading/components/ProductDetailScreen";

export default function ProductDetailPage() {
  const { productId = "" } = useParams();
  return /^WC\d+$/.test(productId) ? (
    <ProductDetailScreen key={productId} id={productId} />
  ) : (
    <TradableSecurityDetail key={productId} id={productId} />
  );
}
