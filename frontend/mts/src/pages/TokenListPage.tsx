import TokenHome from "@/features/trading/components/TokenHome";
import { useTokenList } from "@/features/trading/hooks/useTokenList";

export default function TokenListPage() {
  return <TokenHome {...useTokenList()} />;
}
