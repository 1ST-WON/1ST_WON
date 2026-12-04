import { TodosView } from "@/features/portal/components/TodosView";
import { PageHeader } from "@/shared/ui/PageHeader";

export default function TodosPage() {
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "홈", href: "/dashboard" },
          { label: "업무 To-Do" },
        ]}
        title="업무 To-Do"
      />
      <TodosView />
    </>
  );
}
