import { useEffect, useRef } from "react";

export default function PdfPreview({ pdf }: { pdf: Blob }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const download = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(pdf);
    frame.current?.setAttribute("src", url);
    download.current?.setAttribute("href", url);
    return () => URL.revokeObjectURL(url);
  }, [pdf]);

  return (
    <>
      <iframe
        ref={frame}
        title="투자설명서 PDF 미리보기"
        width="100%"
        height="400"
      />
      <a ref={download} download="disclosure.pdf">
        투자설명서 PDF 저장
      </a>
    </>
  );
}
