import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useQueryClient } from "@tanstack/react-query";

export default function LogoutButton() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const logout = async () => {
    await supabase.auth.signOut();
    queryClient.clear();
    sessionStorage.removeItem("auth-return-to");
    navigate("/login", { replace: true });
  };
  return <button type="button" className="ui-button-secondary" onClick={() => void logout()}>Log out</button>;
}
