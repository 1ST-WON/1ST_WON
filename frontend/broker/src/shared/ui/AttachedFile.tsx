import { useEffect, useState } from "react";
import { createDemoPdfUrl } from "@/shared/lib/demo-pdf";

/**
 * 파일명을 누르면 내려받고, "열어보기"는 새 탭에서 연다.
 * 시연 데이터는 실제 파일이 없어 샘플 PDF를 만들어 쓴다.
 */
export function AttachedFile({ name, url }: { name: string; url?: string }) {
  const [demoUrl, setDemoUrl] = useState<string>();

  useEffect(() => {
    if (url) return;
    const created = createDemoPdfUrl(name);
    setDemoUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [url, name]);

  const href = url ?? demoUrl;
  if (!href) return <>{name}</>;
  return (
    <>
      <a
        href={href}
        download={name}
        title="누르면 PDF를 내려받습니다."
        className="min-w-0 truncate text-accent underline-offset-2 hover:underline"
      >
        {name}
      </a>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 text-caption font-bold text-accent underline"
      >
        열어보기
      </a>
    </>
  );
}
