import { DownloadIcon } from "@/shared/ui/icons";

export function ReviewHeaderActions() {
  return (
    <button
      type="button"
      disabled
      title="시연 데이터라 내려받을 파일이 없습니다."
      className="flex h-11 items-center gap-2 rounded-lg border border-line bg-white px-5 text-body font-bold text-foreground/85 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <DownloadIcon className="h-4 w-4" />
      심사 기준서
    </button>
  );
}
