import { Suspense, type ReactNode } from "react";
import { Header } from "@/features/portal/components/Header";
import { Sidebar } from "@/features/portal/components/Sidebar";
import { SidebarGate } from "@/features/portal/components/SidebarGate";
import { ReviewerTour } from "@/features/portal/guide/ReviewerTour";
import { SidebarProvider } from "@/features/portal/components/SidebarState";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <SidebarProvider>
        <ReviewerTour>
          <Header />
          <SidebarGate drawer={<Sidebar />} />
          <main className="flex min-w-0 flex-1 flex-col gap-5 px-4 py-7 lg:px-6">
            {children}
          </main>
        </ReviewerTour>
      </SidebarProvider>
    </Suspense>
  );
}
