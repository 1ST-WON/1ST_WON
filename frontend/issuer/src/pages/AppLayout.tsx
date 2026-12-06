import { useState } from "react";
import { useCompany } from "@/features/company/hooks/useCompany";
import { Outlet } from "react-router-dom";
import { PortalHeader } from "@/features/portal/components/PortalHeader";
import { PortalSidebar } from "@/features/portal/components/PortalSidebar";
import "@/shared/styles/portal.css";
import "@/shared/styles/pages.css";

const SIDE_STORAGE_KEY = "issuer.side";
const SIDE_CLOSED = "closed";
const SIDE_OPEN = "open";

export default function AppLayout() {
  const company = useCompany();
  const [sideOpen, setSideOpen] = useState(
    () => localStorage.getItem(SIDE_STORAGE_KEY) !== SIDE_CLOSED,
  );

  const toggleSide = () => {
    localStorage.setItem(SIDE_STORAGE_KEY, sideOpen ? SIDE_CLOSED : SIDE_OPEN);
    setSideOpen(!sideOpen);
  };

  return (
    <div className="portal">
      <PortalHeader sideOpen={sideOpen} onToggleSide={toggleSide} />
      <div className={`ap-body ${sideOpen ? "" : "ap-collapsed"}`}>
        <PortalSidebar />
        <div className="ap-col">
          <main id="main">
            <Outlet key={company?.companyId} />
          </main>
          <footer className="ap-foot">
            <span>© 1ST WON · 우리투자증권</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
