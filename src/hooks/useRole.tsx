import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; 
import { useAuth } from "./useAuth";

export const useRole = () => {
  const { user, loading: authLoading } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [roleLoading, setRoleLoading] = useState(true);

  useEffect(() => {
    const checkRole = async () => {
      if (authLoading) return;

      if (!user) {
        setIsAdmin(false);
        setRoleLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase 
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .eq("role", "admin")
          .maybeSingle();

        if (error) {
          console.error(error);
          setIsAdmin(false);
        } else {
          setIsAdmin(!!data);
        }
      } catch (error) {
        console.error(error);
        setIsAdmin(false);
      } finally {
        setRoleLoading(false);
      }
    };

    checkRole();
  }, [user, authLoading]);

  return { isAdmin, loading: authLoading || roleLoading };
};