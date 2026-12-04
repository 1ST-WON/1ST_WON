import { ApprovalTiles } from "@/features/portal/components/ApprovalTiles";
import { DashboardBanner } from "@/features/portal/components/DashboardBanner";
import { KeyMetrics } from "@/features/portal/components/KeyMetrics";
import { NoticeList } from "@/features/portal/components/NoticeList";
import { ProductTable } from "@/features/portal/components/ProductTable";
import { SystemStatus } from "@/features/portal/components/SystemStatus";
import { TodoList } from "@/features/portal/components/TodoList";
import { WorkSummary } from "@/features/portal/components/WorkSummary";

export default function DashboardPage() {
  return (
    <>
      <section className="grid gap-5 xl:grid-cols-[1.32fr_0.9fr_0.9fr]">
        <DashboardBanner />
        <WorkSummary />
        <ApprovalTiles />
      </section>
      <section className="grid gap-5 xl:grid-cols-[1.1fr_1fr_1fr]">
        <TodoList />
        <ProductTable />
        <NoticeList />
      </section>
      <KeyMetrics />
      <SystemStatus />
    </>
  );
}
