import { useParams } from "react-router-dom";
import ProductDetailScreen from "@/features/trading/components/ProductDetailScreen";

export default function ProductDetailPage() {
  const { productId = "" } = useParams();
  return <ProductDetailScreen key={productId} id={productId} />;
}
