import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useRole } from "@/hooks/useRole";
import { Loader2 } from "lucide-react";

export const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAdmin, loading } = useRole();
  const navigate = useNavigate();

  useEffect(() => {
    console.log("[AdminRoute] State:", { isAdmin, loading });
    if (!loading && !isAdmin) {
      console.log("[AdminRoute] Redirecting to home - not admin");
      navigate("/");
    }
  }, [isAdmin, loading, navigate]);

  if (loading) {
    console.log("[AdminRoute] Still loading...");
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    console.log("[AdminRoute] Not admin, rendering null");
    return null;
  }

  console.log("[AdminRoute] User is admin, rendering children");
  return <>{children}</>;
};
