import { Navigate, useParams } from "react-router-dom";

export default function ProspectusPage() {
  const { id = "" } = useParams();
  return <Navigate to={`/filings?id=${encodeURIComponent(id)}`} replace />;
}
