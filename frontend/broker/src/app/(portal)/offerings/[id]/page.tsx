import { Navigate, useParams } from "react-router-dom";

export default function FilingPage() {
  const { id = "" } = useParams();
  return <Navigate to={`/filings?id=${encodeURIComponent(id)}`} replace />;
}
