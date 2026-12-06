import { MtsMenu, ProductGuide } from "@/features/home/components/MtsMenu";
import { useTokenList } from "@/features/trading/hooks/useTokenList";

export default function MtsMenuPage({ guide = false }: { guide?: boolean }) {
  const { navigate } = useTokenList();
  return guide ? (
    <ProductGuide navigate={navigate} />
  ) : (
    <MtsMenu navigate={navigate} />
  );
}
