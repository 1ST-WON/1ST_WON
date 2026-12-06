import { Navigate, useParams } from "react-router-dom";

export default function PublicationPage() {
  const { id = "" } = useParams();
  return <Navigate to={`/offerings?id=${encodeURIComponent(id)}`} replace />;
}
