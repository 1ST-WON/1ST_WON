import { useLocalSet } from "@/shared/lib/useLocalSet";

/** 완료한 업무 To-Do의 키 집합과 완료 표시를 바꾸는 함수. 업무 현황과 업무 To-Do 화면이 같은 값을 본다. */
export function useDoneTodos(): {
  done: ReadonlySet<string>;
  toggle: (key: string) => void;
} {
  const { values, toggle } = useLocalSet("portal-todo-done");
  return { done: values, toggle };
}
