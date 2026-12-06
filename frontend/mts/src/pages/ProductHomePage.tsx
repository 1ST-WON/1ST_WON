import ProductHome from "@/features/product/components/ProductHome";
import { useTokenList } from "@/features/trading/hooks/useTokenList";

export default function ProductHomePage() {
  return <ProductHome navigate={useTokenList().navigate} />;
}
