import { useLocation } from "react-router-dom";

// 테스트 전용. 지금 주소와 라우터 state를 화면에 적어 단언한다.
export function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {JSON.stringify({ pathname: location.pathname, state: location.state })}
    </output>
  );
}

export function readLocation(element: HTMLElement) {
  return JSON.parse(element.textContent ?? "{}") as {
    pathname: string;
    state: { from?: { pathname: string } } | null;
  };
}
