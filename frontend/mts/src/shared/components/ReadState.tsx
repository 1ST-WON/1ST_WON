import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { MtsApiError, requestMessage } from "@/shared/api/client";

export function ReadState({
  pending,
  error,
  onLogin,
  onRetry,
  missing,
}: {
  pending: boolean;
  error: unknown;
  onLogin: () => void;
  onRetry: () => void;
  missing: string;
}) {
  const { session, sessionNotice } = useAuth();
  if (!session) {
    return (
      <div className="sub-empty">
        <p role="status">{sessionNotice || "로그인하고 조회해 주세요."}</p>
        <button className="small-action" onClick={onLogin}>
          로그인하기
        </button>
      </div>
    );
  }
  if (pending)
    return (
      <p className="biz-status" role="status">
        불러오는 중이에요.
      </p>
    );
  if (!error) return null;
  const notFound = error instanceof MtsApiError && error.status === 404;
  return (
    <div className="sub-empty">
      <p role="alert">{notFound ? missing : requestMessage(error)}</p>
      {!notFound && (
        <button className="small-action" onClick={onRetry}>
          다시 조회
        </button>
      )}
    </div>
  );
}

export function useReadPage(key = "page") {
  const [params, setParams] = useSearchParams();
  const value = params.get(key) ?? "";
  const parsed = /^\d+$/.test(value) ? Number(value) : 0;
  const page = Number.isSafeInteger(parsed) && parsed < 2147483647 ? parsed : 0;
  const setPage = (next: number) =>
    setParams((current) => {
      const copy = new URLSearchParams(current);
      if (next === 0) copy.delete(key);
      else copy.set(key, String(next));
      return copy;
    });
  return { page, setPage };
}

export function ReadPages({
  page,
  size,
  totalCount,
  setPage,
}: {
  page: number;
  size: number;
  totalCount: number;
  setPage: (page: number) => void;
}) {
  const pages = Math.ceil(totalCount / size);
  if (page === 0 && pages <= 1) return null;
  return (
    <nav className="tall-sortbar" aria-label="목록 페이지">
      <button
        className="small-action"
        disabled={page === 0}
        onClick={() => setPage(page - 1)}
      >
        이전 페이지
      </button>
      <span aria-live="polite">
        {page + 1} / {Math.max(1, pages)}
      </span>
      <button
        className="small-action"
        disabled={page + 1 >= pages}
        onClick={() => setPage(page + 1)}
      >
        다음 페이지
      </button>
    </nav>
  );
}
