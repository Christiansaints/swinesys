import { useAuth } from "@/contexts/AuthContext";
import Dashboard from "@/pages/Dashboard";

export default function StaffIndexRedirect() {
  const { loading } = useAuth();

  if (loading) {
    return <div className="flex flex-1 items-center justify-center py-12 text-muted-foreground">Loading...</div>;
  }

  return <Dashboard />;
}
