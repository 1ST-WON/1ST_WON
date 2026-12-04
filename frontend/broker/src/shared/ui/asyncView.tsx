import { useLocation } from "react-router-dom";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePortalRevision } from "@/shared/api/portal";
import { MissingRecord } from "@/shared/lib/navigation";

export const MissingRecordContent = createContext<ReactNode>(
  <p role="alert">요청하신 항목을 찾을 수 없습니다.</p>,
);

export function asyncView<Props extends object>(
  load: (props: Props) => Promise<ReactNode>,
) {
  function AsyncView(props: Props) {
    const missingRecord = useContext(MissingRecordContent);
    const { key: locationKey } = useLocation();
    const revision = usePortalRevision();
    const [result, setResult] = useState<{
      locationKey: string;
      node: ReactNode;
    }>();

    useEffect(() => {
      let active = true;
      load(props).then(
        (node) => {
          if (active) setResult({ locationKey, node });
        },
        (error: unknown) => {
          if (!active) return;
          const node =
            error instanceof MissingRecord ? (
              missingRecord
            ) : (
              <p role="alert">
                화면을 불러오지 못했습니다. 다시 시도해 주세요.
              </p>
            );
          setResult({ locationKey, node });
        },
      );
      return () => {
        active = false;
      };
    }, [props, revision, missingRecord, locationKey]);

    if (result?.locationKey !== locationKey)
      return <p role="status">불러오는 중…</p>;
    return result.node;
  }

  AsyncView.displayName = load.name;
  return AsyncView;
}
