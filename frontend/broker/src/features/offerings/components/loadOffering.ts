import { read } from "@/shared/api/portal";
import { notFound } from "@/shared/lib/navigation";
import { isProspectusCurrent, publicationPhase } from "../store";

/** 발행·공시 화면 공통: 상품을 찾고 현재 시각 기준 공개 단계를 계산한다. */
export async function loadOffering(params: Promise<{ id: string }>) {
  const { id } = await params;
  // 공개 단계(예약·진행·종료)는 요청 시각에 따라 달라지므로 프리렌더하지 않는다.

  const offering = await read<typeof import("../store").getOffering>(
    "features/offerings/store/getOffering",
    id,
  );
  if (!offering) notFound();
  const now = new Date().toISOString();
  return {
    offering,
    now,
    phase: publicationPhase(offering.record, now),
    prospectusCurrent: isProspectusCurrent(offering),
  };
}
